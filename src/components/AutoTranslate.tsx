'use client';

import { useEffect, useState } from 'react';
import { useLang } from '@/lib/i18n';

type TranslationResult = { key: string; value: string };
const inFlightTranslations = new Map<string, Promise<string>>();
const CACHE_PREFIX = 'al-workers-auto-translation-v1';

function hashText(text: string): string {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36) + '-' + text.length.toString(36);
}

function getCacheKey(targetLang: string, text: string): string {
  return `${CACHE_PREFIX}:${targetLang}:${hashText(text)}`;
}

function readCachedTranslation(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function writeCachedTranslation(key: string, value: string): void {
  try { window.localStorage.setItem(key, value); } catch { /* Storage is optional. */ }
}

async function requestTranslation(text: string, targetLang: 'en' | 'bn'): Promise<string> {
  try {
    const response = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: [text], targetLang })
    });
    if (!response.ok) return text;
    const payload: unknown = await response.json();
    if (payload === null || typeof payload !== 'object' || !('translations' in payload)) return text;
    const translations = payload.translations;
    return Array.isArray(translations) && typeof translations[0] === 'string' ? translations[0] : text;
  } catch {
    return text;
  }
}

function shouldTranslate(text: string): boolean {
  const trimmed = text.trim();
  return Boolean(trimmed) && !/^https?:\/\/\S+$/i.test(trimmed) && !/^@[A-Za-z0-9_]+$/.test(trimmed);
}

export function useTranslatedText(sourceText: string | null | undefined): string {
  const text = sourceText ?? '';
  const { lang } = useLang();
  const targetLang = lang === 'bn' ? 'bn' : 'en';
  const cacheKey = getCacheKey(targetLang, text);
  const [result, setResult] = useState<TranslationResult>({ key: '', value: '' });
  const cachedValue = shouldTranslate(text) ? readCachedTranslation(cacheKey) : null;
  const visibleText = result.key === cacheKey ? result.value : cachedValue ?? text;

  useEffect(() => {
    if (!shouldTranslate(text) || readCachedTranslation(cacheKey) !== null) return;
    let active = true;
    let pending = inFlightTranslations.get(cacheKey);
    if (!pending) {
      pending = requestTranslation(text, targetLang);
      inFlightTranslations.set(cacheKey, pending);
      void pending.then(
        (value) => {
          if (value !== text) writeCachedTranslation(cacheKey, value);
          inFlightTranslations.delete(cacheKey);
        },
        () => inFlightTranslations.delete(cacheKey)
      );
    }
    void pending.then((value) => {
      if (active) setResult({ key: cacheKey, value });
    });
    return () => { active = false; };
  }, [cacheKey, targetLang, text]);

  return visibleText;
}

export default function AutoTranslate({ text, className }: { text: string | null | undefined; className?: string }) {
  const translatedText = useTranslatedText(text);
  const isTranslated = translatedText !== (text ?? '');
  return (
    <span className={[className, isTranslated ? 'al-auto-translate-in' : ''].filter(Boolean).join(' ')}>
      {translatedText}
    </span>
  );
}
