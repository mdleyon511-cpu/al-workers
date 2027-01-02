'use client';

import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import en from './i18n/dictionaries/en';
import bn from './i18n/dictionaries/bn';
import pt from './locales/pt';
import ru from './locales/ru';
import hi from './locales/hi';
import es from './locales/es';
import id from './locales/id';
import { LANGUAGES, isLang, type Lang } from './i18n/config';

export { LANGUAGES };
export type { Lang };

export const INTL_LOCALES: Record<Lang, string> = {
  en: 'en-US', bn: 'bn-BD', hi: 'hi-IN', es: 'es-ES', id: 'id-ID', pt: 'pt-BR', ru: 'ru-RU'
};

const dictionaries: Record<Lang, Partial<typeof en>> = { en, bn, hi, es, id, pt, ru };

type LanguageContextValue = {
  lang: Lang;
  setLang: (language: Lang) => void;
  t: (key: string) => string;
};

const LangCtx = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  t: (key) => key
});

const LANGUAGE_COOKIE = 'al_language';
const LANGUAGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function readLanguageCookie(): Lang | null {
  try {
    const cookie = document.cookie.split('; ')
      .find((entry) => entry.startsWith(LANGUAGE_COOKIE + '='));
    if (!cookie) return null;
    const value = decodeURIComponent(cookie.slice(LANGUAGE_COOKIE.length + 1));
    return isLang(value) ? value : null;
  } catch {
    return null;
  }
}

function persistLanguage(language: Lang): void {
  try {
    document.cookie = LANGUAGE_COOKIE + '=' + encodeURIComponent(language) +
      '; path=/; max-age=' + LANGUAGE_COOKIE_MAX_AGE + '; samesite=lax';
  } catch (error) {
    console.warn('[i18n] could not save language cookie:', error);
  }
  try {
    window.localStorage.setItem('lang', language);
  } catch (error) {
    console.warn('[i18n] could not save language preference:', error);
  }
}

function getSavedLanguage(): Lang {
  const cookieLanguage = readLanguageCookie();
  if (cookieLanguage) return cookieLanguage;
  try {
    const saved = window.localStorage.getItem('lang');
    return isLang(saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

function subscribeToLanguage(onStoreChange: () => void) {
  window.addEventListener('storage', onStoreChange);
  window.addEventListener('al-language-change', onStoreChange);
  return () => {
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener('al-language-change', onStoreChange);
  };
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const lang = useSyncExternalStore(subscribeToLanguage, getSavedLanguage, () => 'en' as Lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    // Migrate existing localStorage-only preferences to the persistent cookie.
    if (!readLanguageCookie()) {
      try {
        document.cookie = LANGUAGE_COOKIE + '=' + encodeURIComponent(lang) +
          '; path=/; max-age=' + LANGUAGE_COOKIE_MAX_AGE + '; samesite=lax';
      } catch {
        // localStorage remains the fallback if cookies are unavailable.
      }
    }
  }, [lang]);

  function setLang(nextLanguage: Lang) {
    if (!isLang(nextLanguage)) return;
    persistLanguage(nextLanguage);
    document.documentElement.lang = nextLanguage;
    window.dispatchEvent(new Event('al-language-change'));
  }

  const t = (key: string) => {
    const typedKey = key as keyof typeof en;
    return dictionaries[lang]?.[typedKey] ?? en[typedKey] ?? key;
  };

  return <LangCtx.Provider value={{ lang, setLang, t }}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);
