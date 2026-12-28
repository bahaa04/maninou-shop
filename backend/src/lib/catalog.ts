import type { Firestore } from './firestore.ts';
import type { Catalog, Category, PixelSettings, Product, PublicPixels } from '../types.ts';

const KEY = 'catalog:v1';
export const PIXELS_DOC = 'settings/pixels';

export const emptyPixels = (): PixelSettings => ({
  meta: { id: '', enabled: false, testCode: '' },
  tiktok: { id: '', enabled: false, testCode: '' },
  snapchat: { id: '', enabled: false },
  google: { id: '', enabled: false },
});

const publicPixels = (p: PixelSettings): PublicPixels =>
  Object.fromEntries(Object.entries(p).filter(([, c]) => c.enabled && c.id).map(([k, c]) => [k, c.id]));

const byPosition = (a: Category, b: Category) => a.position - b.position || a.id.localeCompare(b.id);
const byNewest = (a: Product, b: Product) => b.createdAt.localeCompare(a.createdAt);

export async function rebuildCatalog(db: Firestore, kv: KVNamespace): Promise<Catalog> {
  const [categories, products, pixels] = await Promise.all([
    db.query<Category>('categories'),
    db.query<Product>('products'),
    db.get<PixelSettings>(PIXELS_DOC),
  ]);
  const catalog: Catalog = {
    version: Date.now(),
    categories: categories.map((d) => d.data).sort(byPosition),
    products: products.map((d) => d.data).sort(byNewest),
    pixels: publicPixels({ ...emptyPixels(), ...pixels }),
  };
  await kv.put(KEY, JSON.stringify(catalog));
  return catalog;
}

export async function readCatalog(db: Firestore, kv: KVNamespace): Promise<Catalog> {
  const raw = await kv.get<Catalog>(KEY, 'json');
  return raw ?? rebuildCatalog(db, kv);
}

export const publicCatalog = (c: Catalog): Catalog => ({ ...c, products: c.products.filter((p) => p.visible) });

type Patch = {
  products?: Product[];
  removeProduct?: string;
  categories?: Category[];
  pixels?: PixelSettings;
};

export async function patchCatalog(db: Firestore, kv: KVNamespace, patch: Patch): Promise<void> {
  try {
    const current = await kv.get<Catalog>(KEY, 'json');
    if (!current) {
      await rebuildCatalog(db, kv);
      return;
    }
    let products = current.products;
    for (const p of patch.products ?? []) {
      products = products.some((x) => x.id === p.id) ? products.map((x) => (x.id === p.id ? p : x)) : [p, ...products];
    }
    if (patch.removeProduct) products = products.filter((p) => p.id !== patch.removeProduct);
    const next: Catalog = {
      version: Date.now(),
      categories: patch.categories ? [...patch.categories].sort(byPosition) : current.categories,
      products: [...products].sort(byNewest),
      pixels: patch.pixels ? publicPixels(patch.pixels) : current.pixels,
    };
    await kv.put(KEY, JSON.stringify(next));
  } catch (e) {
    console.error('catalog patch failed', e);
  }
}
