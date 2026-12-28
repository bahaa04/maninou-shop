import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { IconChevronDown, IconChevronRight, IconFileText, IconMapPin, IconPhone, IconPrinter, IconRefresh, IconSearch, IconTrash, IconTruck, IconX } from '@tabler/icons-react';
import { api, ApiError } from '../../services/api';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { cn, formatDA, formatDate, formatPhone, pick } from '../../lib/format';
import { mediaUrl } from '../../lib/media';
import { useLang } from '../../i18n';
import { wilayaName } from '../../data/wilayas';
import { ORDER_STATUSES, statusClass } from './shared';
import { CLOSED_STATUSES, orderTotal, type Order, type OrderStatus } from '../../data/types';
import type { TFunction } from 'i18next';

function yalidineMessage(t: TFunction, e: unknown) {
  if (!(e instanceof ApiError)) return t('admin.serverDown');
  const data = (e.data ?? {}) as { waitSeconds?: number; message?: string };
  const known: Record<string, string> = {
    'not-confirmed': t('admin.parcelNeedsConfirmed'),
    'parcel-exists': t('admin.parcelExists'),
    'parcel-pending': t('admin.parcelPending'),
    'unknown-place': t('admin.parcelPlace'),
    'yalidine-off': t('admin.parcelOff'),
    'yalidine-busy': t('admin.parcelBusy', { seconds: data.waitSeconds ?? 60 }),
    'yalidine-error': t('admin.parcelError', { message: data.message ?? '' }),
    'yalidine-unsure': t('admin.parcelUnsure'),
  };
  return known[e.code] ?? t('admin.serverDown');
}

