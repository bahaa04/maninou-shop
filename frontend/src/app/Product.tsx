import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';
import { IconBolt, IconShoppingCart, IconTruck } from '@tabler/icons-react';
import { deliveryRange, useLang } from '../i18n';
import { usePageMeta } from '../lib/hooks';
import { useCatalog } from '../stores/catalog';
import { useCart, useCartDrawer } from '../stores/cart';
import { cover, discount, isOnSale, productStock, sizesOf } from '../lib/catalog';
import { cn, formatDA, pick } from '../lib/format';
import { embedOf, mediaUrl } from '../lib/media';
import { track } from '../lib/pixels';
import { Button, ButtonLink } from '../components/ui/Button';
import { Hanger } from '../components/rail/Hanger';
import { PriceTag } from '../components/rail/PriceTag';
import { OrderSlip } from '../components/order/OrderSlip';
import { ProductGrid } from '../components/product/ProductGrid';
import type { Product as ProductType, ProductVideo } from '../data/types';

export function Product() {
  const { t } = useTranslation();
  const { slug } = useParams<{ slug: string }>();
  const product = useCatalog((s) => s.products.find((p) => p.slug === slug && p.visible));
  const status = useCatalog((s) => s.status);
  usePageMeta(product || status === 'loading' || status === 'idle' ? null : t('product.missingTitle'), { hidden: true });

  if (product) return <ProductView key={product.id} product={product} />;
  if (status === 'loading' || status === 'idle') {
    return <div className="grid min-h-[50vh] place-items-center text-mute">{t('common.loading')}…</div>;
  }
  return (
    <div className="mx-auto max-w-2xl px-gutter py-24 text-center">
      <h1 className="display text-[2.4rem]">{t('product.missingTitle')}</h1>
      <p className="mt-4 text-lg text-soft">{t('product.missingText')}</p>
      <ButtonLink to="/boutique" look="brick" className="mt-8">
        {t('cart.browse')}
      </ButtonLink>
    </div>
  );
}

