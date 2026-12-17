'use client';

import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import dictionaries from './i18n/dictionaries';
import { LANGUAGES, isLang, type Lang } from './i18n/config';

export { LANGUAGES };
export type { Lang };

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

  const t = (key: string) => dictionaries[lang]?.[key] ?? dictionaries.en[key] ?? key;
  return <LangCtx.Provider value={{ lang, setLang, t }}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);
