import { Hono, type Context } from 'hono';
import type { AppEnv } from '../app.ts';
import { ADMIN_DOCS, forgetTokenVersion, hashPassword, sessionAccount, signToken, verifyPassword, type AdminSecrets } from '../lib/auth.ts';
import { emptyPixels, patchCatalog, PIXELS_DOC, readCatalog } from '../lib/catalog.ts';
import type { Write } from '../lib/firestore.ts';
import { uniqueSlug } from '../lib/http.ts';
import { adminOrder, deleteOrder, ParcelStateError, STATS_DOC, updateOrder, type StoredOrder } from '../lib/orders.ts';
import { createParcel, syncParcels } from '../lib/parcels.ts';
import { categorySchema, orderPatchSchema, pixelsSchema, productSchema } from '../lib/validate.ts';
import { YalidineBusyError, YalidineError } from '../lib/yalidine.ts';
import { TO_CALL_STATUSES } from '../types.ts';
import type { Category, OrderStatus, OverviewStats, PixelSettings, Product } from '../types.ts';

export const adminRoutes = new Hono<AppEnv>();

adminRoutes.use('*', async (c, next) => {
  const token = c.req.header('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const account = await sessionAccount(c.env.AUTH_SECRET, c.var.db, token);
  if (!account) return c.json({ error: 'unauthorized' }, 401);
  c.set('account', account);
  await next();
});

const checkId = async (c: Context<AppEnv>, next: () => Promise<void>) => {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(c.req.param('id') ?? '')) return c.json({ error: 'invalid', fields: ['id'] }, 400);
  await next();
};
adminRoutes.use('/:section/:id', checkId);
adminRoutes.use('/:section/:id/*', checkId);

function yalidineFailure(c: Context<AppEnv>, e: unknown) {
  if (e instanceof ParcelStateError) return c.json({ error: e.code }, e.code === 'not-found' ? 404 : 409);
  if (e instanceof YalidineBusyError) return c.json({ error: 'yalidine-busy', waitSeconds: Math.ceil(e.waitMs / 1000) }, 429);
  if (e instanceof YalidineError) {
    if (e.status === 503) return c.json({ error: 'yalidine-off' }, 503);
    return c.json({ error: e.uncertain ? 'yalidine-unsure' : 'yalidine-error', message: e.message.slice(0, 300) }, 502);
  }
  throw e;
}

const isMediaKey = (s: string) => s.startsWith('products/');
const mediaOf = (p: Product | null) =>
  p ? [...p.colors.flatMap((c) => c.images), ...(p.video?.kind === 'file' ? [p.video.src] : [])].filter(isMediaKey) : [];

const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

adminRoutes.get('/catalog', async (c) => c.json(await readCatalog(c.var.db, c.env.CATALOG)));

adminRoutes.put('/products/:id', async (c) => {
  const id = c.req.param('id');
  const body = (await c.req.json()) as { product: unknown; baseUpdatedAt?: string };
  const input = productSchema.parse(body.product);
  if (input.id !== id) return c.json({ error: 'invalid', fields: ['id'] }, 400);

  const db = c.var.db;
  const catalog = await readCatalog(db, c.env.CATALOG);
  const category = catalog.categories.find((x) => x.id === input.categoryId);
  if (!category) return c.json({ error: 'invalid', fields: ['categoryId'] }, 400);

  type Saved = { conflict: true; old: Product | null } | { conflict: false; product: Product; old: Product | null };
  const result = await db.transaction<Saved>(async (tx) => {
    const old = (await db.getAll<Product>([`products/${id}`], tx)).get(`products/${id}`) ?? null;
    if (old && (old.updatedAt ?? old.createdAt) !== body.baseUpdatedAt) {
      return { writes: [], result: { conflict: true, old } };
    }
    const now = new Date().toISOString();
    const taken = new Set(catalog.products.filter((p) => p.id !== id).map((p) => p.slug));
    const product: Product = clean({
      ...input,
      slug: input.slug && !taken.has(input.slug) ? input.slug : old?.slug && !taken.has(old.slug) ? old.slug : uniqueSlug(input.name.fr, id, taken),
      oldPrice: input.oldPrice && input.oldPrice > input.price ? input.oldPrice : undefined,
      colors: input.colors.map((col) => ({ ...col, stock: Object.fromEntries(category.sizes.map((s) => [s, col.stock[s] ?? 0])) })),
      createdAt: old?.createdAt ?? now,
      updatedAt: now,
    });
    return { writes: [{ set: `products/${id}`, data: { ...product } }], result: { conflict: false, product, old } };
  });

  if (result.conflict) return c.json({ error: 'changed', product: result.old }, 409);
  const keep = new Set(mediaOf(result.product));
  const gone = mediaOf(result.old).filter((k) => !keep.has(k));
  if (gone.length) c.executionCtx.waitUntil(c.env.MEDIA.delete(gone));
  await patchCatalog(db, c.env.CATALOG, { products: [result.product] });
  return c.json(result.product);
});

