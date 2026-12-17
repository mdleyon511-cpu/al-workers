'use client';

import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import en from './i18n/dictionaries/en';
import bn from './i18n/dictionaries/bn';
import pt from './i18n/dictionaries/pt';
import ru from './i18n/dictionaries/ru';
import hi from './locales/hi';
import es from './locales/es';
import id from './locales/id';
import { LANGUAGES, isLang, type Lang } from './i18n/config';

export { LANGUAGES };
export type { Lang };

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

function getSavedLanguage(): Lang {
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
  }, [lang]);

  function setLang(nextLanguage: Lang) {
    if (!isLang(nextLanguage)) return;
    try {
      window.localStorage.setItem('lang', nextLanguage);
    } catch (error) {
      console.warn('[i18n] could not save language preference:', error);
    }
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
