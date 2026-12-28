import { Hono } from 'hono';
import type { AppEnv } from '../app.ts';
import { hasValue } from '../env.ts';
import { ADMIN_DOC, readToken, currentTokenVersion, signToken, verifyPassword, type AdminSecrets } from '../lib/auth.ts';
import { PIXELS_DOC, patchCatalog, publicCatalog, readCatalog } from '../lib/catalog.ts';
import { sendPurchase } from '../lib/events.ts';
import { turnstileOn, turnstileSiteKey, verifyTurnstile } from '../lib/turnstile.ts';
import { sendOrderAlert, whatsappReady } from '../lib/whatsapp.ts';
import { clientIp, tooMany } from '../lib/http.ts';
import { createOrder, DeliveryError, OrderIdTakenError, OutOfStockError, publicOrder } from '../lib/orders.ts';
import { newOrderSchema } from '../lib/validate.ts';
import type { NewOrder, PixelSettings } from '../types.ts';

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get('/catalog', async (c) => {
  const catalog = publicCatalog(await readCatalog(c.var.db, c.env.CATALOG));
  c.header('Cache-Control', 'public, max-age=30');
  return c.json({ ...catalog, turnstile: turnstileSiteKey(c.env) });
});

const MIN_FILL_MS = 2500;

publicRoutes.post('/orders', async (c) => {
  const ip = clientIp(c.req.raw);
  if (tooMany('order', ip, 8, 60 * 60_000)) return c.json({ error: 'too-many' }, 429);

  const input = newOrderSchema.parse(await c.req.json()) as NewOrder;
  if (input.website || !input.startedAt || Date.now() - input.startedAt < MIN_FILL_MS) {
    return c.json({ error: 'rejected' }, 422);
  }
  if (turnstileOn(c.env) && !(await verifyTurnstile(c.env, input.turnstile, ip, new URL(c.req.url).hostname))) {
    return c.json({ error: 'bot-check' }, 403);
  }

  try {
    const { order, touched, existing } = await createOrder(c.var.db, input);
    if (!existing) {
      const db = c.var.db;
      const env = c.env;
      c.executionCtx.waitUntil(patchCatalog(db, env.CATALOG, { products: touched }));
      if (whatsappReady(env)) {
        const adminUrl = `${new URL(c.req.url).origin}/admin/commandes`;
        c.executionCtx.waitUntil(sendOrderAlert(env, order, adminUrl).catch((e) => console.error('order alert', e)));
      }
      if (hasValue(env.META_CAPI_TOKEN) || hasValue(env.TIKTOK_EVENTS_TOKEN)) {
        c.executionCtx.waitUntil(
          db
            .get<PixelSettings>(PIXELS_DOC)
            .then((pixels) =>
              sendPurchase(env, pixels, publicOrder(order), {
                ip,
                userAgent: c.req.header('user-agent'),
                tracking: input.tracking,
              }),
            )
            .catch((e) => console.error('purchase event', e)),
        );
      }
    }
    return c.json({ order: publicOrder(order) }, existing ? 200 : 201);
  } catch (e) {
    if (e instanceof OutOfStockError) return c.json({ error: 'out-of-stock', lines: e.lines }, 409);
    if (e instanceof OrderIdTakenError) return c.json({ error: 'order-conflict' }, 409);
    if (e instanceof DeliveryError) return c.json({ error: 'delivery' }, 422);
    throw e;
  }
});

publicRoutes.post('/auth/login', async (c) => {
  if (tooMany('login', clientIp(c.req.raw), 8, 15 * 60_000)) return c.json({ error: 'too-many' }, 429);
  const { password } = (await c.req.json()) as { password?: unknown };
  if (typeof password !== 'string' || !password || password.length > 200) return c.json({ error: 'wrong-password' }, 401);
  const admin = await c.var.db.get<AdminSecrets>(ADMIN_DOC);
  if (!admin) return c.json({ error: 'no-password' }, 503);
  if (!(await verifyPassword(password, admin.passwordHash))) {
    return c.json({ error: 'wrong-password' }, 401);
  }
  return c.json({ token: await signToken(c.env.AUTH_SECRET, admin.tokenVersion) });
});

publicRoutes.get('/auth/check', async (c) => {
  const token = c.req.header('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const v = token ? await readToken(c.env.AUTH_SECRET, token) : null;
  const ok = v !== null && v === (await currentTokenVersion(c.var.db));
  return c.json({ ok }, ok ? 200 : 401);
});
