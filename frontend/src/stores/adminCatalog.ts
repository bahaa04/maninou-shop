import { create } from 'zustand';
import { api } from '../services/api';
import type { Category, Product } from '../data/types';

interface AdminCatalogState {
  categories: Category[];
  products: Product[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  load: () => Promise<void>;
  putProduct: (p: Product) => void;
  dropProduct: (id: string) => void;
  putCategory: (c: Category) => void;
  setCategories: (list: Category[]) => void;
  dropCategory: (id: string) => void;
}

export const useAdminCatalog = create<AdminCatalogState>()((set) => ({
  categories: [],
  products: [],
  status: 'idle',
  async load() {
    set((s) => ({ status: s.status === 'ready' ? 'ready' : 'loading' }));
    try {
      const c = await api.admin.catalog();
      set({ categories: c.categories, products: c.products, status: 'ready' });
    } catch {
      set((s) => ({ status: s.status === 'ready' ? 'ready' : 'error' }));
    }
  },
  putProduct: (p) =>
    set((s) => ({ products: s.products.some((x) => x.id === p.id) ? s.products.map((x) => (x.id === p.id ? p : x)) : [p, ...s.products] })),
  dropProduct: (id) => set((s) => ({ products: s.products.filter((p) => p.id !== id) })),
  putCategory: (c) =>
    set((s) => ({ categories: s.categories.some((x) => x.id === c.id) ? s.categories.map((x) => (x.id === c.id ? c : x)) : [...s.categories, c] })),
  setCategories: (categories) => set({ categories }),
  dropCategory: (id) => set((s) => ({ categories: s.categories.filter((c) => c.id !== id) })),
}));
