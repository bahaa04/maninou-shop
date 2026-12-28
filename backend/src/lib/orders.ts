import { officeName, quoteDelivery } from '../../../frontend/src/lib/delivery.ts';
import type { Firestore, Write } from './firestore.ts';
import { CLOSED_STATUSES, RELEASED_STATUSES } from '../types.ts';
import type { NewOrder, Order, OrderDelivery, OrderItem, OrderStatus, OverviewStats, Parcel, Product } from '../types.ts';

export const STATS_DOC = 'stats/summary';
const KEEP_DAYS = 120;

export interface StoredOrder extends Order {
  accessKey: string;
}

export class OrderIdTakenError extends Error {
  constructor() {
    super('order-id-taken');
  }
}

export class DeliveryError extends Error {
  constructor() {
    super('delivery');
  }
}

export class OutOfStockError extends Error {
  readonly lines: { productId: string; colorId: string; size: string; left: number }[];
  constructor(lines: OutOfStockError['lines']) {
    super('out-of-stock');
    this.lines = lines;
  }
}

const algiers = (d: Date) => new Date(d.getTime() + 3_600_000);
const dayOf = (iso: string) => algiers(new Date(iso)).toISOString().slice(0, 10);
const monthTag = (d: Date) => algiers(d).toISOString().slice(2, 7).replace('-', '');

function randomKey() {
  const b = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_');
}

export const publicOrder = ({ accessKey: _k, adminNote: _n, parcel: _p, ...o }: StoredOrder): Order => o;
export const adminOrder = ({ accessKey: _k, ...o }: StoredOrder): Order => o;

function emptyStats(): OverviewStats {
  return { days: {}, byStatus: {} };
}

function pruneDays(stats: OverviewStats, now: Date) {
  const cutoff = dayOf(new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString());
  for (const d of Object.keys(stats.days)) if (d < cutoff) delete stats.days[d];
}

const zero = () => ({ orders: 0, amount: 0, delivered: 0, deliveredAmount: 0 });

function bump(stats: OverviewStats, day: string, patch: Partial<OverviewStats['days'][string]>) {
  if (!stats.allTime) {
    stats.allTime = zero();
    for (const d of Object.values(stats.days)) for (const k of Object.keys(d) as (keyof typeof d)[]) stats.allTime[k] += d[k];
  }
  const cur = stats.days[day] ?? zero();
  for (const [k, v] of Object.entries(patch) as [keyof typeof cur, number][]) {
    cur[k] += v;
    stats.allTime[k] += v;
  }
  stats.days[day] = cur;
}

function adjust(products: Map<string, Product>, items: Pick<OrderItem, 'productId' | 'colorId' | 'size' | 'qty'>[], sign: 1 | -1) {
  for (const i of items) {
    const p = products.get(i.productId);
    const c = p?.colors.find((x) => x.id === i.colorId);
    if (!c || !Object.hasOwn(c.stock, i.size)) continue;
    c.stock[i.size] = Math.max(0, (c.stock[i.size] ?? 0) + sign * i.qty);
  }
}

