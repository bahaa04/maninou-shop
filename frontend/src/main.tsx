import { lazy, StrictMode, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import './i18n';
import './index.css';
import '@fontsource-variable/commissioner/flar.css';
import '@fontsource/aref-ruqaa/700.css';
import '@fontsource-variable/noto-sans-arabic/standard.css';
import { useTranslation } from 'react-i18next';
import { SHOP } from './data/shop';
import { useCatalog } from './stores/catalog';
import { rememberClickIds } from './lib/pixels';
import { redirectTarget } from './lib/site';
import { StoreLayout } from './app/StoreLayout';
import { Home } from './app/Home';
import { Shop } from './app/Shop';
import { Product } from './app/Product';
import { Checkout } from './app/Checkout';
import { OrderConfirmation } from './app/OrderConfirmation';
import { NotFound } from './app/NotFound';
import { ScrollToTop } from './components/layout/ScrollToTop';

const admin = () => import('./app/admin');
const AdminLogin = lazy(() => admin().then((m) => ({ default: m.AdminLogin })));
const AdminLayout = lazy(() => admin().then((m) => ({ default: m.AdminLayout })));
const AdminOverview = lazy(() => admin().then((m) => ({ default: m.AdminOverview })));
const AdminProducts = lazy(() => admin().then((m) => ({ default: m.AdminProducts })));
const AdminCategories = lazy(() => admin().then((m) => ({ default: m.AdminCategories })));
const AdminPixels = lazy(() => admin().then((m) => ({ default: m.AdminPixels })));
const AdminStats = lazy(() => admin().then((m) => ({ default: m.AdminStats })));
const AdminOrders = lazy(() => admin().then((m) => ({ default: m.AdminOrders })));
const AdminPassword = lazy(() => admin().then((m) => ({ default: m.AdminPassword })));

function Loading() {
  const { t } = useTranslation();
  return <div className="grid min-h-dvh place-items-center text-mute">{t('common.loading')}…</div>;
}

function App() {
  const { t } = useTranslation();
  const status = useCatalog((s) => s.status);
  const load = useCatalog((s) => s.load);
  useEffect(() => {
    rememberClickIds();
    void load();
  }, [load]);

  const isAdmin = location.pathname.startsWith('/admin');
  if (!isAdmin && status === 'maintenance') {
    return (
      <div className="grid min-h-dvh place-items-center px-gutter text-center">
        <div className="max-w-md">
          <h1 className="display text-[2.2rem] leading-tight">{t('common.maintenanceTitle')}</h1>
          <p className="mt-4 text-lg text-soft">{t('common.maintenanceText')}</p>
        </div>
      </div>
    );
  }
  if (!isAdmin && status === 'error') {
    return (
      <div className="grid min-h-dvh place-items-center px-gutter text-center">
        <div>
          <p className="text-lg">{t('common.offline')}</p>
          <button type="button" onClick={() => void load()} className="mt-4 rounded-[3px] bg-brick px-5 py-3 font-semibold text-white">
            {t('common.retry')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <ScrollToTop />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route element={<StoreLayout />}>
            <Route index element={<Home />} />
            <Route path="/boutique" element={<Shop />} />
            <Route path="/produit/:slug" element={<Product />} />
            <Route path="/commande" element={<Checkout />} />
            <Route path="/commande/:number" element={<OrderConfirmation />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="/admin">
            <Route index element={<AdminLogin />} />
            <Route element={<AdminLayout />}>
              <Route path="apercu" element={<AdminOverview />} />
              <Route path="produits" element={<AdminProducts />} />
              <Route path="categories" element={<AdminCategories />} />
              <Route path="pixels" element={<AdminPixels />} />
              <Route path="stats" element={<AdminStats />} />
              <Route path="commandes" element={<AdminOrders />} />
              <Route path="mot-de-passe" element={<AdminPassword />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

const target = redirectTarget(location, SHOP.site);
if (target) {
  location.replace(target);
} else {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
