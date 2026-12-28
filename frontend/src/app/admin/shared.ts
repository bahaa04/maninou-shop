import type { OrderStatus } from '../../data/types';

export const ORDER_STATUSES: OrderStatus[] = ['new', 'noanswer', 'confirmed', 'shipped', 'delivered', 'returned', 'cancelled'];

export const statusClass: Record<OrderStatus, string> = {
  new: 'bg-blue-100 text-blue-800',
  noanswer: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-green-100 text-green-800',
  shipped: 'bg-purple-100 text-purple-800',
  delivered: 'bg-emerald-100 text-emerald-800',
  returned: 'bg-orange-100 text-orange-800',
  cancelled: 'bg-red-100 text-red-800',
};