export async function createOrder(db: Firestore, input: NewOrder): Promise<{ order: StoredOrder; touched: Product[]; existing: boolean }> {
  const merged = new Map<string, NewOrder['lines'][number]>();
  for (const l of input.lines) {
    const k = `${l.productId}|${l.colorId}|${l.size}`;
    const prev = merged.get(k);
    merged.set(k, prev ? { ...l, qty: prev.qty + l.qty } : { ...l });
  }
  const lines = [...merged.values()];
  const quote = quoteDelivery(input.delivery);
  if (!quote) throw new DeliveryError();
  const delivery: OrderDelivery = {
    wilaya: input.delivery.wilaya,
    commune: quote.commune.name,
    mode: input.delivery.mode,
    communeId: quote.commune.id,
    ...(quote.office ? { officeId: quote.office.id, office: officeName(quote.office) } : {}),
    ...(input.delivery.mode === 'home' && input.delivery.address ? { address: input.delivery.address } : {}),
    fee: quote.fee,
  };
  const productPaths = [...new Set(lines.map((l) => `products/${l.productId}`))];
  const now = new Date();
  const counterPath = `counters/orders-${monthTag(now)}`;
  const orderPath = `orders/${input.id}`;

  return db.transaction<{ order: StoredOrder; touched: Product[]; existing: boolean }>(async (tx) => {
    const docs = await db.getAll<unknown>([orderPath, counterPath, STATS_DOC, ...productPaths], tx);
    const already = docs.get(orderPath) as StoredOrder | null;
    if (already) {
      if (already.customer.phone !== input.customer.phone) throw new OrderIdTakenError();
      return { writes: [], result: { order: already, touched: [], existing: true } };
    }

    const products = new Map<string, Product>();
    for (const p of productPaths) {
      const d = docs.get(p) as Product | null;
      if (d) products.set(d.id, structuredClone(d));
    }

    const short: OutOfStockError['lines'] = [];
    const items: OrderItem[] = [];
    for (const l of lines) {
      const p = products.get(l.productId);
      const c = p?.visible ? p.colors.find((x) => x.id === l.colorId) : undefined;
      const own = c ? Object.hasOwn(c.stock, l.size) : false;
      const left = own && typeof c!.stock[l.size] === 'number' ? c!.stock[l.size] : 0;
      if (!p || !c || !own || left < l.qty) {
        short.push({ productId: l.productId, colorId: l.colorId, size: l.size, left });
        continue;
      }
      items.push({
        productId: p.id,
        colorId: c.id,
        slug: p.slug,
        name: p.name,
        color: c.name,
        size: l.size,
        image: c.images[0] ?? '',
        unitPrice: p.price,
        qty: l.qty,
      });
    }
    if (short.length) throw new OutOfStockError(short);
    adjust(products, items, -1);

    const seq = (((docs.get(counterPath) as { seq?: number } | null)?.seq ?? 0) + 1) as number;
    const createdAt = now.toISOString();
    const order: StoredOrder = {
      id: input.id,
      number: `MN-${monthTag(now)}-${String(seq).padStart(4, '0')}`,
      createdAt,
      customer: {
        fullName: input.customer.fullName,
        phone: input.customer.phone,
        ...(input.customer.phone2 ? { phone2: input.customer.phone2 } : {}),
      },
      delivery,
      items,
      subtotal: items.reduce((a, i) => a + i.unitPrice * i.qty, 0),
      ...(input.note ? { note: input.note } : {}),
      status: 'new',
      history: [{ status: 'new', at: createdAt }],
      lang: input.lang,
      accessKey: randomKey(),
    };

    const stats = (docs.get(STATS_DOC) as OverviewStats | null) ?? emptyStats();
    bump(stats, dayOf(createdAt), { orders: 1, amount: order.subtotal });
    stats.byStatus.new = (stats.byStatus.new ?? 0) + 1;
    pruneDays(stats, now);

    const touched = [...products.values()].map((p) => ({ ...p, updatedAt: createdAt }));
    const writes: Write[] = [
      ...touched.map((p): Write => ({ set: `products/${p.id}`, data: { ...p } })),
      { set: counterPath, data: { seq } },
      { set: STATS_DOC, data: { ...stats } },
      { create: orderPath, data: { ...order } },
    ];
    return { writes, result: { order, touched, existing: false } };
  });
}

export async function updateOrder(
  db: Firestore,
  id: string,
  patch: { status?: OrderStatus; adminNote?: string; tracking?: string },
): Promise<{ order: StoredOrder; touched: Product[] } | null> {
  return db.transaction<{ order: StoredOrder; touched: Product[] } | null>(async (tx) => {
    const orderPath = `orders/${id}`;
    const first = await db.getAll<unknown>([orderPath, STATS_DOC], tx);
    const order = first.get(orderPath) as StoredOrder | null;
    if (!order) return { writes: [], result: null };

    const next: StoredOrder = { ...order };
    if (patch.adminNote !== undefined) next.adminNote = patch.adminNote || undefined;
    if (patch.tracking !== undefined) next.tracking = patch.tracking || undefined;

    const writes: Write[] = [];
    let touched: Product[] = [];
    let result = next;
    const to = patch.status;
    if (to && to !== order.status) {
      const now = new Date().toISOString();
      const products = stockChanges(order.status, to) ? await readProducts(db, [order], tx) : new Map<string, Product>();
      const stats = (first.get(STATS_DOC) as OverviewStats | null) ?? emptyStats();
      result = moveStatus(next, to, stats, products, now);
      touched = [...products.values()].map((p) => ({ ...p, updatedAt: now }));
      writes.push(...touched.map((p): Write => ({ set: `products/${p.id}`, data: { ...p } })));
      writes.push({ set: STATS_DOC, data: { ...stats } });
    }

    writes.push({ set: orderPath, data: stored(result) });
    return { writes, result: { order: result, touched } };
  });
}

const stockChanges = (from: OrderStatus, to: OrderStatus) => RELEASED_STATUSES.includes(from) !== RELEASED_STATUSES.includes(to);

const stored = (o: StoredOrder) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

async function readProducts(db: Firestore, orders: StoredOrder[], tx: string) {
  const paths = [...new Set(orders.flatMap((o) => o.items.map((i) => `products/${i.productId}`)))];
  const docs = await db.getAll<Product>(paths, tx);
  const products = new Map<string, Product>();
  for (const d of docs.values()) if (d) products.set(d.id, structuredClone(d));
  return products;
}

