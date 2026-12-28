import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { IconX, IconShoppingBag, IconTrash } from '@tabler/icons-react';
import { useLang } from '../../i18n';
import { useCartDrawer, useCartItems, useCart } from '../../stores/cart';
import { cn, formatDA, pick } from '../../lib/format';
import { mediaUrl } from '../../lib/media';
import { deliveryRange } from '../../i18n';
import { Button, ButtonLink } from '../ui/Button';

export function CartDrawer() {
  const { t } = useTranslation();
  const lang = useLang();
  const open = useCartDrawer((s) => s.open);
  const setOpen = useCartDrawer((s) => s.setOpen);
  const { items, sellable, subtotal } = useCartItems();
  const { setQty, remove } = useCart();
  const navigate = useNavigate();

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-ridge/40 backdrop-blur-sm animate-[fadeIn_0.2s]"
        onClick={() => setOpen(false)}
      />

      <aside
        className={cn(
          'fixed top-0 bottom-0 z-50 w-full max-w-md bg-white shadow-[-8px_0_24px_-8px_rgb(13_3_2/0.3)]',
          'flex flex-col animate-[slideInRight_0.3s]',
          lang === 'ar' ? 'left-0' : 'right-0'
        )}
        role="dialog"
        aria-modal="true"
        aria-label={t('nav.cart')}
      >
        <div className="flex items-center justify-between border-b-2 border-line px-6 py-4">
          <h2 className="display text-2xl">{t('cart.title')}</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t('common.close')}
            className="grid size-10 place-items-center rounded-md hover:bg-chalk"
          >
            <IconX className="size-6" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-4 grid size-20 place-items-center rounded-full bg-chalk">
              <IconShoppingBag className="size-10 text-mute" />
            </div>
            <p className="display text-xl">{t('cart.empty')}</p>
            <p className="mt-2 text-soft">{t('cart.emptyText')}</p>
            <ButtonLink to="/boutique" look="outline" onClick={() => setOpen(false)} className="mt-6">
              {t('cart.browse')}
            </ButtonLink>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-6">
              <ul className="space-y-6">
                {items.map((item) => {
                  const outOfStock = item.left === 0;
                  const tooMany = item.qty > item.left;

                  return (
                    <li key={item.key} className={cn('flex gap-4', (outOfStock || tooMany) && 'opacity-60')}>
                      <Link
                        to={`/produit/${item.product.slug}?couleur=${item.colorId}`}
                        onClick={() => setOpen(false)}
                        className="shrink-0"
                      >
                        <img
                          src={mediaUrl(item.color.images[0])}
                          alt=""
                          className="size-24 rounded-md border border-line object-cover"
                        />
                      </Link>

                      <div className="flex flex-1 flex-col">
                        <Link
                          to={`/produit/${item.product.slug}?couleur=${item.colorId}`}
                          onClick={() => setOpen(false)}
                          className="font-semibold hover:text-brick hover:underline"
                        >
                          {pick(item.product.name, lang)}
                        </Link>
                        <p className="mt-1 text-sm text-soft">
                          {pick(item.color.name, lang)} · {item.size}
                        </p>
                        <p className="tabular mt-1 text-sm font-semibold">
                          {formatDA(item.product.price, lang)}
                        </p>

                        {outOfStock && (
                          <p className="mt-2 text-xs text-brick">{t('cart.soldOut')}</p>
                        )}
                        {!outOfStock && tooMany && (
                          <p className="mt-2 text-xs text-brick">
                            {t('cart.onlyLeft', { count: item.left })}
                          </p>
                        )}

                        <div className="mt-3 flex items-center gap-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setQty(item.key, item.qty - 1)}
                              disabled={item.qty <= 1}
                              className="grid size-8 place-items-center rounded-md border-2 border-line text-lg hover:border-ridge disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              −
                            </button>
                            <span className="tabular w-6 text-center font-semibold">{item.qty}</span>
                            <button
                              type="button"
                              onClick={() => setQty(item.key, item.qty + 1)}
                              disabled={outOfStock || item.qty >= item.left}
                              className="grid size-8 place-items-center rounded-md border-2 border-line text-lg hover:border-ridge disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => remove(item.key)}
                            aria-label={t('common.remove')}
                            className="ms-auto text-soft hover:text-brick"
                          >
                            <IconTrash className="size-5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="border-t-2 border-line bg-chalk px-6 py-6">
              <div className="mb-4 flex items-baseline justify-between">
                <span className="font-semibold">{t('cart.subtotal')}</span>
                <span className="tabular text-2xl font-bold">{formatDA(subtotal, lang)}</span>
              </div>
              <p className="mb-4 text-xs text-soft">{t('delivery.excluded', deliveryRange(lang))}</p>

              {sellable.length < items.length && (
                <p className="mb-4 rounded-md bg-brick/10 p-3 text-sm text-brick">
                  {t('cart.someUnavailable')}
                </p>
              )}

              <Button
                look="brick"
                disabled={sellable.length === 0}
                className="w-full"
                onClick={() => {
                  setOpen(false);
                  navigate('/commande');
                }}
              >
                {t('cart.checkout')}
              </Button>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