export function AdminOrders() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as OrderStatus | null) ?? undefined;
  const q = params.get('q') ?? '';
  const [search, setSearch] = useState(q);
  const [orders, setOrders] = useState<Order[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [printing, setPrinting] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState('');

  const syncParcels = async () => {
    setSyncing(true);
    setSyncNote('');
    try {
      const res = await api.admin.syncParcels();
      setSyncNote(t('admin.parcelsSynced', res));
      if (res.updated) await fetchPage(null);
    } catch (e) {
      setSyncNote(yalidineMessage(t, e));
    } finally {
      setSyncing(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.admin.deleteOrder(toDelete.id);
      setOrders((list) => list.filter((o) => o.id !== toDelete.id));
    } catch (e) {
      setDeleteError(e instanceof ApiError && e.code === 'order-open' ? t('admin.deleteOrderOpen') : t('admin.serverDown'));
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  const fetchPage = useCallback(
    async (cursor: string | null) => {
      setState('loading');
      try {
        const page = await api.admin.orders({ status, q, cursor });
        setOrders((prev) => (cursor ? [...prev, ...page.orders] : page.orders));
        setNext(page.next);
        setState('ready');
        if (q && page.orders.length === 1) setExpanded(page.orders[0].id);
      } catch {
        setState('error');
      }
    },
    [status, q],
  );

  useEffect(() => {
    void fetchPage(null);
  }, [fetchPage]);

  useEffect(() => {
    if (!printing) return;
    const after = () => setPrinting(null);
    window.addEventListener('afterprint', after, { once: true });
    window.print();
    return () => window.removeEventListener('afterprint', after);
  }, [printing]);

  const setFilter = (patch: { status?: OrderStatus | null; q?: string }) => {
    setParams((p) => {
      if ('status' in patch) {
        if (patch.status) p.set('status', patch.status);
        else p.delete('status');
      }
      if ('q' in patch) {
        if (patch.q) p.set('q', patch.q);
        else p.delete('q');
      }
      return p;
    });
  };

  const replace = (o: Order) => setOrders((list) => list.map((x) => (x.id === o.id ? o : x)));

  return (
    <div className="space-y-4">
      <div className="rounded-lg border-2 border-line bg-white p-4 print:hidden">
        <form
          className="mb-4 flex gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setFilter({ q: search.trim(), status: null });
          }}
        >
          <div className="relative flex-1">
            <IconSearch className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.searchOrders')}
              aria-label={t('admin.searchOrders')}
              className="h-10 w-full rounded-md border-2 border-line bg-white px-10 focus:border-brick focus:outline-none"
            />
            {q && (
              <button
                type="button"
                aria-label={t('common.clear')}
                onClick={() => {
                  setSearch('');
                  setFilter({ q: '' });
                }}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-mute hover:text-ridge"
              >
                <IconX className="size-5" />
              </button>
            )}
          </div>
          <button type="submit" className="rounded-md bg-ridge px-4 font-semibold text-white hover:bg-umber">
            {t('common.search')}
          </button>
        </form>
        <p className="mb-3 text-sm text-mute">{t('admin.searchHelp')}</p>
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            onClick={syncParcels}
            disabled={syncing}
            className="flex items-center gap-2 rounded-md border-2 border-line bg-white px-3 py-1.5 text-sm font-semibold hover:bg-chalk disabled:opacity-50"
          >
            <IconRefresh className={cn('size-4', syncing && 'animate-spin')} aria-hidden="true" />
            {syncing ? t('admin.parcelsSyncing') : t('admin.parcelsSync')}
          </button>
          <span role="status" className="text-sm text-soft">
            {syncNote || t('admin.parcelsHint')}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {[undefined, ...ORDER_STATUSES].map((s) => (
            <button
              key={s ?? 'all'}
              type="button"
              aria-pressed={status === s && !q}
              onClick={() => setFilter({ status: s ?? null, q: '' })}
              className={cn('rounded-full px-3 py-1.5 text-sm font-semibold transition-colors', status === s && !q ? 'bg-ridge text-white' : 'bg-chalk hover:bg-line')}
            >
              {s ? t(`status.${s}`) : t('admin.allOrders')}
            </button>
          ))}
        </div>
      </div>

      {deleteError && <p className="rounded-lg border-2 border-brick/40 bg-white p-4 text-brick print:hidden">{deleteError}</p>}
      {state === 'error' && <p className="rounded-lg border-2 border-brick/40 bg-white p-4 text-brick">{t('admin.serverDown')}</p>}

      <ul className="space-y-2">
        {state !== 'loading' && orders.length === 0 && state !== 'error' && (
          <li className="rounded-lg border-2 border-line bg-white p-8 text-center text-mute">{t('admin.noOrders')}</li>
        )}
        {orders.map((order) => (
          <OrderRow
            key={order.id}
            order={order}
            open={expanded === order.id}
            hiddenInPrint={!!printing && printing !== order.id}
            onToggle={() => setExpanded(expanded === order.id ? null : order.id)}
            onChange={replace}
            onPrint={() => {
              setExpanded(order.id);
              setPrinting(order.id);
            }}
            onDelete={() => setToDelete(order)}
          />
        ))}
      </ul>

      <div className="text-center print:hidden">
        {state === 'loading' && <p className="text-mute">{t('common.loading')}…</p>}
        {state === 'ready' && next && (
          <button type="button" onClick={() => fetchPage(next)} className="rounded-md border-2 border-line bg-white px-5 py-2 font-semibold hover:bg-chalk">
            {t('shop.showMore')}
          </button>
        )}
      </div>

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => !deleting && setToDelete(null)}
        onConfirm={confirmDelete}
        busy={deleting}
        title={t('admin.deleteOrder')}
        body={toDelete ? t('admin.confirmDeleteOrder', { number: toDelete.number }) : ''}
        action={t('admin.delete')}
      />
    </div>
  );
}

