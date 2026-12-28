import { createApp } from './app.ts';
import type { Env } from './env.ts';
import { missingSettings } from './env.ts';
import { patchCatalog, rebuildCatalog } from './lib/catalog.ts';
import { firestoreFrom } from './lib/firestore.ts';
import { syncParcels } from './lib/parcels.ts';
import { yalidineReady } from './lib/yalidine.ts';
import type { Product } from './types.ts';

const app = createApp();

async function hourly(env: Env, at: number) {
  const db = firestoreFrom(env);
  let touched: Product[] = [];
  if (yalidineReady(env)) {
    try {
      touched = (await syncParcels(db, env, 20_000)).touched;
    } catch (e) {
      console.error('parcel sync', e);
    }
  }
  if (new Date(at).getUTCHours() === 3) await rebuildCatalog(db, env.CATALOG);
  else if (touched.length) await patchCatalog(db, env.CATALOG, { products: touched });
}

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    if (missingSettings(env).length) return;
    ctx.waitUntil(hourly(env, event.scheduledTime).catch((e) => console.error('scheduled', e)));
  },
} satisfies ExportedHandler<Env>;
