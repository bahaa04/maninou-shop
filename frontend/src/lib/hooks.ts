import { useEffect, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import { SHOP } from '../data/shop';

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

const DEFAULT_TITLE = 'Maninou Shop, boutique homme à Bordj Bou Arreridj';
const DEFAULT_DESCRIPTION = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';

function headTag(selector: string, tag: 'meta' | 'link', attrs: Record<string, string>) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.append(el);
  }
  return el;
}

const summary = (text: string, max = 160) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : flat;
};

export function usePageMeta(title: string | null, { description = '', hidden = false } = {}) {
  const { pathname } = useLocation();
  useEffect(() => {
    if (title === null) return;
    document.title = title ? `${title} | Maninou Shop` : DEFAULT_TITLE;
    headTag('meta[name="description"]', 'meta', { name: 'description' }).setAttribute('content', summary(description) || DEFAULT_DESCRIPTION);
    if (hidden) {
      document.head.querySelector('link[rel="canonical"]')?.remove();
      headTag('meta[name="robots"]', 'meta', { name: 'robots' }).setAttribute('content', 'noindex');
    } else {
      document.head.querySelector('meta[name="robots"]')?.remove();
      headTag('link[rel="canonical"]', 'link', { rel: 'canonical' }).setAttribute('href', `${SHOP.site}${pathname}`);
    }
  }, [title, description, hidden, pathname]);
}
