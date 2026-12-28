import { WILAYAS } from '../../../frontend/src/data/wilayas.ts';
import type { Env } from '../env.ts';
import { hasValue } from '../env.ts';
import type { Order } from '../types.ts';

export const GRAPH = 'https://graph.facebook.com/v27.0';

type AlertEnv = Pick<Env, 'WHATSAPP_TOKEN' | 'WHATSAPP_PHONE_ID' | 'WHATSAPP_TO'>;

const BODY = [
  'Nouvelle commande {{numero}} sur Maninou Shop.',
  '',
  'Client : {{client}}',
  'Livraison : {{livraison}}',
  'Articles : {{articles}}',
  'À encaisser : {{total}}',
  'Note du client : {{note}}',
  '',
  "Appelez le client pour confirmer la commande. Vous la trouverez dans l'espace admin : {{lien}} (connexion avec votre mot de passe).",
].join('\n');

const EXAMPLE = {
  numero: 'MN-2612-0042',
  client: 'Karim Benali, 0550 12 34 56',
  livraison: 'À domicile, 16 Alger, Bab Ezzouar, cité 2004 logements, bâtiment 12',
  articles: 'Chemise en lin (Blanc, M) × 1 ; Jean droit (Bleu brut, 32) × 1',
  total: '9 650 DA (articles 9 000 DA + livraison 650 DA)',
  note: 'Appeler après 17 h',
  lien: 'https://maninou-shop.fellahbaha2005.workers.dev/admin/commandes',
};

export const ALERT_TEMPLATE = {
  name: 'nouvelle_commande',
  language: 'fr',
  category: 'UTILITY',
  parameter_format: 'named',
  components: [
    {
      type: 'BODY',
      text: BODY,
      example: { body_text_named_params: Object.entries(EXAMPLE).map(([param_name, example]) => ({ param_name, example })) },
    },
  ],
};

const MAX_LENGTH = 1024;
const FIXED_LENGTH = BODY.replace(/\{\{\w+\}\}/g, '').length;

const waNumber = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  if (d.startsWith('00')) return d.slice(2);
  if (d.length === 10 && d.startsWith('0')) return `213${d.slice(1)}`;
  return d;
};

const recipients = (env: AlertEnv) => [...new Set((env.WHATSAPP_TO ?? '').split(',').map(waNumber).filter((n) => n.length >= 8))];

export const whatsappReady = (env: AlertEnv) =>
  hasValue(env.WHATSAPP_TOKEN) && /^\d+$/.test(env.WHATSAPP_PHONE_ID?.trim() ?? '') && recipients(env).length > 0;

const dzd = (n: number) => `${n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} DA`;
const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, Math.max(0, max - 1)).trimEnd()}…` : s);
const join = (parts: (string | undefined)[]) => flat(parts.map((p) => flat(p ?? '')).filter(Boolean).join(', '));

function orderParams(order: Order, adminUrl: string): Record<keyof typeof EXAMPLE, string> {
  const d = order.delivery;
  const wilaya = `${String(d.wilaya).padStart(2, '0')} ${WILAYAS.find((w) => w.code === d.wilaya)?.fr ?? ''}`;
  const params = {
    numero: cut(flat(order.number), 30),
    client: cut(join([order.customer.fullName, order.customer.phone, order.customer.phone2]), 100),
    livraison: cut(
      d.mode === 'home' ? join(['À domicile', wilaya, d.commune, d.address]) : join([`Bureau Yalidine ${d.office ?? ''}`, wilaya, d.commune]),
      180,
    ),
    articles: '',
    total: cut(`${dzd(order.subtotal + d.fee)} (articles ${dzd(order.subtotal)} + livraison ${dzd(d.fee)})`, 80),
    note: cut(flat(order.note ?? '') || 'aucune', 150),
    lien: cut(adminUrl, 120),
  };
  const used = FIXED_LENGTH + Object.values(params).reduce((n, v) => n + v.length, 0);
  const items = order.items.map((i) => `${i.name.fr} (${i.color.fr}, ${i.size}) × ${i.qty}`).join(' ; ');
  params.articles = cut(flat(items), MAX_LENGTH - used) || '—';
  return params;
}

export async function sendOrderAlert(env: AlertEnv, order: Order, adminUrl: string) {
  if (!whatsappReady(env)) return [];
  const parameters = Object.entries(orderParams(order, adminUrl)).map(([parameter_name, text]) => ({ type: 'text', parameter_name, text }));
  const template = { name: ALERT_TEMPLATE.name, language: { code: ALERT_TEMPLATE.language }, components: [{ type: 'body', parameters }] };
  return Promise.all(
    recipients(env).map(async (to) => {
      const who = `…${to.slice(-4)}`;
      try {
        const res = await fetch(`${GRAPH}/${env.WHATSAPP_PHONE_ID!.trim()}/messages`, {
          method: 'POST',
          headers: { authorization: `Bearer ${env.WHATSAPP_TOKEN!.trim()}`, 'content-type': 'application/json' },
          body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'template', template }),
          signal: AbortSignal.timeout(10_000),
        });
        if (res.ok) return { to: who, ok: true };
        const err = ((await res.json().catch(() => ({}))) as { error?: { code?: number; message?: string } }).error;
        const error = `${res.status} ${err?.code ?? ''} ${err?.message ?? ''}`.replace(/\s+/g, ' ').trim().slice(0, 300);
        console.error('whatsapp', who, error);
        return { to: who, ok: false, error };
      } catch (e) {
        const error = e instanceof Error ? e.message : String(e);
        console.error('whatsapp', who, error);
        return { to: who, ok: false, error };
      }
    }),
  );
}