adminRoutes.delete('/products/:id', async (c) => {
  const id = c.req.param('id');
  const db = c.var.db;
  const old = await db.get<Product>(`products/${id}`);
  await db.commit([{ delete: `products/${id}` }]);
  const media = mediaOf(old);
  if (media.length) c.executionCtx.waitUntil(c.env.MEDIA.delete(media));
  await patchCatalog(db, c.env.CATALOG, { removeProduct: id });
  return c.json({ ok: true });
});

adminRoutes.put('/categories/:id', async (c) => {
  const id = c.req.param('id');
  const input = categorySchema.parse(await c.req.json());
  if (input.id !== id) return c.json({ error: 'invalid', fields: ['id'] }, 400);
  const db = c.var.db;
  const catalog = await readCatalog(db, c.env.CATALOG);
  const old = catalog.categories.find((x) => x.id === id);
  const taken = new Set(catalog.categories.filter((x) => x.id !== id).map((x) => x.slug));
  const category: Category = {
    ...input,
    slug: input.slug && !taken.has(input.slug) ? input.slug : old?.slug ?? uniqueSlug(input.name.fr, id, taken),
    position: old?.position ?? Math.max(-1, ...catalog.categories.map((x) => x.position)) + 1,
  };

  const writes: Write[] = [{ set: `categories/${id}`, data: { ...category } }];
  let products: Product[] = [];
  if (old && old.sizes.join('|') !== category.sizes.join('|')) {
    const removed = old.sizes.filter((s) => !category.sizes.includes(s));
    const docs = await db.query<Product>('products', { where: [['categoryId', '==', id]] });
    const busy = removed.filter((s) => docs.some((d) => d.data.colors.some((col) => (col.stock[s] ?? 0) > 0)));
    if (busy.length) return c.json({ error: 'size-in-use', sizes: busy }, 409);
    const now = new Date().toISOString();
    products = docs.map((d) => ({
      ...d.data,
      updatedAt: now,
      colors: d.data.colors.map((col) => ({ ...col, stock: Object.fromEntries(category.sizes.map((s) => [s, col.stock[s] ?? 0])) })),
    }));
    writes.push(...products.map((p): Write => ({ set: `products/${p.id}`, data: { ...p } })));
  }
  await db.commit(writes);
  const categories = old ? catalog.categories.map((x) => (x.id === id ? category : x)) : [...catalog.categories, category];
  await patchCatalog(db, c.env.CATALOG, { categories, products });
  return c.json(category);
});

adminRoutes.post('/categories/order', async (c) => {
  const { ids } = (await c.req.json()) as { ids?: unknown };
  if (!Array.isArray(ids) || !ids.every((x) => typeof x === 'string')) return c.json({ error: 'invalid' }, 400);
  const db = c.var.db;
  const catalog = await readCatalog(db, c.env.CATALOG);
  const categories = catalog.categories.map((cat) => ({ ...cat, position: ids.indexOf(cat.id) < 0 ? ids.length : ids.indexOf(cat.id) }));
  await db.commit(categories.map((cat): Write => ({ set: `categories/${cat.id}`, data: { ...cat } })));
  await patchCatalog(db, c.env.CATALOG, { categories });
  return c.json({ ok: true });
});

adminRoutes.delete('/categories/:id', async (c) => {
  const id = c.req.param('id');
  const db = c.var.db;
  if (await db.count('products', { where: [['categoryId', '==', id]] })) return c.json({ error: 'category-in-use' }, 409);
  await db.commit([{ delete: `categories/${id}` }]);
  const catalog = await readCatalog(db, c.env.CATALOG);
  await patchCatalog(db, c.env.CATALOG, { categories: catalog.categories.filter((x) => x.id !== id) });
  return c.json({ ok: true });
});

const IMAGE_TYPES: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/avif': 'avif' };
const VIDEO_TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_VIDEO = 95 * 1024 * 1024;

