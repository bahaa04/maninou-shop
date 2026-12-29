import type { Product } from '../types.ts';

const day = (iso?: string) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : undefined);

export function sitemapXml(site: string, products: Product[]): string {
  const base = site.replace(/\/+$/, '');
  const urls: { loc: string; lastmod?: string }[] = [
    { loc: `${base}/` },
    { loc: `${base}/boutique` },
    ...products
      .filter((p) => p.visible && p.slug)
      .map((p) => ({ loc: `${base}/produit/${encodeURIComponent(p.slug)}`, lastmod: day(p.updatedAt ?? p.createdAt) })),
  ];
  const rows = urls.map((u) => `  <url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`;
}
