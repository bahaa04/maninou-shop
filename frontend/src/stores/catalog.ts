import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '../services/api';
import type { Catalog, Category, Product, PublicPixels } from '../data/types';

interface CatalogState {
  version: number;
  categories: Category[];
  products: Product[];
  pixels: PublicPixels;
  turnstile?: string;
  status: 'idle' | 'loading' | 'ready' | 'error';
  load: () => Promise<void>;
}

let inflight: Promise<void> | null = null;

export const useCatalog = create<CatalogState>()(
  persist(
    (set, get) => ({
      version: 0,
      categories: [],
      products: [],
      pixels: {},
      status: 'idle',
      load() {
        inflight ??= (async () => {
          if (!get().version) set({ status: 'loading' });
          try {
            const c: Catalog = await api.catalog();
            set({ ...c, turnstile: c.turnstile, status: 'ready' });
          } catch {
            set({ status: get().version ? 'ready' : 'error' });
          } finally {
            inflight = null;
          }
        })();
        return inflight;
      },
    }),
    {
      name: 'mn-catalog-v2',
      partialize: (s) => ({ version: s.version, categories: s.categories, products: s.products, pixels: s.pixels, turnstile: s.turnstile }),
    },
  ),
);
