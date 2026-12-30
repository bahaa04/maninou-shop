import { Navigate, Outlet, useLocation, Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { IconLogout, IconChartBar, IconShoppingBag, IconTag, IconAd, IconChartLine, IconClipboardList, IconKey, IconExternalLink } from '@tabler/icons-react';
import { useEffect } from 'react';
import { useAdminSession } from '../../stores/auth';
import { api } from '../../services/api';
import { cn } from '../../lib/format';
import { usePageMeta } from '../../lib/hooks';
import { AdminMark } from '../../components/brand/Logo';

export function AdminLayout() {
  const { t } = useTranslation();
  const token = useAdminSession((s) => s.token);
  const location = useLocation();

  const tabs = [
    { path: '/admin/apercu', label: t('admin.overview'), icon: IconChartBar },
    { path: '/admin/produits', label: t('admin.products'), icon: IconShoppingBag },
    { path: '/admin/categories', label: t('admin.categories'), icon: IconTag },
    { path: '/admin/pixels', label: t('admin.pixels'), icon: IconAd },
    { path: '/admin/stats', label: t('admin.stats'), icon: IconChartLine },
    { path: '/admin/commandes', label: t('admin.orders'), icon: IconClipboardList },
    { path: '/admin/mot-de-passe', label: t('admin.passwordTab'), icon: IconKey },
  ];

  usePageMeta(tabs.find((tab) => tab.path === location.pathname)?.label ?? null, { hidden: true });

  useEffect(() => {
    if (token) api.auth.check().catch(() => {});
  }, [token]);

  if (!token) {
    return <Navigate to="/admin" replace />;
  }

  const handleLogout = () => api.auth.logout();

  return (
    <div className="min-h-screen bg-chalk">
      <header className="print:hidden">
        <div className="bg-ridge text-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-gutter py-3.5">
            <Link to="/admin/apercu" className="shrink-0 text-white" aria-label="Maninou Admin">
              <AdminMark className="h-10 sm:h-11" />
            </Link>
            <div className="flex items-center gap-2">
              <a
                href="/"
                aria-label={t('admin.viewShop')}
                className="flex min-h-10 items-center gap-2 rounded-md bg-brick px-3 text-sm font-semibold transition-colors hover:bg-ember sm:px-4"
              >
                <IconExternalLink className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t('admin.viewShop')}</span>
              </a>
              <button
                type="button"
                onClick={handleLogout}
                aria-label={t('admin.logout')}
                className="flex min-h-10 items-center gap-2 rounded-md border border-white/30 px-3 text-sm font-semibold transition-colors hover:border-white hover:bg-white/10 sm:px-4"
              >
                <IconLogout className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t('admin.logout')}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="border-b border-line bg-white">
          <nav aria-label="Admin" className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-gutter">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = location.pathname === tab.path;
              return (
                <Link
                  key={tab.path}
                  to={tab.path}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2 whitespace-nowrap border-b-[3px] px-3.5 py-3.5 text-sm font-semibold transition-colors',
                    isActive ? 'border-brick text-brick' : 'border-transparent text-soft hover:border-line hover:text-ridge'
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-gutter py-8">
        <Outlet />
      </main>
    </div>
  );
}
