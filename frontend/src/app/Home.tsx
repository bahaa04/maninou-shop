import { useTranslation } from 'react-i18next';
import { SHOP } from '../data/shop';
import { usePageMeta } from '../lib/hooks';
import { useCatalog } from '../stores/catalog';
import { HeroRail } from '../components/rail/HeroRail';
import { ProductGrid } from '../components/product/ProductGrid';
import { ButtonLink, buttonClass } from '../components/ui/Button';
import { isNew, isOnSale } from '../lib/catalog';

export function Home() {
  const { t } = useTranslation();
  const products = useCatalog((s) => s.products);
  usePageMeta('');

  const fresh = products.filter((p) => p.visible && isNew(p)).slice(0, 6);
  const promos = products.filter((p) => p.visible && isOnSale(p)).slice(0, 6);

  const status = useCatalog((s) => s.status);

  return (
    <>
      <section aria-label={t('home.railLabel')} className="dusk relative pb-[clamp(4rem,10vw,8rem)] pt-11">
        <div className="mx-auto max-w-7xl px-gutter pb-24">
          <h1 className="display text-white text-[clamp(2.6rem,6vw,5.4rem)]">{t('home.title')}</h1>
          <p className="mt-4 max-w-3xl text-[1.1rem] leading-relaxed text-white/90">{t('home.lead')}</p>
          <ButtonLink to="/boutique" look="white" size="lg" className="mt-8">
            {t('home.cta')}
          </ButtonLink>
        </div>
        <HeroRail />
      </section>

      {status === 'ready' && products.length === 0 && (
        <section className="mx-auto max-w-3xl px-gutter py-20 text-center">
          <h2 className="display text-[clamp(2rem,4.5vw,3.2rem)]">{t('home.emptyTitle')}</h2>
          <p className="mt-4 text-lg text-soft">{t('home.emptyText')}</p>
          <a href={SHOP.instagram} target="_blank" rel="noreferrer" className={buttonClass('outline', 'md', 'mt-8')}>
            {t('home.findInsta')}
          </a>
        </section>
      )}

      {fresh.length > 0 && (
        <section className="mx-auto max-w-7xl px-gutter py-20">
          <h2 className="display text-center text-[clamp(2.2rem,5vw,3.8rem)]">{t('home.freshTitle')}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-soft">{t('home.freshText')}</p>
          <div className="mt-14">
            <ProductGrid products={fresh} eagerRows={1} hideNew />
          </div>
          <div className="mt-10 text-center">
            <ButtonLink to="/boutique?nouveau=1" look="outline">
              {t('home.freshAll')}
            </ButtonLink>
          </div>
        </section>
      )}


      {promos.length > 0 && (
        <section className="mx-auto max-w-7xl px-gutter py-20">
          <h2 className="display text-center text-[clamp(2.2rem,5vw,3.8rem)]">{t('home.promoTitle')}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-soft">{t('home.promoText')}</p>
          <div className="mt-14">
            <ProductGrid products={promos} eagerRows={1} />
          </div>
          <div className="mt-10 text-center">
            <ButtonLink to="/boutique?promo=1" look="outline">
              {t('home.promoAll')}
            </ButtonLink>
          </div>
        </section>
      )}
    </>
  );
}
