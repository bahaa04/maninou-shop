import { useEffect, useState } from 'react';
import { IconMenu2, IconPaperBag } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { cn } from '../../lib/format';
import { useCartDrawer, useCartItems } from '../../stores/cart';
import { Wordmark } from '../brand/Logo';
import { Dialog } from '../ui/Dialog';
import { LangSwitch } from './LangSwitch';

export function Header() {
  const { t } = useTranslation();
  const { count } = useCartItems();
  const openCart = useCartDrawer((s) => s.setOpen);
  const [menu, setMenu] = useState(false);
  const { pathname, search } = useLocation();
  useEffect(() => setMenu(false), [pathname, search]);

  const links = [
    { to: '/', label: t('nav.home'), on: pathname === '/' },
    { to: '/boutique', label: t('nav.shop'), on: pathname === '/boutique' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white">
      <div className="flex h-16 items-center gap-2 px-gutter lg:h-[4.75rem] lg:gap-8">
        <button type="button" onClick={() => setMenu(true)} aria-label={t('nav.menu')} className="-ms-2.5 grid size-11 place-items-center lg:hidden">
          <IconMenu2 className="size-6" />
        </button>
        <Link to="/" aria-label={t('nav.home')} className="mx-auto shrink-0 text-brick lg:mx-0">
          <Wordmark className="h-[2.9rem] w-auto lg:h-[3.4rem]" />
        </Link>
        <nav aria-label={t('nav.menu')} className="hidden flex-1 items-center gap-7 ps-4 lg:flex">
          {links.map((l) => (
            <Link key={l.to} to={l.to} aria-current={l.on ? 'page' : undefined} className={cn('py-2 text-[1.04rem] decoration-2 underline-offset-[0.45em] hover:underline', l.on && 'font-semibold underline decoration-brick')}>
              {l.label}
            </Link>
          ))}
        </nav>
        <LangSwitch className="hidden lg:flex" />
        <button
          type="button"
          onClick={() => openCart(true)}
          aria-label={t('nav.cartCount', { count })}
          className="-me-2 flex min-h-11 items-center gap-2 px-2 text-[1.04rem] hover:text-brick"
        >
          <IconPaperBag className="size-6 lg:hidden" />
          <span className="hidden lg:inline">{t('nav.cart')}</span>
          <span className={cn('tabular grid h-7 min-w-7 place-items-center rounded-full px-1.5 text-sm font-bold', count ? 'bg-brick text-white' : 'border-2 border-ridge/30')}>{count}</span>
        </button>
      </div>

      <Dialog open={menu} onClose={() => setMenu(false)} title={t('nav.menu')} sheet>
        <nav aria-label={t('nav.menu')} className="flex flex-col">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="display border-b border-line py-4 text-[1.75rem]">
              {l.label}
            </Link>
          ))}
        </nav>
        <LangSwitch long className="mt-6 gap-4" />
      </Dialog>
    </header>
  );
}
