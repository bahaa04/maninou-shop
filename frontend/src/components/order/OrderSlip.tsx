import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { IconBuilding, IconHome, IconMapPin, IconNotes, IconPhone } from '@tabler/icons-react';
import { deliveryRange, useLang } from '../../i18n';
import { cn, formatDA, pick } from '../../lib/format';
import { mediaUrl } from '../../lib/media';
import { track, trackingIds } from '../../lib/pixels';
import { WILAYAS } from '../../data/wilayas';
import { api, ApiError, OutOfStockError } from '../../services/api';
import { useCatalog } from '../../stores/catalog';
import { useTurnstile } from './useTurnstile';
import type { DeliveryMode, Order, Product, ProductColor } from '../../data/types';

interface SlipItem {
  product: Product;
  color: ProductColor;
  size: string;
  qty: number;
}

interface OrderSlipProps {
  items: SlipItem[];
  title?: string;
  showSummary?: boolean;
  onPlaced?: (order: Order) => void;
}

interface FormState {
  fullName: string;
  phone: string;
  phone2: string;
  wilaya: number;
  communeId: number;
  officeId: number;
  mode: DeliveryMode;
  address: string;
  note: string;
  website: string;
}

type FieldError = 'name' | 'phone' | 'phone2' | 'wilaya' | 'commune' | 'office' | 'address';

const PHONE = /^0[567]\d{8}$/;
const cleanPhone = (s: string) => s.replace(/[\s.-]/g, '').replace(/^\+213/, '0');

export const LAST_ORDER = 'mn-last-order';

type DeliveryData = typeof import('../../lib/delivery');

function useDeliveryData() {
  const [data, setData] = useState<DeliveryData | null>(null);
  useEffect(() => {
    let live = true;
    void import('../../lib/delivery').then((m) => {
      if (live) setData(m);
    });
    return () => {
      live = false;
    };
  }, []);
  return data;
}

const inputClass = (bad?: boolean) =>
  cn('w-full rounded-md border-2 bg-white py-2 focus:border-brick focus:outline-none', bad ? 'border-brick' : 'border-line');

