import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cover, discount, isNew, isOnSale, productStock, sizesInStock } from '../../lib/catalog';
import { cn, formatDA, pick } from '../../lib/format';
import { mediaUrl } from '../../lib/media';
import { useCatalog } from '../../stores/catalog';
import { useLang } from '../../i18n';
import type { Product } from '../../data/types';
import { Hanger } from '../rail/Hanger';
import { PriceTag } from '../rail/PriceTag';

function ProductCard({ product, eager, push, hideNew }: { product: Product; eager?: boolean; push: 1 | -1; hideNew?: boolean }) {
  const { t } = useTranslation();
  const lang = useLang();
  const categories = useCatalog((s) => s.categories);
  const [colorId, setColorId] = useState<string>();
  const color = product.colors.find((c) => c.id === colorId);
  const src = color?.images[0] ?? cover(product);
  const name = pick(product.name, lang);
  const sizes = sizesInStock(product, categories);
  const gone = productStock(product) === 0;
  const href = `/produit/${product.slug}${colorId ? `?couleur=${colorId}` : ''}`;

  return (
    <li className="relative flex flex-col px-[clamp(0.45rem,1.5vw,1.6rem)] pb-10">
      <span className="steel-bar absolute inset-x-0 top-[2px] h-2" />
      <Link to={href} className="hung-link relative z-10 block focus-visible:outline-offset-8" style={{ '--push': push } as React.CSSProperties}>
        <span className="hung relative block">
          <Hanger className="h-[45px] w-[120px]" />
          <span className="relative -mt-2 block aspect-[3/4] overflow-hidden bg-chalk shadow-[0_10px_22px_-10px_rgb(13_3_2/0.45)]">
            <img
              src={mediaUrl(src)}
              alt=""
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              className={cn('size-full object-cover object-[50%_22%]', gone && 'opacity-45 grayscale')}
            />
          </span>
          {isOnSale(product) && !gone && <PriceTag percent={discount(product)} className="top-[33px] left-[calc(50%+34px)]" />}
        </span>
        <span className="mt-3.5 block text-center text-[1.02rem] leading-snug font-semibold text-soft transition-colors [.hung-link:hover_&]:text-ridge">{name}</span>
      </Link>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
        <span className={cn('tabular', isOnSale(product) && 'font-semibold text-brick')}>
          <span className="sr-only">{t('product.now')} </span>
          {formatDA(product.price, lang)}
        </span>
        {isOnSale(product) && (
          <s className="tabular text-sm text-mute">
            <span className="sr-only">{t('product.from')} </span>
            {formatDA(product.oldPrice!, lang)}
          </s>
        )}
        {isNew(product) && !hideNew && <span className="text-sm text-brick">{t('product.isNew')}</span>}
      </p>
      <p className="tabular mt-0.5 text-sm text-mute" dir={gone ? undefined : 'ltr'} style={{ textAlign: 'start' }}>
        {gone ? t('product.allSoldOut') : <bdi className="block rtl:text-end">{sizes.join('  ')}</bdi>}
      </p>
      {product.colors.length > 1 && (
        <ul className="mt-2 flex gap-0.5" aria-label={t('product.color')}>
          {product.colors.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                aria-label={pick(c.name, lang)}
                aria-pressed={(colorId ?? product.colors[0].id) === c.id}
                onClick={() => setColorId(c.id)}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setColorId(c.id)}
                className="group -ms-1.5 grid size-8 place-items-center"
              >
                <span
                  className="size-[18px] rounded-full border border-ridge/25 outline-2 outline-offset-2 outline-transparent group-aria-pressed:outline-ridge"
                  style={{ background: c.hex }}
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function ProductGrid({ products, eagerRows = 0, hideNew }: { products: Product[]; eagerRows?: number; hideNew?: boolean }) {
  const n = products.length;
  const missing = (cols: number) => (cols - (n % cols)) % cols;
  return (
    <ul className="grid grid-cols-2 gap-y-6 md:grid-cols-3 xl:grid-cols-4 min-[1700px]:grid-cols-5">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} eager={i < eagerRows * 4} push={i % 2 ? -1 : 1} hideNew={hideNew} />
      ))}
      {[1, 2, 3, 4].map((i) => (
        <li
          key={i}
          aria-hidden="true"
          className={cn(
            'relative',
            i <= missing(2) ? 'block' : 'hidden',
            i <= missing(3) ? 'md:block' : 'md:hidden',
            i <= missing(4) ? 'xl:block' : 'xl:hidden',
            i <= missing(5) ? 'min-[1700px]:block' : 'min-[1700px]:hidden',
          )}
        >
          <span className="steel-bar absolute inset-x-0 top-[2px] h-2" />
        </li>
      ))}
    </ul>
  );
}
