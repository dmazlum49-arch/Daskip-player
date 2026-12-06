// 17 interface languages, dictionaries 1:1 from the DASKIP web app (src/lib/i18n).
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import ar from './dict/ar';
import bs from './dict/bs';
import ckb from './dict/ckb';
import de from './dict/de';
import en from './dict/en';
import es from './dict/es';
import fr from './dict/fr';
import hr from './dict/hr';
import it from './dict/it';
import ku from './dict/ku';
import nl from './dict/nl';
import pl from './dict/pl';
import pt from './dict/pt';
import ru from './dict/ru';
import sq from './dict/sq';
import sr from './dict/sr';
import tr from './dict/tr';
import { EXTRA } from './extra';

export const LANGUAGES = [
  { code: 'en', name: 'English', flag: '🇬🇧', dir: 'ltr' },
  { code: 'de', name: 'Deutsch', flag: '🇩🇪', dir: 'ltr' },
  { code: 'ku', name: 'Kurdî (Kurmancî)', flag: '☀️', dir: 'ltr' },
  { code: 'ckb', name: 'کوردی (سۆرانی)', flag: '☀️', dir: 'rtl' },
  { code: 'tr', name: 'Türkçe', flag: '🇹🇷', dir: 'ltr' },
  { code: 'ar', name: 'العربية', flag: '🇸🇦', dir: 'rtl' },
  { code: 'fr', name: 'Français', flag: '🇫🇷', dir: 'ltr' },
  { code: 'es', name: 'Español', flag: '🇪🇸', dir: 'ltr' },
  { code: 'it', name: 'Italiano', flag: '🇮🇹', dir: 'ltr' },
  { code: 'pt', name: 'Português', flag: '🇵🇹', dir: 'ltr' },
  { code: 'nl', name: 'Nederlands', flag: '🇳🇱', dir: 'ltr' },
  { code: 'pl', name: 'Polski', flag: '🇵🇱', dir: 'ltr' },
  { code: 'ru', name: 'Русский', flag: '🇷🇺', dir: 'ltr' },
  { code: 'sq', name: 'Shqip', flag: '🇦🇱', dir: 'ltr' },
  { code: 'hr', name: 'Hrvatski', flag: '🇭🇷', dir: 'ltr' },
  { code: 'sr', name: 'Српски', flag: '🇷🇸', dir: 'ltr' },
  { code: 'bs', name: 'Bosanski', flag: '🇧🇦', dir: 'ltr' },
] as const;

export type Lang = (typeof LANGUAGES)[number]['code'];

const DICTS: Record<string, Record<string, string>> = { de, en, tr, ku, ckb, ar, fr, es, it, pt, nl, pl, ru, sq, hr, sr, bs };

const LOCALES: Record<string, string> = {
  de: 'de-AT', en: 'en-GB', tr: 'tr-TR', ku: 'ku', ckb: 'ckb', ar: 'ar', fr: 'fr-FR',
  es: 'es-ES', it: 'it-IT', pt: 'pt-PT', nl: 'nl-NL', pl: 'pl-PL', ru: 'ru-RU',
  sq: 'sq-AL', hr: 'hr-HR', sr: 'sr-RS', bs: 'bs-BA',
};

export const localeOf = (code: string) => LOCALES[code] || 'en-GB';
const STORAGE_KEY = 'daskip.lang.v1';

function detect(): Lang {
  let locale = '';
  try {
    locale = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
  } catch {}
  if (locale.startsWith('ckb')) return 'ckb';
  if (locale.startsWith('ku')) return 'ku';
  const base = locale.split('-')[0];
  return (DICTS[base] ? base : 'de') as Lang;
}

export function translate(lang: string, key: string, vars?: Record<string, string | number>): string {
  const raw =
    DICTS[lang]?.[key] ?? EXTRA[lang]?.[key] ?? (lang === 'de' ? undefined : DICTS.en[key] ?? EXTRA.en?.[key]) ?? DICTS.de[key] ?? EXTRA.de[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_m, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

type I18n = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  locale: string;
  fmt: (n: number) => string;
};

const Ctx = createContext<I18n>({
  lang: 'de',
  setLang: () => {},
  t: (k, v) => translate('de', k, v),
  locale: 'de-AT',
  fmt: (n) => n.toLocaleString('de-AT'),
});

/** Current language for code outside React (plot translation etc.) */
export let currentLang: Lang = 'de';

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detect());
  currentLang = lang;
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => {
        if (v && DICTS[v]) setLangState(v as Lang);
      })
      .catch(() => {});
  }, []);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    AsyncStorage.setItem(STORAGE_KEY, l).catch(() => {});
  }, []);
  const value = useMemo<I18n>(() => {
    const locale = localeOf(lang);
    return { lang, setLang, t: (k, v) => translate(lang, k, v), locale, fmt: (n) => n.toLocaleString(locale) };
  }, [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
