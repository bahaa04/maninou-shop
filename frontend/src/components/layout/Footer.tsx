import { IconBrandFacebook, IconBrandInstagram, IconBrandWhatsapp, IconMapPin, IconPhone } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { SHOP } from '../../data/shop';
import { deliveryRange, useLang } from '../../i18n';
import { formatPhone, pick } from '../../lib/format';
import { useCatalog } from '../../stores/catalog';
import { Hills } from '../brand/Logo';
import { buttonClass } from '../ui/Button';
import { LangSwitch } from './LangSwitch';

export function Footer() {
  const { t } = useTranslation();
  const lang = useLang();
  const categories = useCatalog((s) => s.categories);
  const hours = pick(SHOP.hours, lang);
  return (
    <footer id="trouver" className="mt-24 scroll-mt-24">
      <Hills far={false} className="h-[clamp(4.5rem,13vw,13rem)]" />
      <div className="bg-ridge px-gutter pb-8 text-white">
        <div className="grid items-center gap-x-16 gap-y-10 pt-4 pb-14 md:grid-cols-[auto_1fr] lg:grid-cols-[auto_1.2fr_auto]">
          <img src="/brand/logo.svg" alt="Maninou Shop" width="288" height="288" loading="lazy" className="size-52 rounded-full shadow-[0_0_70px_10px_rgb(227_55_15/0.34)] lg:size-72" />
          <div className="max-w-xl">
            <h2 className="display text-[clamp(2rem,4.4vw,3.4rem)]">{t('home.findTitle')}</h2>
            <p className="mt-4 text-lg text-white/85">{t('home.findText')}</p>
            {hours && <p className="mt-2 text-white/85">{hours}</p>}
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={SHOP.mapUrl} target="_blank" rel="noreferrer" className={buttonClass('white')}>
                <IconMapPin className="size-5" aria-hidden="true" />
                {t('home.findMap')}
              </a>
              <a href={SHOP.instagram} target="_blank" rel="noreferrer" className={buttonClass('ghost')}>
                <IconBrandInstagram className="size-5" aria-hidden="true" />
                {t('home.findInsta')}
              </a>
              <a href={SHOP.facebook} target="_blank" rel="noreferrer" className={buttonClass('ghost')}>
                <IconBrandFacebook className="size-5" aria-hidden="true" />
                {t('home.findFacebook')}
              </a>
              <a href={`https://wa.me/${SHOP.whatsapp}`} target="_blank" rel="noreferrer" className={buttonClass('ghost')}>
                <IconBrandWhatsapp className="size-5" aria-hidden="true" />
                {t('home.findWhatsapp')}
              </a>
              {SHOP.phone && (
                <a href={`tel:${SHOP.phone}`} className={buttonClass('ghost')}>
                  <IconPhone className="size-5" aria-hidden="true" />
                  <span dir="ltr">{formatPhone(SHOP.phone)}</span>
                </a>
              )}
            </div>
          </div>
          <nav aria-label={t('nav.shop')} className="md:col-span-2 lg:col-span-1">
            <ul className="flex flex-wrap gap-x-7 lg:block">
              <li>
                <Link to="/boutique" className="link inline-block py-2">
                  {t('nav.shop')}
                </Link>
              </li>
              {categories.map((c) => (
                <li key={c.id}>
                  <Link to={`/boutique?cat=${c.slug}`} className="link inline-block py-2">
                    {pick(c.name, lang)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-white/20 pt-5 text-[0.95rem] text-white/75">
          <p>{t('footer.where')}</p>
          <p>{t('footer.delivery', deliveryRange(lang))}</p>
          <LangSwitch className="text-white" />
        </div>
      </div>
    </footer>
  );
}
