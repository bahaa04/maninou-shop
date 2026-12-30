import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { ZodError } from 'zod';
import { missingSettings, hasValue, type Env } from './env.ts';
import type { AdminAccount } from './lib/auth.ts';
import { publicCatalog, readCatalog } from './lib/catalog.ts';
import { FirestoreError, firestoreFrom, type Firestore } from './lib/firestore.ts';
import { originAllowed } from './lib/http.ts';
import { sitemapXml } from './lib/sitemap.ts';
import { setSiteDisabled, siteControlAuthorized, siteControlConfigured, siteDisabled } from './lib/site-control.ts';
import { turnstileOn } from './lib/turnstile.ts';
import { whatsappReady } from './lib/whatsapp.ts';
import { publicRoutes } from './routes/public.ts';
import { adminRoutes } from './routes/admin.ts';
import type { Product } from './types.ts';

export type AppEnv = { Bindings: Env; Variables: { db: Firestore; account: AdminAccount } };

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/i;
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

const jsonLimit = bodyLimit({ maxSize: 256 * 1024, onError: (c) => c.json({ error: 'too-large' }, 413) });

export function createApp() {
  const app = new Hono<AppEnv>();

  app.use(
    '/api/*',
    cors({
      origin: (origin, c) => {
        if (!origin) return null;
        if (LOCAL_ORIGIN.test(origin) && !LOCAL_HOST.test(new URL(c.req.url).hostname)) return null;
        return originAllowed(origin, c.env.ALLOWED_ORIGINS ?? '') ? origin : null;
      },
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowHeaders: ['Content-Type', 'Authorization'],
      maxAge: 86400,
    }),
  );

  app.use('/api/*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
  });

  app.use('/api/*', (c, next) => (c.req.path === '/api/admin/media' ? next() : jsonLimit(c, next)));

  app.get('/api/health', async (c) => {
    const missing = missingSettings(c.env);
    let firestore = 'not checked';
    if (!missing.some((m) => m.startsWith('FIREBASE'))) {
      try {
        await firestoreFrom(c.env).get('settings/admin');
        firestore = 'ok';
      } catch (e) {
        console.error('health: firestore', e);
        firestore = 'error';
      }
    }
    return c.json({
      ok: missing.length === 0 && firestore === 'ok',
      missing,
      firestore,
      optional: {
        metaConversionsApi: hasValue(c.env.META_CAPI_TOKEN),
        tiktokEventsApi: hasValue(c.env.TIKTOK_EVENTS_TOKEN),
        yalidine: hasValue(c.env.YALIDINE_API_ID) && hasValue(c.env.YALIDINE_API_TOKEN),
        whatsappAlerts: whatsappReady(c.env),
        turnstile: turnstileOn(c.env),
      },
    });
  });

  app.get('/sitemap.xml', async (c) => {
    const site = hasValue(c.env.SITE_URL) ? c.env.SITE_URL : new URL(c.req.url).origin;
    let products: Product[] = [];
    if (!missingSettings(c.env).length) {
      try {
        products = publicCatalog(await readCatalog(firestoreFrom(c.env), c.env.CATALOG)).products;
      } catch (e) {
        console.error('sitemap', e);
      }
    }
    return c.body(sitemapXml(site, products), 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  });

  const setSite = async (c: Context<AppEnv>, disabled: boolean) => {
    if (!siteControlConfigured(c.env)) return c.json({ error: 'not-found' }, 404);
    if (!siteControlAuthorized(c.env, c.req.header('authorization'))) return c.json({ error: 'unauthorized' }, 401);
    await setSiteDisabled(c.env, disabled);
    return c.json({ ok: true, disabled });
  };
  app.post('/api/site/disable', (c) => setSite(c, true));
  app.post('/api/site/enable', (c) => setSite(c, false));
  app.get('/api/site/status', async (c) => {
    if (!siteControlConfigured(c.env)) return c.json({ error: 'not-found' }, 404);
    if (!siteControlAuthorized(c.env, c.req.header('authorization'))) return c.json({ error: 'unauthorized' }, 401);
    return c.json({ disabled: await siteDisabled(c.env) });
  });

  app.use('/api/*', async (c, next) => {
    if (siteControlConfigured(c.env)) {
      const p = c.req.path;
      const exempt = p.startsWith('/api/admin') || p.startsWith('/api/auth') || p.startsWith('/api/site');
      if (!exempt && (await siteDisabled(c.env))) return c.json({ error: 'maintenance' }, 503);
    }
    await next();
  });

  app.use('/api/*', async (c, next) => {
    if (missingSettings(c.env).length) return c.json({ error: 'not-configured' }, 503);
    c.set('db', firestoreFrom(c.env));
    await next();
  });

  app.route('/api', publicRoutes);
  app.route('/api/admin', adminRoutes);

  app.notFound((c) => c.json({ error: 'not-found' }, 404));

  app.onError((err, c) => {
    if (err instanceof ZodError) {
      return c.json({ error: 'invalid', fields: err.issues.map((i) => i.path.join('.') || i.message) }, 400);
    }
    if (err instanceof SyntaxError) return c.json({ error: 'invalid-json' }, 400);
    console.error(err);
    if (err instanceof FirestoreError && err.code === 'INVALID_PATH') return c.json({ error: 'invalid' }, 400);
    if (err instanceof FirestoreError && err.code === 'AUTH') return c.json({ error: 'database-unavailable' }, 503);
    return c.json({ error: 'server' }, 500);
  });

  return app;
}
