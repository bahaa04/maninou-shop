import { useEffect, useMemo, useRef } from 'react';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cover, discount, productStock } from '../../lib/catalog';
import { formatDA, pick } from '../../lib/format';
import { mediaUrl } from '../../lib/media';
import { useLang } from '../../i18n';
import { useCatalog } from '../../stores/catalog';
import type { Category, Product } from '../../data/types';
import { Hanger } from './Hanger';
import { PriceTag } from './PriceTag';
import { useRail } from './useRail';

const DROPS = [1, 0.82, 0.93, 0.76, 0.97, 0.86, 0.79];

export function HeroRail() {
  const ref = useRef<HTMLUListElement>(null);
  const { settle, page } = useRail(ref);
  const { t } = useTranslation();
  const lang = useLang();
  const products = useCatalog((s) => s.products);
  const categories = useCatalog((s) => s.categories);

  const items = useMemo(() => {
    const out: ({ kind: 'disc'; category: Category } | { kind: 'print'; product: Product; drop: number })[] = [];
    let n = 0;
    for (const category of categories) {
      const own = products.filter((p) => p.categoryId === category.id && p.visible && p.onRail && cover(p) && productStock(p) > 0);
      if (!own.length) continue;
      out.push({ kind: 'disc', category });
      own.forEach((product) => out.push({ kind: 'print', product, drop: DROPS[n++ % DROPS.length] }));
    }
    return out;
  }, [products, categories]);

  useEffect(() => {
    const id = window.setTimeout(settle, 350);
    return () => window.clearTimeout(id);
  }, [settle]);

  return (
    <div className="relative" style={{ '--print': 'clamp(13.5rem, 45svh, 25rem)' } as React.CSSProperties}>
      <div className="steel-bar absolute inset-x-0 top-[3px] z-10 h-[11px] shadow-[0_3px_7px_rgb(13_3_2/0.45)]" />
      <ul
        ref={ref}
        aria-label={t('home.railLabel')}
        className="no-scrollbar flex cursor-grab items-start gap-x-5 overflow-x-auto overscroll-x-contain px-gutter pb-12 select-none data-[dragging='1']:cursor-grabbing sm:gap-x-8"
      >
        {items.map((it, i) =>
          it.kind === 'disc' ? (
            <li key={it.category.id} className="z-0 shrink-0 pt-[2px]">
              <Link
                to={`/boutique?cat=${it.category.slug}`}
                draggable={false}
                data-swing
                className="hung grid size-[5.6rem] place-items-center rounded-full bg-white p-2 pt-5 text-center text-[0.86rem] leading-[1.15] font-semibold text-ridge shadow-[0_8px_18px_rgb(13_3_2/0.35)] outline-[1.5px] -outline-offset-[7px] outline-brick hover:bg-ridge hover:text-white focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {pick(it.category.name, lang)}
              </Link>
            </li>
          ) : (
            <li key={it.product.id} className="z-20 shrink-0">
              <Link
                to={`/produit/${it.product.slug}`}
                draggable={false}
                data-swing
                className="hung group relative block focus-visible:outline-white"
                style={{ height: `calc(var(--print) * ${it.drop} + 50px)` }}
              >
                <Hanger className="h-[60px] w-[160px]" />
                <span className="relative -mt-[10px] block bg-white p-[7px] shadow-[0_16px_30px_rgb(13_3_2/0.42)]" style={{ height: `calc(var(--print) * ${it.drop})` }}>
                  <img
                    src={mediaUrl(cover(it.product))}
                    alt={pick(it.product.name, lang)}
                    draggable={false}
                    fetchPriority={i < 5 ? 'high' : 'auto'}
                    loading={i < 8 ? 'eager' : 'lazy'}
                    className="aspect-[2/3] h-full w-auto object-cover"
                  />
                  <span className="absolute inset-x-[7px] bottom-[7px] translate-y-2 bg-white/95 px-3 py-2 text-sm leading-tight text-ridge opacity-0 transition duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                    <span className="block font-semibold">{pick(it.product.name, lang)}</span>
                    <span className="tabular">{formatDA(it.product.price, lang)}</span>
                  </span>
                </span>
                {discount(it.product) > 0 && <PriceTag percent={discount(it.product)} className="top-[44px] left-[calc(50%+48px)]" />}
              </Link>
            </li>
          ),
        )}
      </ul>
      <div className="pointer-events-none absolute end-gutter -bottom-1 z-20 flex items-center gap-3 text-sm text-white">
        <span className="hidden sm:inline">{t('home.railHint')}</span>
        {([-1, 1] as const).map((by) => (
          <button
            key={by}
            type="button"
            onClick={() => page(by)}
            aria-label={t(by < 0 ? 'common.previous' : 'common.next')}
            className="pointer-events-auto grid size-11 place-items-center rounded-full border-2 border-white/80 transition-colors hover:bg-white hover:text-ridge"
          >
            {by < 0 ? <IconChevronLeft className="size-5 rtl:rotate-180" /> : <IconChevronRight className="size-5 rtl:rotate-180" />}
          </button>
        ))}
      </div>
    </div>
  );
}
