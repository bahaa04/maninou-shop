import { hasValue, type Env } from '../env.ts';
import type { Order, PixelSettings } from '../types.ts';

const META_GRAPH_VERSION = 'v23.0';

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text.trim().toLowerCase()));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const e164 = (phone: string) => `213${phone.replace(/^0/, '')}`;

interface RequestContext {
  ip?: string;
  userAgent?: string;
  tracking?: { fbp?: string; fbc?: string; ttp?: string; ttclid?: string; url?: string };
}

async function sendMeta(env: Env, cfg: PixelSettings['meta'], order: Order, ctx: RequestContext) {
  const [first, ...rest] = order.customer.fullName.split(/\s+/);
  const body = {
    data: [
      {
        event_name: 'Purchase',
        event_time: Math.floor(new Date(order.createdAt).getTime() / 1000),
        event_id: order.number,
        action_source: 'website',
        ...(ctx.tracking?.url ? { event_source_url: ctx.tracking.url } : {}),
        user_data: {
          ph: [await sha256(e164(order.customer.phone))],
          fn: [await sha256(first ?? '')],
          ...(rest.length ? { ln: [await sha256(rest.join(' '))] } : {}),
          ct: [await sha256(order.delivery.commune.replace(/\s+/g, ''))],
          country: [await sha256('dz')],
          ...(ctx.ip ? { client_ip_address: ctx.ip } : {}),
          ...(ctx.userAgent ? { client_user_agent: ctx.userAgent } : {}),
          ...(ctx.tracking?.fbp ? { fbp: ctx.tracking.fbp } : {}),
          ...(ctx.tracking?.fbc ? { fbc: ctx.tracking.fbc } : {}),
        },
        custom_data: {
          currency: 'DZD',
          value: order.subtotal,
          content_type: 'product',
          content_ids: order.items.map((i) => i.productId),
          num_items: order.items.reduce((a, i) => a + i.qty, 0),
        },
      },
    ],
    ...(cfg.testCode ? { test_event_code: cfg.testCode } : {}),
  };
  const res = await fetch(`https://graph.facebook.com/${META_GRAPH_VERSION}/${cfg.id}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN!)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) console.error('Meta Conversions API', res.status, await res.text());
}

async function sendTikTok(env: Env, cfg: PixelSettings['tiktok'], order: Order, ctx: RequestContext) {
  const body = {
    event_source: 'web',
    event_source_id: cfg.id,
    ...(cfg.testCode ? { test_event_code: cfg.testCode } : {}),
    data: [
      {
        event: 'PlaceAnOrder',
        event_time: Math.floor(new Date(order.createdAt).getTime() / 1000),
        event_id: order.number,
        user: {
          phone: await sha256(`+${e164(order.customer.phone)}`),
          ...(ctx.ip ? { ip: ctx.ip } : {}),
          ...(ctx.userAgent ? { user_agent: ctx.userAgent } : {}),
          ...(ctx.tracking?.ttp ? { ttp: ctx.tracking.ttp } : {}),
          ...(ctx.tracking?.ttclid ? { ttclid: ctx.tracking.ttclid } : {}),
        },
        properties: {
          currency: 'DZD',
          value: order.subtotal,
          content_type: 'product',
          contents: order.items.map((i) => ({ content_id: i.productId, quantity: i.qty, price: i.unitPrice })),
        },
        ...(ctx.tracking?.url ? { page: { url: ctx.tracking.url } } : {}),
      },
    ],
  };
  const res = await fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Access-Token': env.TIKTOK_EVENTS_TOKEN! },
    body: JSON.stringify(body),
  });
  if (!res.ok) console.error('TikTok Events API', res.status, await res.text());
}

export async function sendPurchase(env: Env, pixels: PixelSettings | null, order: Order, ctx: RequestContext) {
  if (!pixels) return;
  const jobs: Promise<void>[] = [];
  if (pixels.meta?.enabled && pixels.meta.id && hasValue(env.META_CAPI_TOKEN)) jobs.push(sendMeta(env, pixels.meta, order, ctx));
  if (pixels.tiktok?.enabled && pixels.tiktok.id && hasValue(env.TIKTOK_EVENTS_TOKEN)) jobs.push(sendTikTok(env, pixels.tiktok, order, ctx));
  const results = await Promise.allSettled(jobs);
  for (const r of results) if (r.status === 'rejected') console.error('server event failed', r.reason);
}