function Video({ video, title }: { video: ProductVideo; title: string }) {
  if (video.kind === 'file') {
    return (
      <video src={mediaUrl(video.src)} controls playsInline preload="metadata" className="max-h-[80vh] w-full rounded-lg bg-ridge">
        <track kind="captions" />
      </video>
    );
  }
  const embed = embedOf(video.url);
  if (!embed) return null;
  return (
    <div className={cn('mx-auto overflow-hidden rounded-lg bg-chalk', embed.vertical ? 'aspect-[9/16] max-w-sm' : 'aspect-video w-full')}>
      <iframe
        src={embed.src}
        title={title}
        className="size-full"
        loading="lazy"
        allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
}

function ProductView({ product }: { product: ProductType }) {
  const { t } = useTranslation();
  const lang = useLang();
  const [searchParams, setSearchParams] = useSearchParams();
  const products = useCatalog((s) => s.products);
  const categories = useCatalog((s) => s.categories);
  const add = useCart((s) => s.add);
  const openCart = useCartDrawer((s) => s.setOpen);

  const fromUrl = product.colors.find((c) => c.id === searchParams.get('couleur'));
  const [colorId, setColorId] = useState(fromUrl?.id ?? product.colors[0].id);
  const [size, setSize] = useState<string>();
  const [qty, setQty] = useState(1);
  const [imageIndex, setImageIndex] = useState(0);
  const [sizeWarning, setSizeWarning] = useState(false);
  const slipRef = useRef<HTMLDivElement>(null);

  const color = product.colors.find((c) => c.id === colorId) ?? product.colors[0];
  const sizes = sizesOf(product, categories);
  const left = size ? (color.stock[size] ?? 0) : 0;
  const gone = productStock(product) === 0;
  const images = color.images.length ? color.images : [cover(product)].filter(Boolean);
  const name = pick(product.name, lang);
  const description = pick(product.description, lang);
  const material = pick(product.material, lang);
  const category = categories.find((c) => c.id === product.categoryId);

  usePageMeta(name, { description });

  useEffect(() => {
    track('ViewContent', [{ id: product.id, price: product.price, qty: 1 }]);
  }, [product.id, product.price]);

  const related = useMemo(
    () => products.filter((p) => p.id !== product.id && p.categoryId === product.categoryId && p.visible && productStock(p) > 0 && cover(p)).slice(0, 4),
    [products, product.id, product.categoryId],
  );

  const pickColor = (id: string) => {
    setColorId(id);
    setSearchParams({ couleur: id }, { replace: true, preventScrollReset: true });
    setSize(undefined);
    setQty(1);
    setImageIndex(0);
  };

  const addToCart = () => {
    if (!size || left < qty) return;
    add({ productId: product.id, colorId: color.id, size, qty });
    track('AddToCart', [{ id: product.id, price: product.price, qty }]);
    openCart(true);
  };

  const orderNow = () => {
    if (!size) {
      setSizeWarning(true);
      window.setTimeout(() => setSizeWarning(false), 3000);
      return;
    }
    slipRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => slipRef.current?.querySelector<HTMLInputElement>('input:not([tabindex="-1"])')?.focus({ preventScroll: true }), 400);
  };

  return (
    <div className="mx-auto max-w-7xl px-gutter py-8">
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col items-center">
          <span className="steel-bar h-2 w-full max-w-md" />
          <div className="relative -mt-2 w-full max-w-md">
            <Hanger className="mx-auto h-[45px] w-[120px]" />
            <div className="relative -mt-2 aspect-[3/4] overflow-hidden bg-chalk shadow-[0_10px_22px_-10px_rgb(13_3_2/0.45)]">
              {images[imageIndex] && (
                <img src={mediaUrl(images[imageIndex])} alt={name} className={cn('size-full object-cover object-[50%_22%]', gone && 'opacity-45 grayscale')} />
              )}
            </div>
            {isOnSale(product) && !gone && <PriceTag percent={discount(product)} className="absolute top-[33px] left-[calc(50%+34px)]" />}
          </div>

          {images.length > 1 && (
            <div className="mt-6 flex flex-wrap justify-center gap-2" role="group" aria-label={t('product.photos')}>
              {images.map((img, i) => (
                <button
                  key={img}
                  type="button"
                  aria-label={t('product.photo', { n: i + 1 })}
                  aria-pressed={imageIndex === i}
                  onClick={() => setImageIndex(i)}
                  className={cn(
                    'size-20 overflow-hidden rounded-md border-2 transition-all',
                    imageIndex === i ? 'border-brick ring-2 ring-brick ring-offset-2' : 'border-line hover:border-ridge',
                  )}
                >
                  <img src={mediaUrl(img)} alt="" loading="lazy" className="size-full object-cover object-[50%_22%]" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div>
            {category && <p className="text-sm uppercase tracking-wide text-mute">{pick(category.name, lang)}</p>}
            <h1 className="display mt-1 text-[2rem] leading-tight">{name}</h1>
            <div className="mt-2 flex items-baseline gap-3">
              <span className={cn('tabular text-2xl font-semibold', isOnSale(product) && 'text-brick')}>{formatDA(product.price, lang)}</span>
              {isOnSale(product) && <s className="tabular text-lg text-mute">{formatDA(product.oldPrice!, lang)}</s>}
            </div>
          </div>

          {description && <p className="whitespace-pre-line text-soft">{description}</p>}

          <div>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-mute">{t('product.color')}</h2>
            <div className="flex flex-wrap gap-2">
              {product.colors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-label={pick(c.name, lang)}
                  aria-pressed={color.id === c.id}
                  onClick={() => pickColor(c.id)}
                  className="group grid size-12 place-items-center"
                >
                  <span
                    className="size-10 rounded-full border-2 border-ridge/25 outline-2 outline-offset-2 outline-transparent group-aria-pressed:border-brick group-aria-pressed:outline-brick"
                    style={{ background: c.hex }}
                  />
                </button>
              ))}
            </div>
            <p className="mt-1 text-sm font-medium">{pick(color.name, lang)}</p>
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-mute">{t('product.size')}</h2>
            <div className="flex flex-wrap gap-2">
              {sizes.map((s) => {
                const available = (color.stock[s] ?? 0) > 0;
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={!available}
                    aria-pressed={size === s}
                    aria-label={available ? s : `${s}, ${t('product.soldOut')}`}
                    onClick={() => {
                      setSize(s);
                      setQty(1);
                    }}
                    className={cn(
                      'grid h-12 min-w-12 place-items-center rounded-md border-2 px-3 text-sm font-semibold transition-colors',
                      size === s && 'border-brick bg-brick text-white',
                      !available && 'cursor-not-allowed line-through opacity-30',
                      available && size !== s && 'border-line hover:border-ridge',
                    )}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
            {size && left > 0 && <p className="mt-1 text-sm text-soft">{left <= 5 ? t('product.fewLeft', { count: left }) : t('product.inStock')}</p>}
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-mute">{t('product.quantity')}</h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label={t('common.less')}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="grid size-10 place-items-center rounded-md border-2 border-line hover:border-ridge"
              >
                −
              </button>
              <span className="tabular w-8 text-center text-lg font-semibold" aria-live="polite">
                {qty}
              </span>
              <button
                type="button"
                aria-label={t('common.more')}
                onClick={() => setQty((q) => (left > q ? q + 1 : q))}
                disabled={!size || qty >= left}
                className="grid size-10 place-items-center rounded-md border-2 border-line hover:border-ridge disabled:cursor-not-allowed disabled:opacity-30"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Button look="brick" onClick={orderNow} disabled={gone} className="w-full">
                <IconBolt className="size-5" aria-hidden="true" />
                {t('product.orderNow')}
              </Button>
              {sizeWarning && (
                <div role="status" className="absolute left-1/2 top-full z-10 mt-2 w-max max-w-[90vw] -translate-x-1/2 animate-[fadeIn_0.2s] rounded-md bg-ridge px-4 py-3 text-center text-sm text-white shadow-lg">
                  {t('product.pickSize')}
                </div>
              )}
            </div>
            <Button look="outline" onClick={addToCart} disabled={!size || left < qty || gone} className="flex-1">
              <IconShoppingCart className="size-5" aria-hidden="true" />
              {t('product.addToCart')}
            </Button>
          </div>

          <div className="flex items-start gap-3 rounded-lg bg-chalk p-4">
            <IconTruck className="size-5 shrink-0 text-brick" aria-hidden="true" />
            <p className="text-sm text-soft">{t('delivery.range', deliveryRange(lang))}</p>
          </div>

          {(material || product.care.length > 0) && (
            <dl className="space-y-3 border-t-2 border-line pt-5 text-sm">
              {material && (
                <div>
                  <dt className="font-semibold">{t('product.fabric')}</dt>
                  <dd className="text-soft">{material}</dd>
                </div>
              )}
              {product.care.length > 0 && (
                <div>
                  <dt className="font-semibold">{t('product.care')}</dt>
                  <dd className="text-soft">{product.care.map((c) => t(`care.${c}`)).join(' · ')}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </div>

      {product.video && (
        <section className="mt-16">
          <h2 className="display mb-6 text-2xl">{t('product.video')}</h2>
          <Video video={product.video} title={name} />
        </section>
      )}

      <div id="order-slip" ref={slipRef} className="mt-16 scroll-mt-24">
        {size && left > 0 ? (
          <OrderSlip items={[{ product, color, size, qty: Math.min(qty, left) }]} />
        ) : (
          <div className="rounded-lg border-2 border-line bg-chalk/50 p-8 text-center">
            <p className="text-soft">{gone ? t('product.allSoldOut') : t('product.selectSizeFirst')}</p>
          </div>
        )}
      </div>

      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="display mb-10 text-2xl">{t('product.related')}</h2>
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  );
}
