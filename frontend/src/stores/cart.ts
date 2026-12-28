import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { stockOf } from '../lib/catalog';
import { useCatalog } from './catalog';
import type { CartLine, Product, ProductColor } from '../data/types';

const lineKey = (l: Pick<CartLine, 'productId' | 'colorId' | 'size'>) => `${l.productId}|${l.colorId}|${l.size}`;

interface CartState {
  lines: CartLine[];
  add: (line: CartLine) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      add: (line) =>
        set((s) => {
          const key = lineKey(line);
          return s.lines.some((l) => lineKey(l) === key)
            ? { lines: s.lines.map((l) => (lineKey(l) === key ? { ...l, qty: l.qty + line.qty } : l)) }
            : { lines: [...s.lines, line] };
        }),
      setQty: (key, qty) => set((s) => ({ lines: s.lines.map((l) => (lineKey(l) === key ? { ...l, qty: Math.max(1, qty) } : l)) })),
      remove: (key) => set((s) => ({ lines: s.lines.filter((l) => lineKey(l) !== key) })),
      clear: () => set({ lines: [] }),
    }),
    { name: 'mn-cart' },
  ),
);

export const useCartDrawer = create<{ open: boolean; setOpen: (v: boolean) => void }>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

interface CartItem extends CartLine {
  key: string;
  product: Product;
  color: ProductColor;
  left: number;
}

function resolveLines(lines: CartLine[], products: Product[]): CartItem[] {
  return lines.flatMap((l) => {
    const product = products.find((p) => p.id === l.productId && p.visible);
    const color = product?.colors.find((c) => c.id === l.colorId);
    if (!product || !color) return [];
    const left = stockOf(color, l.size);
    return [{ ...l, key: lineKey(l), product, color, left, qty: left > 0 ? Math.min(l.qty, left) : l.qty }];
  });
}

export function useCartItems() {
  const lines = useCart((s) => s.lines);
  const products = useCatalog((s) => s.products);
  const items = resolveLines(lines, products);
  const sellable = items.filter((i) => i.left > 0);
  return {
    items,
    sellable,
    count: items.reduce((a, i) => a + i.qty, 0),
    subtotal: sellable.reduce((a, i) => a + i.qty * i.product.price, 0),
  };
}
