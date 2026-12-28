import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next, useTranslation } from 'react-i18next';
import { SHOP } from '../data/shop';
import { formatDA } from '../lib/format';
import type { Lang } from '../data/types';
import ar from './ar';
import en from './en';
import fr from './fr';

export const LANGS: Lang[] = ['fr', 'en', 'ar'];

function applyToDocument(lng: string) {
  const lang = LANGS.includes(lng as Lang) ? lng : 'fr';
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { fr: { translation: fr }, en: { translation: en }, ar: { translation: ar } },
    fallbackLng: 'fr',
    supportedLngs: LANGS,
    interpolation: { escapeValue: false },
    detection: { order: ['querystring', 'localStorage'], lookupQuerystring: 'lang', lookupLocalStorage: 'mn-lang', caches: ['localStorage'] },
    returnNull: false,
  });

applyToDocument(i18n.resolvedLanguage ?? 'fr');
i18n.on('languageChanged', applyToDocument);

export function useLang(): Lang {
  const { i18n: inst } = useTranslation();
  const l = inst.resolvedLanguage as Lang;
  return LANGS.includes(l) ? l : 'fr';
}

export const deliveryRange = (lang: Lang) => ({ min: formatDA(SHOP.delivery.min, lang), max: formatDA(SHOP.delivery.max, lang) });
