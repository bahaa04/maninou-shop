import type { PixelPlatform, PublicPixels } from '../data/types';

type Fn = (...args: unknown[]) => void;
declare global {
  interface Window {
    fbq?: Fn;
    ttq?: { page: Fn; track: Fn; load: Fn };
    snaptr?: Fn;
    gtag?: Fn;
    dataLayer?: unknown[];
  }
}

const SAFE_ID = /^[A-Za-z0-9_-]{2,40}$/;
const loaded = new Set<PixelPlatform>();
let paused = false;

function addScript(src: string) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

type Queue = Fn & { queue: unknown[]; callMethod?: Fn; handleRequest?: Fn; push?: unknown; loaded?: boolean; version?: string };
type TikTok = unknown[] & Record<string, unknown> & { methods: string[]; setAndDefer: (t: Record<string, unknown>, m: string) => void };

const LOADERS: Record<PixelPlatform, (id: string) => void> = {
  meta: (id) => {
    if (!window.fbq) {
      const n = function (this: unknown) {
        if (n.callMethod) n.callMethod.apply(n, arguments as unknown as unknown[]);
        else n.queue.push(arguments);
      } as Queue;
      window.fbq = n;
      (window as unknown as { _fbq?: Fn })._fbq ??= n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      addScript('https://connect.facebook.net/en_US/fbevents.js');
    }
    window.fbq('init', id);
  },
  tiktok: (id) => {
    const w = window as unknown as Record<string, unknown>;
    w.TiktokAnalyticsObject = 'ttq';
    const ttq = (w.ttq ??= []) as TikTok;
    ttq.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent', 'revokeConsent', 'grantConsent'];
    ttq.setAndDefer = (t, m) => {
      t[m] = (...args: unknown[]) => (t as unknown as unknown[]).push([m, ...args]);
    };
    for (const m of ttq.methods) ttq.setAndDefer(ttq, m);
    ttq.instance = (t: string) => {
      const e = ((ttq._i as Record<string, unknown[]>)[t] ?? []) as unknown as Record<string, unknown>;
      for (const m of ttq.methods) ttq.setAndDefer(e, m);
      return e;
    };
    ttq.load = (e: string, n?: unknown) => {
      const r = 'https://analytics.tiktok.com/i18n/pixel/events.js';
      const i = (ttq._i ??= {}) as Record<string, unknown[] & { _u?: string }>;
      i[e] = [];
      i[e]._u = r;
      ((ttq._t ??= {}) as Record<string, number>)[e] = Date.now();
      ((ttq._o ??= {}) as Record<string, unknown>)[e] = n ?? {};
      addScript(`${r}?sdkid=${e}&lib=ttq`);
    };
    (ttq.load as (e: string) => void)(id);
  },
  snapchat: (id) => {
    if (!window.snaptr) {
      const a = function () {
        if (a.handleRequest) a.handleRequest.apply(a, arguments as unknown as unknown[]);
        else a.queue.push(arguments);
      } as Queue;
      a.queue = [];
      window.snaptr = a;
      addScript('https://sc-static.net/scevent.min.js');
    }
    window.snaptr('init', id, {});
  },
  google: (id) => {
    addScript(`https://www.googletagmanager.com/gtag/js?id=${id}`);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer!.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', id, { send_page_view: false });
  },
};

export function pausePixels(on: boolean) {
  paused = on;
}

export function initPixels(pixels: PublicPixels) {
  if (paused) return;
  for (const [platform, id] of Object.entries(pixels) as [PixelPlatform, string][]) {
    if (loaded.has(platform) || !SAFE_ID.test(id)) continue;
    LOADERS[platform](id);
    loaded.add(platform);
  }
}

export function pageView() {
  if (paused) return;
  window.fbq?.('track', 'PageView');
  window.ttq?.page();
  window.snaptr?.('track', 'PAGE_VIEW');
  window.gtag?.('event', 'page_view', { page_location: location.href, page_title: document.title });
}

interface TrackedItem {
  id: string;
  price: number;
  qty: number;
}

type ShopEvent = 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase';

const TIKTOK: Record<ShopEvent, string> = { ViewContent: 'ViewContent', AddToCart: 'AddToCart', InitiateCheckout: 'InitiateCheckout', Purchase: 'PlaceAnOrder' };
const SNAP: Record<ShopEvent, string> = { ViewContent: 'VIEW_CONTENT', AddToCart: 'ADD_CART', InitiateCheckout: 'START_CHECKOUT', Purchase: 'PURCHASE' };
const GOOGLE: Record<ShopEvent, string> = { ViewContent: 'view_item', AddToCart: 'add_to_cart', InitiateCheckout: 'begin_checkout', Purchase: 'purchase' };

export function track(event: ShopEvent, items: TrackedItem[], eventId?: string) {
  if (!loaded.size || paused) return;
  const value = items.reduce((a, i) => a + i.price * i.qty, 0);
  const ids = items.map((i) => i.id);
  const id = eventId ?? `${event}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  window.fbq?.('track', event, { content_ids: ids, content_type: 'product', value, currency: 'DZD', num_items: items.reduce((a, i) => a + i.qty, 0) }, { eventID: id });
  window.ttq?.track(
    TIKTOK[event],
    { contents: items.map((i) => ({ content_id: i.id, quantity: i.qty, price: i.price })), content_type: 'product', value, currency: 'DZD' },
    { event_id: id },
  );
  window.snaptr?.('track', SNAP[event], { item_ids: ids, price: value, currency: 'DZD', number_items: items.length, ...(event === 'Purchase' ? { transaction_id: id } : {}) });
  window.gtag?.('event', GOOGLE[event], {
    currency: 'DZD',
    value,
    items: items.map((i) => ({ item_id: i.id, price: i.price, quantity: i.qty })),
    ...(event === 'Purchase' ? { transaction_id: id } : {}),
  });
}

const cookie = (name: string) => document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1];

export function rememberClickIds() {
  const q = new URLSearchParams(location.search);
  for (const k of ['fbclid', 'ttclid']) {
    const v = q.get(k);
    if (v) sessionStorage.setItem(`mn-${k}`, JSON.stringify({ v, at: Date.now() }));
  }
}

export function trackingIds() {
  const fbclid = JSON.parse(sessionStorage.getItem('mn-fbclid') ?? 'null') as { v: string; at: number } | null;
  const ttclid = JSON.parse(sessionStorage.getItem('mn-ttclid') ?? 'null') as { v: string; at: number } | null;
  return {
    fbp: cookie('_fbp'),
    fbc: cookie('_fbc') ?? (fbclid ? `fb.1.${fbclid.at}.${fbclid.v}` : undefined),
    ttp: cookie('_ttp'),
    ttclid: ttclid?.v,
    url: location.href.slice(0, 500),
  };
}
