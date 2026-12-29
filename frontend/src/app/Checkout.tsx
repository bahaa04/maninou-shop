import { useState } from 'react';
import { Navigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { usePageMeta } from '../lib/hooks';
import { useCart, useCartItems } from '../stores/cart';
import { OrderSlip } from '../components/order/OrderSlip';

export function Checkout() {
  const { t } = useTranslation();
  const { items, sellable } = useCartItems();
  const clearCart = useCart((s) => s.clear);
  const [placed, setPlaced] = useState(false);
  usePageMeta(t('order.checkoutTitle'), { hidden: true });

  if (!items.length && !placed) return <Navigate to="/boutique" replace />;

  return (
    <div className="mx-auto max-w-7xl px-gutter py-8">
      {sellable.length < items.length && (
        <p role="status" className="mb-6 rounded-md border-2 border-brick/40 bg-brick/5 p-4 text-sm font-medium text-brick">
          {t('cart.someUnavailable')}
        </p>
      )}
      <OrderSlip
        title={t('order.checkoutTitle')}
        items={sellable.map((i) => ({ product: i.product, color: i.color, size: i.size, qty: i.qty }))}
        onPlaced={() => {
          setPlaced(true);
          clearCart();
        }}
      />
    </div>
  );
}
