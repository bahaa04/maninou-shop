import { useTranslation } from 'react-i18next';
import { usePageMeta } from '../lib/hooks';
import { ButtonLink } from '../components/ui/Button';

export function NotFound() {
  const { t } = useTranslation();
  usePageMeta(t('notFound.title'), { hidden: true });
  return (
    <div className="mx-auto max-w-2xl px-gutter py-24 text-center">
      <h1 className="display text-[clamp(2.2rem,5vw,3.4rem)]">{t('notFound.title')}</h1>
      <p className="mt-4 text-lg text-soft">{t('notFound.text')}</p>
      <ButtonLink to="/boutique" look="brick" className="mt-8">
        {t('cart.browse')}
      </ButtonLink>
    </div>
  );
}
