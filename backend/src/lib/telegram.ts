import { WILAYAS } from '../../../frontend/src/data/wilayas.ts';
import type { Env } from '../env.ts';
import { hasValue } from '../env.ts';
import type { Order } from '../types.ts';

export const telegramReady = (env: Env) => hasValue(env.TELEGRAM_BOT_TOKEN) && hasValue(env.TELEGRAM_CHAT_ID);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const dzd = (n: number) => `${n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} DA`;

function orderMessage(order: Order, adminUrl?: string): string {
  const w = WILAYAS.find((x) => x.code === order.delivery.wilaya);
  const place = `${String(order.delivery.wilaya).padStart(2, '0')} ${w?.fr ?? ''}, ${order.delivery.commune}`;
  const mode =
    order.delivery.mode === 'home'
      ? `À domicile : ${order.delivery.address ?? ''}`
      : `Bureau Yalidine${order.delivery.office ? ` : ${order.delivery.office}` : ''}`;
  const lines = order.items.map((i) => `• ${i.name.fr} (${i.color.fr}, ${i.size}) × ${i.qty} = ${dzd(i.unitPrice * i.qty)}`);
  const { fee } = order.delivery;
  const totals = [`Total articles : ${dzd(order.subtotal)}`, `Livraison : ${dzd(fee)}`, `<b>À encaisser : ${dzd(order.subtotal + fee)}</b>`];
  return [
    `🛍 <b>Nouvelle commande ${esc(order.number)}</b>`,
    '',
    `👤 ${esc(order.customer.fullName)}`,
    `📞 ${esc(order.customer.phone)}${order.customer.phone2 ? ` / ${esc(order.customer.phone2)}` : ''}`,
    `📍 ${esc(place)}`,
    `🚚 ${esc(mode)}`,
    '',
    ...lines.map(esc),
    '',
    ...totals,
    ...(order.note ? ['', `📝 ${esc(order.note)}`] : []),
    ...(adminUrl ? ['', `<a href="${esc(adminUrl)}">Ouvrir les commandes</a>`] : []),
  ].join('\n');
}

export async function sendOrderAlert(env: Env, order: Order, adminUrl?: string): Promise<void> {
  if (!telegramReady(env)) return;
  const text = orderMessage(order, adminUrl);
  const chats = env.TELEGRAM_CHAT_ID!.split(',').map((s) => s.trim()).filter(Boolean);
  await Promise.all(
    chats.map(async (chat_id) => {
      const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true }),
      });
      if (!res.ok) console.error('telegram', chat_id, res.status, (await res.text()).slice(0, 200));
    }),
  );
}