function OrderRow({
  order,
  open,
  hiddenInPrint,
  onToggle,
  onChange,
  onPrint,
  onDelete,
}: {
  order: Order;
  open: boolean;
  hiddenInPrint: boolean;
  onToggle: () => void;
  onChange: (o: Order) => void;
  onPrint: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const [note, setNote] = useState(order.adminNote ?? '');
  const [tracking, setTracking] = useState(order.tracking ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);
  const [parcelError, setParcelError] = useState('');
  const dirty = note !== (order.adminNote ?? '') || tracking !== (order.tracking ?? '');

  const save = async (patch: { status?: OrderStatus; adminNote?: string; tracking?: string }) => {
    setBusy(true);
    setError(false);
    try {
      onChange(await api.admin.updateOrder(order.id, patch));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const sendParcel = async () => {
    setSending(true);
    setParcelError('');
    try {
      const saved = await api.admin.createParcel(order.id);
      setTracking(saved.tracking ?? '');
      onChange(saved);
    } catch (e) {
      setParcelError(yalidineMessage(t, e));
    } finally {
      setSending(false);
    }
  };

  return (
    <li className={cn('rounded-lg border-2 border-line bg-white', hiddenInPrint && 'print:hidden')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-4 p-4 text-start transition-colors hover:bg-chalk print:hidden">
        {open ? <IconChevronDown className="size-5 shrink-0 text-mute" /> : <IconChevronRight className="size-5 shrink-0 text-mute rtl:rotate-180" />}
        <span className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-2">
          <span className="min-w-[120px]">
            <span className="block text-sm font-semibold text-brick" dir="ltr">
              {order.number}
            </span>
            <span className="block text-xs text-mute">{formatDate(order.createdAt, lang)}</span>
          </span>
          <span className="min-w-[180px] flex-1">
            <span className="block font-medium">{order.customer.fullName}</span>
            <span className="block text-sm text-soft" dir="ltr">
              {formatPhone(order.customer.phone)}
            </span>
          </span>
          <span className="tabular min-w-[100px] font-semibold">{formatDA(orderTotal(order), lang)}</span>
          <span className={cn('rounded-full px-3 py-1 text-xs font-semibold', statusClass[order.status])}>{t(`status.${order.status}`)}</span>
        </span>
      </button>

      {open && (
        <div className="grid gap-6 border-t-2 border-line bg-chalk/30 p-6 lg:grid-cols-2 print:border-0 print:bg-white">
          <div className="space-y-4">
            <h2 className="hidden text-xl font-bold print:block" dir="ltr">
              Maninou Shop · {order.number}
            </h2>
            <section>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-mute">{t('admin.customerInfo')}</h3>
              <div className="space-y-2 text-sm">
                <p className="font-medium">{order.customer.fullName}</p>
                {[order.customer.phone, order.customer.phone2].filter(Boolean).map((p) => (
                  <a key={p} href={`tel:${p}`} className="flex items-center gap-2 text-soft hover:text-brick">
                    <IconPhone className="size-4" aria-hidden="true" />
                    <span dir="ltr">{formatPhone(p!)}</span>
                  </a>
                ))}
              </div>
            </section>
            <section>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-mute">{t('admin.deliveryInfo')}</h3>
              <div className="flex items-start gap-2 text-sm text-soft">
                <IconMapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div>
                  <p>
                    {order.delivery.commune}, {wilayaName(order.delivery.wilaya, lang)} ({order.delivery.wilaya})
                  </p>
                  <p className="mt-1">{order.delivery.mode === 'home' ? t('order.toHome') : t('order.toDesk')}</p>
                  {order.delivery.office && <p className="mt-1">{order.delivery.office}</p>}
                  {order.delivery.address && <p className="mt-1">{order.delivery.address}</p>}
                </div>
              </div>
            </section>
            {order.note && (
              <section>
                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-mute">{t('admin.customerNote')}</h3>
                <p className="whitespace-pre-line text-sm text-soft">{order.note}</p>
              </section>
            )}
            <section className="space-y-3 print:hidden">
              <label className="block text-sm font-semibold" htmlFor={`note-${order.id}`}>
                {t('admin.internalNote')}
              </label>
              <textarea
                id={`note-${order.id}`}
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-md border-2 border-line bg-white px-3 py-2 text-sm focus:border-brick focus:outline-none"
              />
              <label className="block text-sm font-semibold" htmlFor={`tracking-${order.id}`}>
                {t('admin.trackingNumber')}
              </label>
              <input
                id={`tracking-${order.id}`}
                dir="ltr"
                maxLength={80}
                value={tracking}
                onChange={(e) => setTracking(e.target.value)}
                className="w-full rounded-md border-2 border-line bg-white px-3 py-2 text-sm focus:border-brick focus:outline-none"
              />
              <button
                type="button"
                disabled={!dirty || busy}
                onClick={() => save({ adminNote: note.trim(), tracking: tracking.trim() })}
                className="rounded-md bg-ridge px-4 py-2 text-sm font-semibold text-white hover:bg-umber disabled:opacity-40"
              >
                {t('admin.save')}
              </button>
            </section>
            {order.tracking && <p className="hidden text-sm print:block">{t('admin.trackingNumber')}: {order.tracking}</p>}
            <section className="rounded-md border-2 border-line bg-white p-3 print:hidden">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-mute">
                <IconTruck className="size-4" aria-hidden="true" />
                {t('admin.parcel')}
              </h3>
              {order.tracking ? (
                <div className="space-y-2 text-sm">
                  <p>
                    {t('admin.trackingNumber')}:{' '}
                    <span dir="ltr" className="font-semibold">
                      {order.tracking}
                    </span>
                  </p>
                  <p className="text-soft">
                    {t('admin.parcelStatus')}: {order.parcel?.status ?? t('admin.parcelWaiting')}
                    {order.parcel?.statusAt && <span className="text-mute"> · {order.parcel.statusAt}</span>}
                  </p>
                  {order.parcel?.label && (
                    <a
                      href={order.parcel.label}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-md border-2 border-line px-3 py-1.5 font-semibold hover:bg-chalk"
                    >
                      <IconFileText className="size-4" aria-hidden="true" />
                      {t('admin.parcelLabel')}
                    </a>
                  )}
                </div>
              ) : order.status === 'confirmed' ? (
                <button
                  type="button"
                  onClick={sendParcel}
                  disabled={sending}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-brick px-4 py-2 text-sm font-semibold text-white hover:bg-brick-deep disabled:opacity-60"
                >
                  <IconTruck className="size-4" aria-hidden="true" />
                  {sending ? t('admin.parcelCreating') : t('admin.parcelCreate')}
                </button>
              ) : (
                <p className="text-sm text-mute">{t('admin.parcelNeedsConfirmed')}</p>
              )}
              {parcelError && (
                <p role="alert" className="mt-2 text-sm font-semibold text-brick">
                  {parcelError}
                </p>
              )}
            </section>
          </div>

          <div className="space-y-4">
            <section>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-mute">{t('admin.items')}</h3>
              <ul className="space-y-2">
                {order.items.map((item) => (
                  <li key={`${item.productId}|${item.colorId}|${item.size}`} className="flex gap-3 rounded-md border border-line bg-white p-2">
                    <img src={mediaUrl(item.image)} alt="" className="size-16 rounded-md object-cover" />
                    <div className="flex-1 text-sm">
                      <p className="font-medium">{pick(item.name, lang)}</p>
                      <p className="text-mute">
                        {pick(item.color, lang)} · {item.size}
                      </p>
                      <p className="tabular">
                        {formatDA(item.unitPrice, lang)} × {item.qty}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <div className="space-y-1 rounded-md border-2 border-line bg-white p-3 text-sm">
              <div className="flex justify-between">
                <span>{t('admin.itemsTotal')}</span>
                <span className="tabular">{formatDA(order.subtotal, lang)}</span>
              </div>
              <div className="flex justify-between">
                <span>{t('admin.deliveryFee')}</span>
                <span className="tabular">{formatDA(order.delivery.fee, lang)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-1 text-base font-semibold">
                <span>{t('admin.toCollect')}</span>
                <span className="tabular">{formatDA(orderTotal(order), lang)}</span>
              </div>
            </div>
            <section className="print:hidden">
              <label className="mb-2 block text-sm font-semibold uppercase tracking-wide text-mute" htmlFor={`status-${order.id}`}>
                {t('admin.changeStatus')}
              </label>
              <select
                id={`status-${order.id}`}
                value={order.status}
                disabled={busy}
                onChange={(e) => save({ status: e.target.value as OrderStatus })}
                className="w-full rounded-md border-2 border-line bg-white px-3 py-2 text-sm focus:border-brick focus:outline-none"
              >
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`status.${s}`)}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-mute">{t('admin.stockHint')}</p>
            </section>
            {error && (
              <p role="alert" className="text-sm font-semibold text-brick">
                {t('admin.serverDown')}
              </p>
            )}
            {order.history.length > 1 && (
              <section>
                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-mute">{t('admin.history')}</h3>
                <ul className="space-y-1 text-sm">
                  {order.history.map((h) => (
                    <li key={h.at + h.status} className="flex justify-between">
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', statusClass[h.status])}>{t(`status.${h.status}`)}</span>
                      <span className="text-mute">{formatDate(h.at, lang)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <button
              type="button"
              onClick={onPrint}
              className="flex w-full items-center justify-center gap-2 rounded-md border-2 border-line bg-white px-4 py-2 text-sm font-semibold hover:bg-chalk print:hidden"
            >
              <IconPrinter className="size-4" aria-hidden="true" />
              {t('admin.print')}
            </button>
            {CLOSED_STATUSES.includes(order.status) ? (
              <button
                type="button"
                onClick={onDelete}
                className="flex w-full items-center justify-center gap-2 rounded-md border-2 border-line bg-white px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 print:hidden"
              >
                <IconTrash className="size-4" aria-hidden="true" />
                {t('admin.deleteOrder')}
              </button>
            ) : (
              <p className="text-center text-xs text-mute print:hidden">{t('admin.deleteOrderOpen')}</p>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
