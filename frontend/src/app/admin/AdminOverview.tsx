import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { IconAlertTriangle, IconPackage, IconPhone, IconTrendingUp } from '@tabler/icons-react';
import { api } from '../../services/api';
import { useAdminCatalog } from '../../stores/adminCatalog';
import { runningOut } from '../../lib/catalog';
import { cn, formatDA, formatDate, formatPhone, pick } from '../../lib/format';
import { wilayaName } from '../../data/wilayas';
import { useLang } from '../../i18n';
import { statusClass } from './shared';
import type { OrderStatus, Overview } from '../../data/types';

const dayKey = (d: Date) => new Date(d.getTime() + 3_600_000).toISOString().slice(0, 10);

export function AdminOverview() {
  const { t } = useTranslation();
  const lang = useLang();
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string>();
  const { products, categories, load } = useAdminCatalog();

  const refresh = useCallback(() => {
    api.admin.overview().then(
      (o) => (setData(o), setFailed(false)),
      () => setFailed(true),
    );
  }, []);

  useEffect(() => {
    refresh();
    void load();
  }, [refresh, load]);

  const totals = useMemo(() => {
    const from = dayKey(new Date(Date.now() - 29 * 86_400_000));
    let orders = 0;
    let delivered = 0;
    for (const [day, d] of Object.entries(data?.stats.days ?? {})) {
      if (day < from) continue;
      orders += d.orders;
      delivered += d.deliveredAmount;
    }
    return { orders, delivered };
  }, [data]);

  const low = useMemo(() => runningOut(products, categories).filter((r) => r.left > 0), [products, categories]);

  const setStatus = async (id: string, status: OrderStatus) => {
    setBusy(id);
    try {
      await api.admin.updateOrder(id, { status });
      refresh();
    } finally {
      setBusy(undefined);
    }
  };

  if (!data) return <p className="text-mute">{failed ? t('admin.serverDown') : `${t('common.loading')}…`}</p>;

  const all = data.stats.allTime;
  const cards = [
    { label: t('admin.ordersToCall'), value: data.toCall.length, Icon: IconPhone, tint: 'bg-blue-100 text-blue-600' },
    {
      label: t('admin.totalOrders30d'),
      value: totals.orders,
      sub: all && t('admin.sinceStart', { value: all.orders }),
      Icon: IconPackage,
      tint: 'bg-green-100 text-green-600',
    },
    {
      label: t('admin.salesTotal30d'),
      value: formatDA(totals.delivered, lang),
      sub: all && t('admin.sinceStart', { value: formatDA(all.deliveredAmount, lang) }),
      Icon: IconTrendingUp,
      tint: 'bg-purple-100 text-purple-600',
    },
    { label: t('admin.lowStock'), value: low.length, Icon: IconAlertTriangle, tint: 'bg-orange-100 text-orange-600' },
  ];

  return (
    <div className="space-y-8">
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value, sub, Icon, tint }) => (
          <div key={label} className="rounded-lg border-2 border-line bg-white p-6">
            <div className="flex items-center gap-3">
              <div className={cn('grid size-12 place-items-center rounded-full', tint)}>
                <Icon className="size-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm text-mute">{label}</p>
                <p className="tabular text-2xl font-bold">{value}</p>
                {sub && <p className="tabular text-xs text-mute">{sub}</p>}
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="-mt-4 text-sm text-mute">{t('admin.salesNote')}</p>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border-2 border-line bg-white">
          <h2 className="border-b-2 border-line p-4 font-semibold">{t('admin.ordersToCall')}</h2>
          <div className="p-4">
            {data.toCall.length === 0 ? (
              <p className="py-8 text-center text-sm text-mute">{t('admin.noOrdersToCall')}</p>
            ) : (
              <ul className="max-h-[30rem] space-y-3 overflow-y-auto overscroll-contain pe-1">
                {data.toCall.map((order) => (
                  <li key={order.id} className="rounded-md border border-line p-3">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{order.customer.fullName}</p>
                        <a href={`tel:${order.customer.phone}`} className="text-sm text-brick hover:underline" dir="ltr">
                          {formatPhone(order.customer.phone)}
                        </a>
                      </div>
                      <span className={cn('rounded-full px-2 py-1 text-xs font-semibold', statusClass[order.status])}>{t(`status.${order.status}`)}</span>
                    </div>
                    <p className="text-sm text-soft">
                      {order.number} · {order.delivery.commune}, {wilayaName(order.delivery.wilaya, lang)}
                    </p>
                    <p className="tabular mt-1 text-sm font-semibold">{formatDA(order.subtotal, lang)}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy === order.id}
                        onClick={() => setStatus(order.id, 'confirmed')}
                        className="rounded-md bg-green-100 px-3 py-1 text-xs font-semibold text-green-800 hover:bg-green-200 disabled:opacity-50"
                      >
                        {t('admin.markConfirmed')}
                      </button>
                      {order.status !== 'noanswer' && (
                        <button
                          type="button"
                          disabled={busy === order.id}
                          onClick={() => setStatus(order.id, 'noanswer')}
                          className="rounded-md bg-yellow-100 px-3 py-1 text-xs font-semibold text-yellow-800 hover:bg-yellow-200 disabled:opacity-50"
                        >
                          {t('status.noanswer')}
                        </button>
                      )}
                      <Link to={`/admin/commandes?q=${order.number}`} className="rounded-md bg-chalk px-3 py-1 text-xs font-semibold hover:bg-line">
                        {t('admin.viewDetails')}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="rounded-lg border-2 border-line bg-white">
          <h2 className="border-b-2 border-line p-4 font-semibold">{t('admin.lowStockAlert')}</h2>
          <div className="p-4">
            {low.length === 0 ? (
              <p className="py-8 text-center text-sm text-mute">{t('admin.noLowStock')}</p>
            ) : (
              <ul className="max-h-[30rem] space-y-2 overflow-y-auto overscroll-contain pe-1">
                {low.map((r) => (
                  <li key={`${r.product.id}|${r.color.id}|${r.size}`} className="flex items-center justify-between gap-2 rounded-md border border-line p-2">
                    <div>
                      <p className="text-sm font-medium">{pick(r.product.name, lang)}</p>
                      <p className="text-xs text-mute">
                        {pick(r.color.name, lang)} · {t('admin.size')} {r.size}
                      </p>
                    </div>
                    <span className={cn('rounded-full px-2 py-1 text-xs font-bold', r.left <= 1 ? 'bg-red-100 text-red-800' : 'bg-orange-100 text-orange-800')}>
                      {r.left} {t('admin.left')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-lg border-2 border-line bg-white">
        <h2 className="border-b-2 border-line p-4 font-semibold">{t('admin.latestOrders')}</h2>
        {data.latest.length === 0 ? (
          <p className="p-8 text-center text-sm text-mute">{t('admin.noOrders')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="bg-chalk">
                <tr>
                  {['orderNumber', 'customer', 'date', 'total', 'status'].map((k) => (
                    <th key={k} className="p-3 text-start font-semibold">
                      {t(`admin.${k}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.latest.map((order) => (
                  <tr key={order.id} className="border-t border-line">
                    <td className="p-3">
                      <Link to={`/admin/commandes?q=${order.number}`} className="font-semibold text-brick hover:underline" dir="ltr">
                        {order.number}
                      </Link>
                    </td>
                    <td className="p-3">{order.customer.fullName}</td>
                    <td className="p-3">{formatDate(order.createdAt, lang)}</td>
                    <td className="tabular p-3">{formatDA(order.subtotal, lang)}</td>
                    <td className="p-3">
                      <span className={cn('rounded-full px-2 py-1 text-xs font-semibold', statusClass[order.status])}>{t(`status.${order.status}`)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
