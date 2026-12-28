import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router';
import { initPixels, pageView, pausePixels } from '../lib/pixels';
import { useAdminSession } from '../stores/auth';
import { useCatalog } from '../stores/catalog';
import { Header } from '../components/layout/Header';
import { Footer } from '../components/layout/Footer';
import { CartDrawer } from '../components/cart/CartDrawer';
import { HangerSymbol } from '../components/rail/Hanger';
import { useToast } from '../stores/toast';

export function StoreLayout() {
  const { t } = useTranslation();
  const { message, id, hide } = useToast();
  const pixels = useCatalog((s) => s.pixels);
  const pixelKey = Object.entries(pixels).join();
  const { pathname } = useLocation();
  const admin = useAdminSession((s) => !!s.token);
  useEffect(() => {
    pausePixels(admin);
    initPixels(useCatalog.getState().pixels);
    const timer = window.setTimeout(pageView, 50);
    return () => window.clearTimeout(timer);
  }, [pathname, pixelKey, admin]);
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-[3px] focus:bg-brick focus:px-5 focus:py-3 focus:text-white">
        {t('nav.skip')}
      </a>
      <HangerSymbol />
      <Header />
      <main id="main">
        <Outlet />
      </main>
      <Footer />
      <CartDrawer />
      {message && (
        <div
          key={id}
          role="status"
          aria-live="polite"
          onClick={hide}
          className="pointer-events-auto fixed bottom-6 left-1/2 z-50 -translate-x-1/2 cursor-pointer rounded-md bg-ridge px-6 py-4 text-white shadow-[0_12px_30px_-8px_rgb(13_3_2/0.6)] animate-[fadeIn_0.2s] hover:bg-umber"
        >
          {message}
        </div>
      )}
    </>
  );
}