function moveStatus(order: StoredOrder, to: OrderStatus, stats: OverviewStats, products: Map<string, Product>, now: string): StoredOrder {
  if (stockChanges(order.status, to)) adjust(products, order.items, RELEASED_STATUSES.includes(to) ? 1 : -1);
  stats.byStatus[order.status] = Math.max(0, (stats.byStatus[order.status] ?? 0) - 1);
  stats.byStatus[to] = (stats.byStatus[to] ?? 0) + 1;
  const day = dayOf(order.createdAt);
  if (order.status === 'delivered') bump(stats, day, { delivered: -1, deliveredAmount: -order.subtotal });
  if (to === 'delivered') bump(stats, day, { delivered: 1, deliveredAmount: order.subtotal });
  return { ...order, status: to, history: [...order.history, { status: to, at: now }] };
}

const compact = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;

export const SYNCED_STATUSES: readonly OrderStatus[] = ['confirmed', 'shipped'];

export interface ParcelUpdate {
  id: string;
  status?: OrderStatus;
  parcel: Parcel;
  tracking?: string;
}

export async function applyParcelUpdates(db: Firestore, updates: ParcelUpdate[]): Promise<{ orders: StoredOrder[]; touched: Product[] }> {
  if (!updates.length) return { orders: [], touched: [] };
  return db.transaction<{ orders: StoredOrder[]; touched: Product[] }>(async (tx) => {
    const paths = updates.map((u) => `orders/${u.id}`);
    const docs = await db.getAll<unknown>([...paths, STATS_DOC], tx);
    const current = (id: string) => docs.get(`orders/${id}`) as StoredOrder | null;
    const moves = updates.filter((u) => {
      const o = current(u.id);
      return !!o && !!u.status && u.status !== o.status && SYNCED_STATUSES.includes(o.status);
    });
    const restock = moves.filter((u) => stockChanges(current(u.id)!.status, u.status!)).map((u) => current(u.id)!);
    const products = restock.length ? await readProducts(db, restock, tx) : new Map<string, Product>();
    const stats = (docs.get(STATS_DOC) as OverviewStats | null) ?? emptyStats();
    const now = new Date().toISOString();
    const orders: StoredOrder[] = [];
    const writes: Write[] = [];
    for (const u of updates) {
      const o = current(u.id);
      if (!o) continue;
      let next: StoredOrder = { ...o, ...(u.tracking ? { tracking: u.tracking } : {}), parcel: compact({ ...o.parcel, ...u.parcel, syncedAt: now }) };
      if (moves.includes(u)) next = moveStatus(next, u.status!, stats, products, now);
      orders.push(next);
      writes.push({ set: `orders/${o.id}`, data: stored(next) });
    }
    const touched = [...products.values()].map((p) => ({ ...p, updatedAt: now }));
    writes.push(...touched.map((p): Write => ({ set: `products/${p.id}`, data: { ...p } })));
    if (moves.length) writes.push({ set: STATS_DOC, data: { ...stats } });
    return { writes, result: { orders, touched } };
  });
}

type ParcelProblem = 'not-found' | 'not-confirmed' | 'parcel-exists' | 'parcel-pending' | 'unknown-place';

export class ParcelStateError extends Error {
  readonly code: ParcelProblem;
  constructor(code: ParcelProblem) {
    super(code);
    this.code = code;
  }
}

export async function markParcel(db: Firestore, id: string, change: (o: StoredOrder) => StoredOrder): Promise<StoredOrder> {
  return db.transaction<StoredOrder>(async (tx) => {
    const path = `orders/${id}`;
    const docs = await db.getAll<StoredOrder>([path], tx);
    const order = docs.get(path);
    if (!order) throw new ParcelStateError('not-found');
    const next = change(order);
    const parcel = next.parcel ? compact(next.parcel) : undefined;
    const result: StoredOrder = { ...next, parcel: parcel && Object.keys(parcel).length ? parcel : undefined };
    return { writes: [{ set: path, data: stored(result) }], result };
  });
}

export async function deleteOrder(db: Firestore, id: string): Promise<'deleted' | 'not-found' | 'open'> {
  return db.transaction<'deleted' | 'not-found' | 'open'>(async (tx) => {
    const path = `orders/${id}`;
    const docs = await db.getAll<StoredOrder>([path], tx);
    const order = docs.get(path);
    if (!order) return { writes: [], result: 'not-found' };
    if (!CLOSED_STATUSES.includes(order.status)) return { writes: [], result: 'open' };
    return { writes: [{ delete: path }], result: 'deleted' };
  });
}
