import { LOW_STOCK, NEW_DAYS } from '../data/shop';
import type { Category, Product, ProductColor } from '../data/types';

export const sizesOf = (p: Product, categories: Category[]): string[] =>
  categories.find((c) => c.id === p.categoryId)?.sizes ?? Object.keys(p.colors[0]?.stock ?? {});

export const stockOf = (c: ProductColor | undefined, size: string) => (c && Object.hasOwn(c.stock, size) ? c.stock[size] : 0);
const colorStock = (c: ProductColor) => Object.values(c.stock).reduce((a, b) => a + b, 0);
export const productStock = (p: Product) => p.colors.reduce((a, c) => a + colorStock(c), 0);

export const sizesInStock = (p: Product, categories: Category[]) => sizesOf(p, categories).filter((s) => p.colors.some((c) => stockOf(c, s) > 0));

export const isOnSale = (p: Product) => !!p.oldPrice && p.oldPrice > p.price;
export const discount = (p: Product) => (isOnSale(p) ? Math.round((1 - p.price / p.oldPrice!) * 100) : 0);
export const isNew = (p: Product) => Date.now() - new Date(p.createdAt).getTime() < NEW_DAYS * 86_400_000;

export const cover = (p: Product) => p.colors.find((c) => c.images.length)?.images[0] ?? '';

export function runningOut(products: Product[], categories: Category[]) {
  return products
    .filter((p) => p.visible)
    .flatMap((p) =>
      p.colors.flatMap((c) =>
        sizesOf(p, categories)
          .filter((s) => s in c.stock && stockOf(c, s) <= LOW_STOCK)
          .map((size) => ({ product: p, color: c, size, left: stockOf(c, size) })),
      ),
    )
    .sort((a, b) => a.left - b.left);
}

export type ColorFamily = 'black' | 'white' | 'grey' | 'blue' | 'green' | 'red' | 'orange' | 'brown' | 'beige' | 'pink' | 'yellow' | 'purple';

export function familyOf(hex: string): ColorFamily {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (l < 0.15) return 'black';
  if (l > 0.9) return 'white';
  if (s < 0.12) return 'grey';
  if (h < 14 || h >= 345) return l > 0.68 ? 'pink' : 'red';
  if (h < 48) return l > 0.62 ? 'beige' : s > 0.6 && l > 0.42 ? 'orange' : 'brown';
  if (h < 68) return s > 0.5 ? 'yellow' : 'green';
  if (h < 185) return 'green';
  if (h < 262) return 'blue';
  if (h < 315) return 'purple';
  return 'pink';
}
