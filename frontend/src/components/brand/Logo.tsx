import { HILL_FAR, HILL_NEAR, NAME_PATH, SHOP_PATH } from './paths';
import { cn } from '../../lib/format';

export function Wordmark({ className }: { className?: string }) {
  return (
    <svg viewBox="22 288 808 322" className={cn('block', className)} fill="currentColor" role="img" aria-label="Maninou Shop">
      <path fillRule="evenodd" d={NAME_PATH + SHOP_PATH} />
    </svg>
  );
}

export function AdminMark({ className }: { className?: string }) {
  return (
    <svg viewBox="22 288 808 322" className={cn('block', className)} fill="currentColor" role="img" aria-label="Maninou Admin">
      <path fillRule="evenodd" d={NAME_PATH} />
      <text x="526" y="598" textAnchor="middle" fontSize="88" fontWeight="700" letterSpacing="20" fontFamily="'Commissioner Variable', system-ui, sans-serif">
        ADMIN
      </text>
    </svg>
  );
}

export function Hills({ className, far = true }: { className?: string; far?: boolean }) {
  return (
    <svg viewBox="0 0 1600 260" preserveAspectRatio="none" className={cn('block w-full', className)} aria-hidden="true">
      {far && <path d={HILL_FAR} fill="#6d1c0a" opacity="0.6" />}
      <path d={HILL_NEAR} fill="#0d0302" />
    </svg>
  );
}
