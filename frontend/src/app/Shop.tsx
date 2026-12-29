import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { IconSearch, IconX } from '@tabler/icons-react';
import { useLang } from '../i18n';
import { usePageMeta } from '../lib/hooks';
import { useCatalog } from '../stores/catalog';
import { ProductGrid } from '../components/product/ProductGrid';
import { Button } from '../components/ui/Button';
import { familyOf, isNew, isOnSale, type ColorFamily } from '../lib/catalog';
import { normalize, pick, cn, formatDA } from '../lib/format';

const PRICE_STEPS = [5000, 10000, 15000, 20000, 30000];

export function Shop() {
  const { t } = useTranslation();
  const lang = useLang();
  const [searchParams, setSearchParams] = useSearchParams();
  const products = useCatalog((s) => s.products);
  const categories = useCatalog((s) => s.categories);

  const q = searchParams.get('q') || '';
  const catSlug = searchParams.get('cat');
  const activeCategory = categories.find((c) => c.slug === catSlug);
  const colorFamily = searchParams.get('couleur') as ColorFamily | null;
  const maxPrice = searchParams.get('prix') ? parseInt(searchParams.get('prix')!, 10) : null;
  const promoOnly = searchParams.get('promo') === '1';
  const stockOnly = searchParams.get('dispo') === '1';
  const newOnly = searchParams.get('nouveau') === '1';
  const sort = searchParams.get('tri') || 'new';

  const [searchInput, setSearchInput] = useState(q);

  const colorFamilies = useMemo(() => {
    const families = new Set<ColorFamily>();
    products.filter((p) => p.visible).forEach((p) => {
      p.colors.forEach((c) => families.add(familyOf(c.hex)));
    });
    return Array.from(families);
  }, [products]);

  const filtered = useMemo(() => {
    let list = products.filter((p) => p.visible);

    if (q) {
      const term = normalize(q);
      list = list.filter((p) => normalize(pick(p.name, lang)).includes(term) || normalize(pick(p.description, lang)).includes(term));
    }

    if (activeCategory) list = list.filter((p) => p.categoryId === activeCategory.id);
    if (colorFamily) list = list.filter((p) => p.colors.some((c) => familyOf(c.hex) === colorFamily));
    if (maxPrice) list = list.filter((p) => p.price <= maxPrice);
    if (promoOnly) list = list.filter(isOnSale);
    if (stockOnly) list = list.filter((p) => p.colors.some((c) => Object.values(c.stock).some((n) => n > 0)));
    if (newOnly) list = list.filter(isNew);

    if (sort === 'cheap') list.sort((a, b) => a.price - b.price);
    else if (sort === 'dear') list.sort((a, b) => b.price - a.price);
    else list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return list;
  }, [products, q, activeCategory, colorFamily, maxPrice, promoOnly, stockOnly, newOnly, sort, lang]);

  const removeFilter = (key: string, value?: string) => {
    setSearchParams((p) => {
      if (value) {
        const all = p.getAll(key);
        p.delete(key);
        all.filter((v) => v !== value).forEach((v) => p.append(key, v));
      } else {
        p.delete(key);
      }
      return p;
    });
  };

  const clearAll = () => setSearchParams({});

  const activeCount = [q, activeCategory, colorFamily, maxPrice, promoOnly, stockOnly, newOnly].filter(Boolean).length;

  usePageMeta(t('shop.title'));

  const colorMap: Record<ColorFamily, string> = {
    black: '#17151a',
    white: '#ffffff',
    grey: '#8b8a8c',
    blue: '#2f4a78',
    green: '#5c6b45',
    red: '#a4261f',
    orange: '#e07a1f',
    brown: '#6b3f26',
    beige: '#cdb494',
    pink: '#d3a9a1',
    yellow: '#e2b93b',
    purple: '#6b4a78',
  };

  return (
    <div className="mx-auto max-w-7xl px-gutter py-8">
      <div className="mb-8 space-y-4">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <IconSearch className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-mute" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && setSearchParams((p) => { if (searchInput) p.set('q', searchInput); else p.delete('q'); return p; })}
              placeholder={t('shop.searchPlaceholder')}
              className="h-12 w-full rounded-md border-2 border-line bg-white px-10 text-ridge placeholder:text-mute hover:border-ridge/50 focus:border-brick focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => { setSearchInput(''); removeFilter('q'); }}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-mute hover:text-ridge"
              >
                <IconX className="size-5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => removeFilter('cat')}
              className={cn('rounded-full px-4 py-2 text-sm font-semibold transition-colors', !activeCategory ? 'bg-ridge text-white' : 'bg-chalk hover:bg-line')}
            >
              {t('shop.everything')}
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSearchParams((p) => { p.set('cat', c.slug); return p; })}
                className={cn('rounded-full px-4 py-2 text-sm font-semibold transition-colors', catSlug === c.slug ? 'bg-ridge text-white' : 'bg-chalk hover:bg-line')}
              >
                {pick(c.name, lang)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={promoOnly} onChange={(e) => setSearchParams((p) => { if (e.target.checked) p.set('promo', '1'); else p.delete('promo'); return p; })} className="size-4" />
              <span className="text-sm">{t('shop.onlyPromo')}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={stockOnly} onChange={(e) => setSearchParams((p) => { if (e.target.checked) p.set('dispo', '1'); else p.delete('dispo'); return p; })} className="size-4" />
              <span className="text-sm">{t('shop.onlyStock')}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={newOnly} onChange={(e) => setSearchParams((p) => { if (e.target.checked) p.set('nouveau', '1'); else p.delete('nouveau'); return p; })} className="size-4" />
              <span className="text-sm">{t('shop.onlyNew')}</span>
            </label>
          </div>
        </div>
      </div>

      <div className="flex gap-8">
        <aside className="hidden w-56 shrink-0 space-y-6 lg:block">
          <div>
            <h3 className="mb-3 font-semibold">{t('shop.color')}</h3>
            <div className="grid grid-cols-4 gap-2">
              {colorFamilies.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setSearchParams((p) => { if (colorFamily === f) p.delete('couleur'); else p.set('couleur', f); return p; })}
                  aria-label={t(`colors.${f}`)}
                  className={cn(
                    'size-10 rounded-full border-2 transition-all',
                    colorFamily === f ? 'scale-110 border-brick ring-2 ring-brick ring-offset-2' : 'border-line hover:scale-105',
                  )}
                  style={{ background: colorMap[f] }}
                />
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-3 font-semibold">{t('shop.price')}</h3>
            <div className="space-y-2">
              <button type="button" onClick={() => removeFilter('prix')} className={cn('block w-full rounded-md px-3 py-2 text-start text-sm transition-colors', !maxPrice ? 'bg-brick text-white' : 'hover:bg-chalk')}>
                {t('shop.anyPrice')}
              </button>
              {PRICE_STEPS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSearchParams((sp) => { sp.set('prix', String(p)); return sp; })}
                  className={cn('block w-full rounded-md px-3 py-2 text-start text-sm transition-colors', maxPrice === p ? 'bg-brick text-white' : 'hover:bg-chalk')}
                >
                  {t('shop.upTo', { price: formatDA(p, lang) })}
                </button>
              ))}
            </div>
          </div>

        </aside>

        <div className="min-w-0 flex-1">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <p className="text-sm text-soft">{t('shop.count', { count: filtered.length })}</p>
              <select
                value={sort}
                onChange={(e) => setSearchParams((p) => { if (e.target.value === 'new') p.delete('tri'); else p.set('tri', e.target.value); return p; })}
                className="rounded-md border-2 border-line px-3 py-1.5 text-sm"
              >
                <option value="new">{t('shop.sortNew')}</option>
                <option value="cheap">{t('shop.sortCheap')}</option>
                <option value="dear">{t('shop.sortDear')}</option>
              </select>
            </div>

            {activeCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-soft">{t('shop.active')}:</span>
                {q && (
                  <button onClick={() => removeFilter('q')} className="flex items-center gap-1 rounded-full bg-chalk px-3 py-1 text-sm hover:bg-line">
                    <span>"{q}"</span>
                    <IconX className="size-3" />
                  </button>
                )}
                {activeCategory && (
                  <button onClick={() => removeFilter('cat')} className="flex items-center gap-1 rounded-full bg-chalk px-3 py-1 text-sm hover:bg-line">
                    <span>{pick(activeCategory.name, lang)}</span>
                    <IconX className="size-3" />
                  </button>
                )}
                {colorFamily && (
                  <button onClick={() => removeFilter('couleur')} className="flex items-center gap-1 rounded-full bg-chalk px-3 py-1 text-sm hover:bg-line">
                    <span>{t(`colors.${colorFamily}`)}</span>
                    <IconX className="size-3" />
                  </button>
                )}
                {maxPrice && (
                  <button onClick={() => removeFilter('prix')} className="flex items-center gap-1 rounded-full bg-chalk px-3 py-1 text-sm hover:bg-line">
                    <span>{t('shop.upTo', { price: formatDA(maxPrice, lang) })}</span>
                    <IconX className="size-3" />
                  </button>
                )}
                <button onClick={clearAll} className="text-sm font-semibold text-brick hover:underline">
                  {t('shop.clearAll')}
                </button>
              </div>
            )}
          </div>

          {filtered.length > 0 ? (
            <ProductGrid products={filtered} eagerRows={2} />
          ) : (
            <div className="py-20 text-center">
              <p className="display text-[2rem]">{t('shop.emptyTitle')}</p>
              <p className="mx-auto mt-4 max-w-md text-soft">{t('shop.emptyText')}</p>
              <Button look="outline" onClick={clearAll} className="mt-6">
                {t('shop.clearAll')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
