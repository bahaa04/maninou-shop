import type { Lang, Localized } from '../data/types';

const group = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const NBSP = '\u00a0';

const formatNumber = (n: number) => group.format(Math.round(n)).replace(/\s/g, NBSP);

const currency = (lang: Lang) => (lang === 'ar' ? 'د.ج' : lang === 'en' ? 'DZD' : 'DA');

export const formatDA = (amount: number, lang: Lang) => `${formatNumber(amount)}${NBSP}${currency(lang)}`;

export function formatDate(iso: string, lang: Lang, withTime = true) {
  const locale = lang === 'ar' ? 'ar-DZ-u-nu-latn' : lang === 'en' ? 'en-GB' : 'fr-FR';
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(new Date(iso));
}

export const pick = (text: Localized | undefined, lang: Lang) => (text ? (text[lang] || text.fr || '').trim() : '');

export function formatPhone(p: string) {
  const d = p.replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 4)} ${d.slice(4, 6)} ${d.slice(6, 8)} ${d.slice(8)}` : p;
}

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064b-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .toLowerCase()
    .trim();

export const cn = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

export const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('')}`;