adminRoutes.put('/media', async (c) => {
  const productId = c.req.query('productId') ?? '';
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(productId)) return c.json({ error: 'invalid', fields: ['productId'] }, 400);
  const type = (c.req.header('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const isImage = Object.hasOwn(IMAGE_TYPES, type);
  const ext = isImage ? IMAGE_TYPES[type] : Object.hasOwn(VIDEO_TYPES, type) ? VIDEO_TYPES[type] : undefined;
  if (!ext) return c.json({ error: 'file-type' }, 415);
  const size = Number(c.req.header('content-length') ?? 0);
  const max = isImage ? MAX_IMAGE : MAX_VIDEO;
  if (!size || size > max) return c.json({ error: 'file-size', max }, 413);
  if (!c.req.raw.body) return c.json({ error: 'empty' }, 400);
  const key = `products/${productId}/${crypto.randomUUID().replace(/-/g, '')}.${ext}`;
  await c.env.MEDIA.put(key, c.req.raw.body, {
    httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' },
  });
  return c.json({ key }, 201);
});

adminRoutes.delete('/media', async (c) => {
  const key = c.req.query('key') ?? '';
  if (!isMediaKey(key) || key.includes('..')) return c.json({ error: 'invalid' }, 400);
  await c.env.MEDIA.delete(key);
  return c.json({ ok: true });
});

const PAGE = 25;
const STATUSES: OrderStatus[] = ['new', 'noanswer', 'confirmed', 'shipped', 'delivered', 'returned', 'cancelled'];

adminRoutes.get('/orders', async (c) => {
  const db = c.var.db;
  const q = (c.req.query('q') ?? '').trim();
  const status = c.req.query('status') as OrderStatus | undefined;
  const cursor = c.req.query('cursor');

  if (q) {
    const digits = q.replace(/\D/g, '').replace(/^213/, '0');
    const where: [string, '==', string] | null = /^mn-/i.test(q)
      ? ['number', '==', q.toUpperCase()]
      : /^0[567]\d{8}$/.test(digits)
        ? ['customer.phone', '==', digits]
        : null;
    if (!where) return c.json({ orders: [], next: null });
    const docs = await db.query<StoredOrder>('orders', { where: [where], limit: PAGE });
    const orders = docs.map((d) => adminOrder(d.data)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return c.json({ orders, next: null });
  }

  const docs = await db.query<StoredOrder>('orders', {
    where: status && STATUSES.includes(status) ? [['status', '==', status]] : [],
    orderBy: [['createdAt', 'desc']],
    limit: PAGE,
    ...(cursor ? { startAfter: [cursor] } : {}),
  });
  const orders = docs.map((d) => adminOrder(d.data));
  return c.json({ orders, next: orders.length === PAGE ? orders[orders.length - 1].createdAt : null });
});

adminRoutes.patch('/orders/:id', async (c) => {
  const patch = orderPatchSchema.parse(await c.req.json());
  const db = c.var.db;
  const res = await updateOrder(db, c.req.param('id'), patch);
  if (!res) return c.json({ error: 'not-found' }, 404);
  if (res.touched.length) await patchCatalog(db, c.env.CATALOG, { products: res.touched });
  return c.json(adminOrder(res.order));
});

adminRoutes.post('/orders/:id/parcel', async (c) => {
  try {
    return c.json(adminOrder(await createParcel(c.var.db, c.env, c.req.param('id'))));
  } catch (e) {
    return yalidineFailure(c, e);
  }
});

adminRoutes.post('/parcels/sync', async (c) => {
  try {
    const db = c.var.db;
    const res = await syncParcels(db, c.env);
    if (res.touched.length) await patchCatalog(db, c.env.CATALOG, { products: res.touched });
    return c.json({ checked: res.checked, updated: res.updated });
  } catch (e) {
    return yalidineFailure(c, e);
  }
});

adminRoutes.delete('/orders/:id', async (c) => {
  const res = await deleteOrder(c.var.db, c.req.param('id'));
  if (res === 'not-found') return c.json({ error: 'not-found' }, 404);
  if (res === 'open') return c.json({ error: 'order-open' }, 409);
  return c.json({ ok: true });
});

adminRoutes.get('/overview', async (c) => {
  const db = c.var.db;
  const [stats, toCall, latest] = await Promise.all([
    db.get<OverviewStats>(STATS_DOC),
    db.query<StoredOrder>('orders', { where: [['status', 'in', [...TO_CALL_STATUSES]]], orderBy: [['createdAt', 'asc']], limit: 50 }),
    db.query<StoredOrder>('orders', { orderBy: [['createdAt', 'desc']], limit: 8 }),
  ]);
  return c.json({
    stats: stats ?? { days: {}, byStatus: {} },
    toCall: toCall.map((d) => adminOrder(d.data)),
    latest: latest.map((d) => adminOrder(d.data)),
  });
});

adminRoutes.get('/settings/pixels', async (c) => {
  const saved = await c.var.db.get<PixelSettings>(PIXELS_DOC);
  return c.json({ ...emptyPixels(), ...saved });
});

adminRoutes.put('/settings/pixels', async (c) => {
  const pixels = pixelsSchema.parse(await c.req.json()) as PixelSettings;
  const db = c.var.db;
  await db.commit([{ set: PIXELS_DOC, data: { ...pixels } }]);
  await patchCatalog(db, c.env.CATALOG, { pixels });
  return c.json(pixels);
});

adminRoutes.post('/password', async (c) => {
  const { current, next } = (await c.req.json()) as { current?: unknown; next?: unknown };
  if (typeof current !== 'string' || typeof next !== 'string' || next.length < 10 || next.length > 200) {
    return c.json({ error: 'invalid', fields: ['next'] }, 400);
  }
  const db = c.var.db;
  const account = c.var.account;
  const path = ADMIN_DOCS[account];
  const admin = await db.get<AdminSecrets>(path);
  if (!admin || !(await verifyPassword(current, admin.passwordHash))) return c.json({ error: 'wrong-password' }, 401);
  const tokenVersion = admin.tokenVersion + 1;
  await db.commit([{ set: path, data: { passwordHash: await hashPassword(next), tokenVersion } }]);
  forgetTokenVersion(account);
  return c.json({ token: await signToken(c.env.AUTH_SECRET, tokenVersion, account) });
});
