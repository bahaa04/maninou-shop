import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/format';

export function PriceTag({ percent, className }: { percent: number; className?: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn('pointer-events-none absolute z-20 origin-top rotate-[7deg] whitespace-nowrap', className)}>
      <svg width="16" height="20" viewBox="0 0 16 20" className="mx-auto block" aria-hidden="true">
        <path d="M8 0C3 7 5 12 8 20M8 0C13 7 11 12 8 20" fill="none" stroke="#efe6e2" strokeWidth="1.2" />
      </svg>
      <span className="tabular relative -mt-[7px] block bg-brick px-2.5 pt-3.5 pb-1.5 text-[0.95rem] leading-none font-bold text-white [clip-path:polygon(24%_0,76%_0,100%_28%,100%_100%,0_100%,0_28%)]">
        <span className="absolute top-[4px] left-1/2 size-[5px] -translate-x-1/2 rounded-full bg-white" />
        <span className="sr-only">{t('product.promo')} </span>
        <span dir="ltr">−{percent} %</span>
      </span>
    </span>
  );
}
