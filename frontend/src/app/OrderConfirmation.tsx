import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { IconCheck, IconMapPin, IconPhone, IconPrinter } from '@tabler/icons-react';
import { useLang } from '../i18n';
import { usePageMeta } from '../lib/hooks';
import { formatDA, formatDate, formatPhone, pick } from '../lib/format';
import { mediaUrl } from '../lib/media';
import { wilayaName } from '../data/wilayas';
import { ButtonLink } from '../components/ui/Button';
import { LAST_ORDER } from '../components/order/OrderSlip';
import { orderTotal, type Order } from '../data/types';

function savedOrder(number: string | undefined): Order | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(LAST_ORDER) ?? 'null') as { order: Order } | null;
    return saved && saved.order.number === number ? saved.order : null;
  } catch {
    return null;
  }
}

export function OrderConfirmation() {
  const { t } = useTranslation();
  const lang = useLang();
  const { number } = useParams<{ number: string }>();
  const order = savedOrder(number);

  usePageMeta(order ? `${t('confirm.number')} ${order.number}` : t('confirm.missingTitle'), { hidden: true });

  if (!order) {
    return (
      <div className="mx-auto max-w-2xl px-gutter py-20 text-center">
        <h1 className="display text-[2.5rem]">{t('confirm.missingTitle')}</h1>
        <p className="mt-4 text-lg text-soft">{t('confirm.missingText')}</p>
        <ButtonLink to="/boutique" look="brick" className="mt-8">
          {t('confirm.shop')}
        </ButtonLink>
      </div>
    );
  }

  const firstName = order.customer.fullName.split(' ')[0];

  return (
    <div className="mx-auto max-w-4xl px-gutter py-8">
      <div className="mb-8 rounded-lg bg-green-50 p-6 text-center">
        <div className="mx-auto mb-4 grid size-16 place-items-center rounded-full bg-green-600">
          <IconCheck className="size-8 text-white" strokeWidth={3} aria-hidden="true" />
        </div>
        <h1 className="display text-[2rem] text-green-900">{t('confirm.title', { name: firstName })}</h1>
        <p className="mt-2 text-lg text-green-800">
          {t('confirm.call', { phone: formatPhone(order.customer.phone) })}
        </p>
      </div>

      <div className="mb-8 rounded-lg border-2 border-line bg-white p-6">
        <div className="mb-6 flex items-start justify-between border-b-2 border-line pb-4">
          <div>
            <p className="text-sm uppercase tracking-wide text-mute">{t('confirm.number')}</p>
            <p className="tabular mt-1 text-2xl font-bold" dir="ltr">
              {order.number}
            </p>
          </div>
          <div className="text-end">
            <p className="text-sm uppercase tracking-wide text-mute">{t('confirm.date')}</p>
            <p className="mt-1 font-semibold">{formatDate(order.createdAt, lang, false)}</p>
          </div>
        </div>

        <div className="mb-6">
          <h2 className="mb-4 font-semibold">{t('confirm.items')}</h2>
          <ul className="space-y-3">
            {order.items.map((item) => (
              <li key={`${item.productId}|${item.colorId}|${item.size}`} className="flex gap-4">
                <img src={mediaUrl(item.image)} alt="" className="size-20 rounded-md border border-line object-cover" />
                <div className="flex-1">
                  <p className="font-medium">{pick(item.name, lang)}</p>
                  <p className="text-sm text-mute">
                    {pick(item.color, lang)} · {item.size}
                  </p>
                  <p className="tabular text-sm">{formatDA(item.unitPrice, lang)}</p>
                </div>
                <div className="text-sm text-mute">×{item.qty}</div>
              </li>
            ))}
          </ul>
        </div>

        <div className="mb-6 border-t-2 border-line pt-6">
          <h2 className="mb-3 font-semibold">{t('confirm.to')}</h2>
          <div className="space-y-2 text-sm">
            <div className="flex items-start gap-2">
              <IconMapPin className="mt-0.5 size-5 shrink-0 text-mute" aria-hidden="true" />
              <div>
                <p className="font-medium">{order.customer.fullName}</p>
                <p className="text-soft">
                  {order.delivery.commune}, {wilayaName(order.delivery.wilaya, lang)}
                </p>
                <p className="text-soft">{order.delivery.mode === 'home' ? t('order.toHome') : t('order.toDesk')}</p>
                {order.delivery.office && <p className="text-soft">{order.delivery.office}</p>}
                {order.delivery.address && <p className="text-soft">{order.delivery.address}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <IconPhone className="size-5 shrink-0 text-mute" aria-hidden="true" />
              <span dir="ltr" className="font-medium">
                {formatPhone(order.customer.phone)}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t-2 border-line pt-4">
          <div className="flex items-baseline justify-between">
            <span>{t('order.subtotal')}</span>
            <span className="tabular">{formatDA(order.subtotal, lang)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span>{t(order.delivery.mode === 'desk' ? 'order.feeDesk' : 'order.feeHome')}</span>
            <span className="tabular">{formatDA(order.delivery.fee, lang)}</span>
          </div>
          <div className="flex items-baseline justify-between border-t border-line pt-2">
            <span className="text-lg font-semibold">{t('order.totalToPay')}</span>
            <span className="tabular text-2xl font-bold">{formatDA(orderTotal(order), lang)}</span>
          </div>
        </div>
      </div>

      <div className="mb-8 rounded-lg bg-chalk p-6">
        <h2 className="display mb-4 text-xl">{t('confirm.nextTitle')}</h2>
        <ol className="space-y-4">
          {([1, 2, 3] as const).map((n) => (
            <li key={n}>
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-full bg-brick text-sm font-bold text-white">{n}</span>
                <h3 className="font-semibold">{t(`confirm.next${n}`)}</h3>
              </div>
              <p className="ms-10 text-sm text-soft">{t(`confirm.next${n}Text`)}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-wrap justify-center gap-3 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-md border-2 border-line bg-white px-6 py-3 font-semibold hover:bg-chalk"
        >
          <IconPrinter className="size-5" aria-hidden="true" />
          {t('confirm.print')}
        </button>
        <ButtonLink to="/boutique" look="outline">
          {t('confirm.shop')}
        </ButtonLink>
      </div>
    </div>
  );
}
