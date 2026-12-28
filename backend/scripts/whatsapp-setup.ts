import { ALERT_TEMPLATE, GRAPH, sendOrderAlert, whatsappReady } from '../src/lib/whatsapp.ts';
import type { Localized, Order } from '../src/types.ts';

const SITE = 'https://maninou-shop.fellahbaha2005.workers.dev';
const token = process.env.WHATSAPP_TOKEN?.trim();
const waba = process.env.WHATSAPP_WABA_ID?.trim();
if (!token || !waba) {
  console.error('Fill WHATSAPP_TOKEN and WHATSAPP_WABA_ID in backend/.env first.');
  process.exit(1);
}

type Template = { name: string; language: string; status: string; category?: string; rejected_reason?: string };
type GraphError = { error?: { code?: number; message?: string; error_user_msg?: string } };

async function graph<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${GRAPH}/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  });
  const body = (await res.json().catch(() => ({}))) as T & GraphError;
  if (!res.ok || body.error) {
    const e = body.error;
    console.error(`Meta refused the request (${res.status}${e?.code ? `, code ${e.code}` : ''}): ${e?.error_user_msg ?? e?.message ?? 'no details'}`);
    process.exit(1);
  }
  return body;
}

const list = await graph<{ data?: Template[] }>(`${waba}/message_templates?fields=name,language,status,category,rejected_reason&limit=200`);
let template = list.data?.find((t) => t.name === ALERT_TEMPLATE.name && t.language === ALERT_TEMPLATE.language);
if (!template) {
  const created = await graph<{ status: string; category?: string }>(`${waba}/message_templates`, {
    method: 'POST',
    body: JSON.stringify(ALERT_TEMPLATE),
  });
  template = { name: ALERT_TEMPLATE.name, language: ALERT_TEMPLATE.language, ...created };
  console.log(`Created the "${ALERT_TEMPLATE.name}" message template.`);
}

console.log(`Template status: ${template.status}${template.category ? ` (${template.category})` : ''}`);
if (template.status === 'REJECTED') {
  console.log(`Meta's reason: ${template.rejected_reason ?? 'not given'}`);
  process.exit(1);
}
if (template.status !== 'APPROVED') {
  console.log('Meta is still reviewing it, usually for a few minutes. Run this again later.');
  process.exit(0);
}
if (!whatsappReady(process.env)) {
  console.log('Fill WHATSAPP_PHONE_ID and WHATSAPP_TO in backend/.env, then run this again to send a sample alert.');
  process.exit(0);
}

const text = (fr: string): Localized => ({ fr, en: fr, ar: fr });
const sample: Order = {
  id: 'sample',
  number: 'TEST',
  createdAt: new Date().toISOString(),
  customer: { fullName: 'Client de test', phone: '0550 00 00 00' },
  delivery: { wilaya: 34, commune: 'Bordj Bou Arreridj', mode: 'home', address: 'Adresse de test', communeId: 0, fee: 450 },
  items: [
    { productId: 'sample', colorId: 'sample', slug: 'sample', name: text('Article de test'), color: text('Noir'), size: 'M', image: '', unitPrice: 2500, qty: 1 },
  ],
  subtotal: 2500,
  note: 'Message de test envoyé pendant la configuration des alertes',
  status: 'new',
  history: [],
  lang: 'fr',
};

const results = await sendOrderAlert(process.env, sample, `${SITE}/admin/commandes`);
for (const r of results) console.log(r.ok ? `Sample alert sent to ${r.to}.` : `Not sent to ${r.to}: ${r.error}`);
if (results.length && results.every((r) => r.ok)) console.log('Everything works. Run npm run secrets to switch the alerts on for the live shop.');