export function OrderSlip({ items, title, showSummary = true, onPlaced }: OrderSlipProps) {
  const { t } = useTranslation();
  const lang = useLang();
  const navigate = useNavigate();
  const listId = useId();
  const [form, setForm] = useState<FormState>({
    fullName: '',
    phone: '',
    phone2: '',
    wilaya: 0,
    communeId: 0,
    officeId: 0,
    mode: 'home',
    address: '',
    note: '',
    website: '',
  });
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const orderId = useRef(`o-${crypto.randomUUID()}`);
  const startedAt = useRef(Date.now());
  const checkoutTracked = useRef(false);
  const bot = useTurnstile(useCatalog((s) => s.turnstile), 'order');
  const data = useDeliveryData();
  const communes = useMemo(() => (data && form.wilaya ? data.communesOf(form.wilaya) : []), [data, form.wilaya]);
  const offices = useMemo(() => (data && form.wilaya ? data.officesOf(form.wilaya) : []), [data, form.wilaya]);
  const deskCommunes = useMemo(() => communes.filter((c) => offices.some((o) => o.commune === c.id)), [communes, offices]);
  const desks = useMemo(() => offices.filter((o) => o.commune === form.communeId), [offices, form.communeId]);
  const served = communes.filter((c) => c.served);
  const canHome = served.length > 0;
  const canDesk = offices.length > 0;
  const nowhere = !!data && form.wilaya > 0 && !canHome && !canDesk;
  const homeFrom = canHome ? Math.min(...served.map((c) => c.home)) : 0;
  const deskFrom = data && canDesk ? Math.min(...offices.map((o) => data.deskFee(o))) : 0;
  const quote =
    data && form.wilaya
      ? data.quoteDelivery({ wilaya: form.wilaya, mode: form.mode, communeId: form.communeId || undefined, officeId: form.officeId || undefined })
      : null;

  const subtotal = items.reduce((a, i) => a + i.product.price * i.qty, 0);
  const total = subtotal + (quote?.fee ?? 0);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const soleDesk = (communeId: number) => {
    const here = offices.filter((o) => o.commune === communeId);
    return here.length === 1 ? here[0].id : 0;
  };
  const pickCommune = (communeId: number) => setForm((f) => ({ ...f, communeId, officeId: f.mode === 'desk' ? soleDesk(communeId) : 0 }));
  const pickMode = (mode: DeliveryMode) =>
    setForm((f) => {
      const keep = mode === 'desk' ? offices.some((o) => o.commune === f.communeId) : served.some((c) => c.id === f.communeId);
      const communeId = keep ? f.communeId : 0;
      return { ...f, mode, communeId, officeId: mode === 'desk' ? soleDesk(communeId) : 0 };
    });

  useEffect(() => {
    if (!data || !form.wilaya) return;
    if (form.mode === 'home' && !canHome && canDesk) setForm((f) => ({ ...f, mode: 'desk' }));
    if (form.mode === 'desk' && !canDesk && canHome) setForm((f) => ({ ...f, mode: 'home' }));
  }, [data, form.wilaya, form.mode, canHome, canDesk]);

  const onFirstFocus = () => {
    if (checkoutTracked.current) return;
    checkoutTracked.current = true;
    track('InitiateCheckout', items.map((i) => ({ id: i.product.id, price: i.product.price, qty: i.qty })));
  };

  function validate(): FieldError[] {
    const bad: FieldError[] = [];
    if (form.fullName.trim().length < 3) bad.push('name');
    if (!PHONE.test(cleanPhone(form.phone))) bad.push('phone');
    if (form.phone2.trim() && !PHONE.test(cleanPhone(form.phone2))) bad.push('phone2');
    if (!form.wilaya || nowhere) bad.push('wilaya');
    else {
      if (!form.communeId) bad.push('commune');
      if (form.mode === 'home' && form.address.trim().length < 4) bad.push('address');
      if (form.mode === 'desk' && form.communeId && !form.officeId) bad.push('office');
    }
    return bad;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    const bad = validate();
    setErrors(bad);
    setFailure('');
    if (bad.length) {
      document.getElementById(`${listId}-${bad[0]}`)?.focus();
      return;
    }
    if (!quote) {
      setFailure(t('order.deliveryRefused'));
      return;
    }
    if (bot.on && !bot.token) {
      setFailure(t(bot.failed ? 'order.botCheckFailed' : 'order.botCheckWait'));
      return;
    }
    setSending(true);
    try {
      const { order } = await api.orders.create({
        id: orderId.current,
        customer: { fullName: form.fullName.trim(), phone: cleanPhone(form.phone), ...(form.phone2.trim() ? { phone2: cleanPhone(form.phone2) } : {}) },
        delivery: {
          wilaya: form.wilaya,
          mode: form.mode,
          ...(form.mode === 'home' ? { communeId: form.communeId, address: form.address.trim() } : { officeId: form.officeId }),
        },
        ...(form.note.trim() ? { note: form.note.trim() } : {}),
        lines: items.map((i) => ({ productId: i.product.id, colorId: i.color.id, size: i.size, qty: i.qty })),
        lang,
        website: form.website,
        startedAt: startedAt.current,
        tracking: trackingIds(),
        ...(bot.on ? { turnstile: bot.token } : {}),
      });
      track('Purchase', order.items.map((i) => ({ id: i.productId, price: i.unitPrice, qty: i.qty })), order.number);
      sessionStorage.setItem(LAST_ORDER, JSON.stringify({ order }));
      onPlaced?.(order);
      void useCatalog.getState().load();
      navigate(`/commande/${order.number}`);
    } catch (err) {
      if (err instanceof OutOfStockError) {
        setFailure(t('order.outOfStock'));
        void useCatalog.getState().load();
      } else if (err instanceof ApiError && err.code === 'bot-check') {
        setFailure(t('order.botCheckFailed'));
        void useCatalog.getState().load();
      } else if (err instanceof ApiError && err.code === 'delivery') setFailure(t('order.deliveryRefused'));
      else if (err instanceof ApiError && err.code === 'too-many') setFailure(t('order.tooMany'));
      else if (err instanceof ApiError && err.code === 'invalid' && (err.data as { fields?: string[] } | undefined)?.fields?.includes('lines')) {
        setFailure(t('order.tooManyPieces'));
      } else if (err instanceof ApiError && err.code === 'invalid') setFailure(t('order.checkFields'));
      else setFailure(t('order.failed'));
    } finally {
      setSending(false);
      if (bot.on) bot.reset();
    }
  }

  const fieldError = (f: FieldError) =>
    errors.includes(f) && (
      <p id={`${listId}-${f}-error`} className="mt-1 text-sm text-brick">
        {t(`order.errors.${f}`)}
      </p>
    );
  const described = (f: FieldError) => (errors.includes(f) ? { 'aria-invalid': true, 'aria-describedby': `${listId}-${f}-error` } : {});

  return (
    <div className="rounded-lg border-2 border-line bg-white">
      <div className="border-b-2 border-line bg-chalk px-6 py-4">
        <h2 className="display text-2xl">{title || t('order.title')}</h2>
      </div>

      <div className={cn('grid gap-8 p-6', showSummary && 'lg:grid-cols-[1fr_300px]')}>
        <form onSubmit={submit} onFocus={onFirstFocus} noValidate className="space-y-6">
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>
              Website
              <input type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website', e.target.value)} />
            </label>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-mute">{t('order.yourInfo')}</h3>
            <div>
              <label htmlFor={`${listId}-name`} className="mb-1 block text-sm font-medium">
                {t('order.fullName')} <span className="text-brick">*</span>
              </label>
              <input
                id={`${listId}-name`}
                autoComplete="name"
                value={form.fullName}
                onChange={(e) => set('fullName', e.target.value)}
                className={cn(inputClass(errors.includes('name')), 'px-4')}
                {...described('name')}
              />
              {fieldError('name')}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {(['phone', 'phone2'] as const).map((f) => (
                <div key={f}>
                  <label htmlFor={`${listId}-${f}`} className="mb-1 block text-sm font-medium">
                    {t(`order.${f}`)}{' '}
                    {f === 'phone' ? <span className="text-brick">*</span> : <span className="text-sm text-mute">({t('common.optional')})</span>}
                  </label>
                  <div className="relative">
                    <IconPhone className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-mute" aria-hidden="true" />
                    <input
                      id={`${listId}-${f}`}
                      type="tel"
                      inputMode="tel"
                      dir="ltr"
                      autoComplete={f === 'phone' ? 'tel-national' : 'off'}
                      placeholder="05 50 12 34 56"
                      value={form[f]}
                      onChange={(e) => set(f, e.target.value)}
                      className={cn(inputClass(errors.includes(f)), 'pr-4 pl-10 rtl:pr-10 rtl:pl-4 rtl:text-end')}
                      {...described(f)}
                    />
                  </div>
                  {fieldError(f)}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-mute">{t('order.delivery')}</h3>
            <div>
              <label htmlFor={`${listId}-wilaya`} className="mb-1 block text-sm font-medium">
                {t('order.wilaya')} <span className="text-brick">*</span>
              </label>
              <div className="relative sm:max-w-sm">
                <IconMapPin className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-mute" aria-hidden="true" />
                <select
                  id={`${listId}-wilaya`}
                  value={form.wilaya}
                  onChange={(e) => setForm((f) => ({ ...f, wilaya: Number(e.target.value), communeId: 0, officeId: 0 }))}
                  className={cn(inputClass(errors.includes('wilaya')), 'appearance-none pe-4 ps-10')}
                  {...described('wilaya')}
                >
                  <option value={0}>{t('order.wilayaPick')}</option>
                  {WILAYAS.map((w) => (
                    <option key={w.code} value={w.code}>
                      {String(w.code).padStart(2, '0')} - {lang === 'ar' ? w.ar : w.fr}
                    </option>
                  ))}
                </select>
              </div>
              {nowhere ? (
                <p id={`${listId}-wilaya-error`} role="status" className="mt-1 text-sm font-medium text-brick">
                  {t('order.wilayaNotServed')}
                </p>
              ) : (
                fieldError('wilaya')
              )}
            </div>

            {!nowhere && (
              <fieldset>
                <legend className="mb-2 block text-sm font-medium">
                  {t('order.deliveryMode')} <span className="text-brick">*</span>
                </legend>
                <div className="flex flex-col gap-3 sm:flex-row">
                  {(
                    [
                      ['home', IconHome, t('order.toHome'), canHome, homeFrom],
                      ['desk', IconBuilding, t('order.toDesk'), canDesk, deskFrom],
                    ] as const
                  ).map(([mode, Icon, label, open, from]) => {
                    const off = !!data && form.wilaya > 0 && !open;
                    const exact = quote && form.mode === mode ? quote.fee : null;
                    return (
                      <label
                        key={mode}
                        className={cn(
                          'flex flex-1 items-center gap-3 rounded-md border-2 border-line p-4 transition-colors has-[:checked]:border-brick has-[:checked]:bg-brick/5',
                          off ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
                        )}
                      >
                        <input
                          type="radio"
                          name={`${listId}-mode`}
                          value={mode}
                          checked={form.mode === mode}
                          disabled={off}
                          onChange={() => pickMode(mode)}
                          className="size-4"
                        />
                        <Icon className="size-5 shrink-0 text-ridge" aria-hidden="true" />
                        <span className="flex-1">
                          <span className="block font-medium">{label}</span>
                          {data && form.wilaya > 0 && (
                            <span className="tabular block text-sm text-soft">
                              {off
                                ? t(mode === 'home' ? 'order.homeOff' : 'order.noOffice')
                                : exact !== null
                                  ? formatDA(exact, lang)
                                  : t('order.from', { price: formatDA(from, lang) })}
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {!nowhere && (
              <div>
                <label htmlFor={`${listId}-commune`} className="mb-1 block text-sm font-medium">
                  {t('order.commune')} <span className="text-brick">*</span>
                </label>
                <div className="relative sm:max-w-sm">
                  <IconMapPin className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-mute" aria-hidden="true" />
                  <select
                    id={`${listId}-commune`}
                    value={form.communeId || ''}
                    disabled={!form.wilaya || !data}
                    onChange={(e) => pickCommune(Number(e.target.value))}
                    className={cn(inputClass(errors.includes('commune')), 'appearance-none pe-4 ps-10 disabled:cursor-not-allowed disabled:opacity-60')}
                    {...described('commune')}
                  >
                    <option value="">{form.wilaya ? t('order.communePick') : t('order.communeFirst')}</option>
                    {form.mode === 'desk'
                      ? deskCommunes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))
                      : communes.map((c) => (
                          <option key={c.id} value={c.id} disabled={!c.served}>
                            {c.served ? c.name : `${c.name} (${t('order.notServed')})`}
                          </option>
                        ))}
                  </select>
                </div>
                {fieldError('commune')}
              </div>
            )}

            {!nowhere && form.mode === 'desk' && data && desks.length > 0 && (
              <div>
                {desks.length > 1 ? (
                  <>
                    <label htmlFor={`${listId}-office`} className="mb-1 block text-sm font-medium">
                      {t('order.office')} <span className="text-brick">*</span>
                    </label>
                    <div className="relative">
                      <IconBuilding className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-mute" aria-hidden="true" />
                      <select
                        id={`${listId}-office`}
                        value={form.officeId || ''}
                        onChange={(e) => set('officeId', Number(e.target.value))}
                        className={cn(inputClass(errors.includes('office')), 'appearance-none pe-4 ps-10')}
                        {...described('office')}
                      >
                        <option value="">{t('order.officePick')}</option>
                        {desks.map((o) => (
                          <option key={o.id} value={o.id}>
                            {data.officeName(o)}
                          </option>
                        ))}
                      </select>
                    </div>
                    {quote?.office && (
                      <p dir="auto" className="mt-1 text-start text-sm text-soft rtl:text-right">
                        {quote.office.address}
                      </p>
                    )}
                    {fieldError('office')}
                  </>
                ) : (
                  quote?.office && (
                    <div className="flex items-start gap-3 rounded-md bg-chalk px-4 py-3 text-sm">
                      <IconBuilding className="mt-0.5 size-5 shrink-0 text-mute" aria-hidden="true" />
                      <div>
                        <p className="text-mute">{t('order.office')}</p>
                        <p className="font-medium">{data.officeName(quote.office)}</p>
                        <p dir="auto" className="text-start text-soft rtl:text-right">
                          {quote.office.address}
                        </p>
                      </div>
                    </div>
                  )
                )}
                <p className="mt-2 text-sm text-soft">{t('order.officeHint')}</p>
              </div>
            )}

            {!nowhere && form.mode === 'home' && (
              <div>
                <label htmlFor={`${listId}-address`} className="mb-1 block text-sm font-medium">
                  {t('order.address')} <span className="text-brick">*</span>
                </label>
                <input
                  id={`${listId}-address`}
                  autoComplete="street-address"
                  value={form.address}
                  onChange={(e) => set('address', e.target.value)}
                  placeholder={t('order.addressPlaceholder')}
                  className={cn(inputClass(errors.includes('address')), 'px-4')}
                  {...described('address')}
                />
                {fieldError('address')}
              </div>
            )}

            <div>
              <label htmlFor={`${listId}-note`} className="mb-1 block text-sm font-medium">
                {t('order.note')} <span className="text-sm text-mute">({t('common.optional')})</span>
              </label>
              <div className="relative">
                <IconNotes className="absolute start-3 top-3 size-5 text-mute" aria-hidden="true" />
                <textarea
                  id={`${listId}-note`}
                  rows={2}
                  maxLength={500}
                  value={form.note}
                  onChange={(e) => set('note', e.target.value)}
                  placeholder={t('order.notePlaceholder')}
                  className={cn(inputClass(), 'pe-4 ps-10')}
                />
              </div>
            </div>
          </div>

          {bot.on && <div ref={bot.box} className="flex justify-center empty:hidden" />}
          {failure && (
            <p role="alert" className="rounded-md border-2 border-brick/40 bg-brick/5 p-3 text-sm font-medium text-brick">
              {failure}
            </p>
          )}

          {quote && (
            <p className={cn('flex items-baseline justify-between rounded-md bg-chalk px-4 py-3 text-sm', showSummary && 'lg:hidden')}>
              <span className="font-semibold">{t('order.totalToPay')}</span>
              <span className="tabular text-base font-semibold">{formatDA(total, lang)}</span>
            </p>
          )}
          <button
            type="submit"
            disabled={sending || !items.length || nowhere}
            className="flex min-h-[3.75rem] w-full items-center justify-center gap-3 rounded-full bg-flame px-7 py-2 text-xl leading-tight font-bold text-white shadow-[0_10px_24px_-8px_rgb(228_71_29/0.65)] transition-colors hover:bg-flame-deep active:translate-y-px disabled:pointer-events-none disabled:opacity-45"
          >
            {sending ? (
              t('order.submitting')
            ) : (
              <>
                <span aria-hidden="true">🛍️</span>
                <span>{t('order.confirm')}</span>
                <span aria-hidden="true">🚀</span>
              </>
            )}
          </button>
          <p className="text-center text-sm text-soft">{t('order.callNote')}</p>
        </form>

        {showSummary && (
          <div className="h-fit space-y-4 rounded-lg border-2 border-line bg-chalk/50 p-4">
            <h3 className="font-semibold">{t('order.summary')}</h3>
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={`${item.product.id}|${item.color.id}|${item.size}`} className="flex gap-3">
                  <img src={mediaUrl(item.color.images[0])} alt="" className="size-16 rounded-md border border-line object-cover" />
                  <div className="flex-1 text-sm">
                    <p className="font-medium">{pick(item.product.name, lang)}</p>
                    <p className="text-mute">
                      {pick(item.color.name, lang)} · {item.size}
                    </p>
                    <p className="tabular">{formatDA(item.product.price, lang)}</p>
                  </div>
                  <div className="text-sm text-mute">×{item.qty}</div>
                </li>
              ))}
            </ul>
            <div className="space-y-2 border-t-2 border-line pt-3 text-sm">
              <div className="flex items-baseline justify-between">
                <span>{t('order.subtotal')}</span>
                <span className="tabular">{formatDA(subtotal, lang)}</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span>{t(form.mode === 'desk' ? 'order.feeDesk' : 'order.feeHome')}</span>
                <span className="tabular">{quote ? formatDA(quote.fee, lang) : '—'}</span>
              </div>
              {quote ? (
                <div className="flex items-baseline justify-between border-t border-line pt-2">
                  <span className="font-semibold">{t('order.totalToPay')}</span>
                  <span className="tabular text-lg font-semibold">{formatDA(total, lang)}</span>
                </div>
              ) : (
                <p className="text-soft">{t('delivery.excluded', deliveryRange(lang))}</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
