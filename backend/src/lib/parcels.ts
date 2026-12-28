import { YALIDINE_FROM } from '../../../frontend/src/data/yalidine.ts';
import { communeById, courierWilayaName, officeById } from '../../../frontend/src/lib/delivery.ts';
import type { Firestore } from './firestore.ts';
import { applyParcelUpdates, markParcel, ParcelStateError, SYNCED_STATUSES, type ParcelUpdate, type StoredOrder } from './orders.ts';
import { orderStatusFor, yalidine, YalidineError, yalidineReady, type YalidineKeys } from './yalidine.ts';
import type { Product } from '../types.ts';

const PENDING_MS = 120_000;
const BATCH = 40;
const BOX = { length: 30, width: 25, height: 10, weight: 1 };
const TRACKING = /^yal-[A-Za-z0-9]+$/i;

interface Created {
  success?: boolean;
  tracking?: string;
  label?: string;
  message?: string;
}

interface Listed {
  tracking?: string;
  order_id?: string;
  label?: string;
  last_status?: string;
  date_last_status?: string;
}

function parcelFor(order: StoredOrder) {
  const office = order.delivery.mode === 'desk' ? officeById(order.delivery.officeId) : undefined;
  const commune = communeById(office ? office.commune : order.delivery.communeId);
  if (!commune || (order.delivery.mode === 'desk' && !office)) throw new ParcelStateError('unknown-place');
  const [first, ...rest] = order.customer.fullName.trim().split(/\s+/);
  const items = order.items.map((i) => `${i.name.fr} ${i.color.fr} ${i.size} x${i.qty}`).join(', ');
  return {
    order_id: order.number,
    from_wilaya_name: courierWilayaName(YALIDINE_FROM),
    firstname: first,
    familyname: rest.join(' ') || first,
    contact_phone: [order.customer.phone, order.customer.phone2].filter(Boolean).join(','),
    address: office ? office.address : (order.delivery.address ?? commune.name),
    to_commune_name: commune.name,
    to_wilaya_name: courierWilayaName(commune.wilaya),
    product_list: items.length > 250 ? `${items.slice(0, 247)}...` : items,
    price: order.subtotal,
    do_insurance: false,
    declared_value: order.subtotal,
    ...BOX,
    freeshipping: false,
    is_stopdesk: !!office,
    ...(office ? { stopdesk_id: office.id } : {}),
    has_exchange: false,
  };
}

export async function createParcel(db: Firestore, env: YalidineKeys, id: string): Promise<StoredOrder> {
  if (!yalidineReady(env)) throw new YalidineError(503, 'yalidine-off');
  let stale = false;
  const claimed = await markParcel(db, id, (o) => {
    if (o.tracking) throw new ParcelStateError('parcel-exists');
    if (o.status !== 'confirmed') throw new ParcelStateError('not-confirmed');
    parcelFor(o);
    const since = o.parcel?.pendingAt ? Date.parse(o.parcel.pendingAt) : 0;
    if (since && Date.now() - since < PENDING_MS) throw new ParcelStateError('parcel-pending');
    stale = since > 0;
    return { ...o, parcel: { ...o.parcel, pendingAt: new Date().toISOString() } };
  });

  let made: { tracking: string; label?: string } | undefined;
  try {
    if (stale) {
      const res = await yalidine<{ data?: Listed[] }>(db, env, `parcels/?order_id=${encodeURIComponent(claimed.number)}`);
      const hit = res.data?.find((p) => p.order_id === claimed.number && p.tracking);
      if (hit?.tracking) made = { tracking: hit.tracking, label: hit.label };
    }
    if (!made) {
      const res = await yalidine<Record<string, Created>>(db, env, 'parcels/', { method: 'POST', body: [parcelFor(claimed)] });
      const r = res[claimed.number] ?? Object.values(res)[0];
      if (!r?.success || !r.tracking) throw new YalidineError(422, r?.message?.trim() || 'yalidine-refused');
      made = { tracking: r.tracking, label: r.label };
    }
  } catch (e) {
    if (!(e instanceof YalidineError && e.uncertain)) {
      await markParcel(db, id, (o) => ({ ...o, parcel: { ...o.parcel, pendingAt: undefined } })).catch((err) => console.error('parcel release', err));
    }
    throw e;
  }
  const done = made;
  return markParcel(db, id, (o) => ({ ...o, tracking: done.tracking, parcel: { ...o.parcel, pendingAt: undefined, label: done.label } }));
}

export async function syncParcels(db: Firestore, env: YalidineKeys, maxWaitMs = 8000): Promise<{ checked: number; updated: number; touched: Product[] }> {
  const docs = await db.query<StoredOrder>('orders', { where: [['status', 'in', [...SYNCED_STATUSES]]], limit: 200 });
  const open = docs.map((d) => d.data).filter((o) => TRACKING.test(o.tracking ?? ''));
  const updates: ParcelUpdate[] = [];
  let checked = 0;
  for (let i = 0; i < open.length; i += BATCH) {
    const batch = open.slice(i, i + BATCH);
    const list = batch.map((o) => encodeURIComponent(o.tracking!)).join(',');
    const res = await yalidine<{ data?: Listed[] }>(db, env, `parcels/?tracking=${list}`, { maxWaitMs });
    for (const p of res.data ?? []) {
      const order = batch.find((o) => o.tracking!.toLowerCase() === p.tracking?.toLowerCase());
      if (!order || !p.last_status) continue;
      checked++;
      const to = orderStatusFor(p.last_status);
      const status = to && to !== order.status ? to : undefined;
      const parcel = { status: p.last_status, statusAt: p.date_last_status, label: p.label ?? order.parcel?.label };
      if (!status && order.parcel?.status === parcel.status && order.parcel?.statusAt === parcel.statusAt) continue;
      updates.push({ id: order.id, status, parcel });
    }
  }
  const res = await applyParcelUpdates(db, updates);
  return { checked, updated: res.orders.length, touched: res.touched };
}
