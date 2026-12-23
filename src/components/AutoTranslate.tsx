'use client';

import { useEffect, useState } from 'react';
import { useLang, type Lang } from '@/lib/i18n';

type TranslationResult = { key: string; value: string };
type TranslationOutcome = { value: string; success: boolean };
type PendingTranslation = {
  key: string;
  text: string;
  targetLang: Lang;
  resolve: (result: TranslationOutcome) => void;
};

const inFlightTranslations = new Map<string, Promise<TranslationOutcome>>();
const queuedTranslations = new Map<string, PendingTranslation>();
const CACHE_PREFIX = 'al_tr_v3';
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function hashText(text: string): string {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36) + '-' + text.length.toString(36);
}

function getCacheKey(targetLang: Lang, text: string): string {
  return CACHE_PREFIX + ':' + targetLang + ':' + hashText(text);
}

function isRejectedTranslation(value: string): boolean {
  const upper = value.toUpperCase();
  return upper.includes('INVALID SOURCE LANGUAGE') ||
    upper.includes('MYMEMORY WARNING');
}

function readCachedTranslation(key: string): string | null {
  try {
    const value = window.localStorage.getItem(key);
    return value !== null && !isRejectedTranslation(value) ? value : null;
  } catch {
    return null;
  }
}

function writeCachedTranslation(key: string, value: string): void {
  if (isRejectedTranslation(value)) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage is optional; successful translations still display in the current view.
  }
}

function shouldTranslate(text: string): boolean {
  const trimmed = text.trim();
  return Boolean(trimmed) && !/^https?:\/\/\S+$/i.test(trimmed) && !/^@[A-Za-z0-9_]+$/.test(trimmed);
}

async function flushQueuedTranslations(): Promise<void> {
  flushTimer = null;
  const queued = Array.from(queuedTranslations.values());
  queuedTranslations.clear();
  if (queued.length === 0) return;

  const byLanguage = new Map<Lang, PendingTranslation[]>();
  for (const entry of queued) {
    const group = byLanguage.get(entry.targetLang) || [];
    group.push(entry);
    byLanguage.set(entry.targetLang, group);
  }

  await Promise.all(Array.from(byLanguage.entries()).map(async ([targetLang, entries]) => {
    for (let start = 0; start < entries.length; start += 30) {
      const batch = entries.slice(start, start + 30);
      try {
        const response = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            texts: batch.map((entry) => entry.text),
            targetLang
          })
        });

        if (!response.ok) throw new Error('Translation API returned ' + response.status);

        const payload: unknown = await response.json();
        if (payload === null || typeof payload !== 'object' || !('translations' in payload)) {
          throw new Error('Translation API returned an invalid response');
        }

        const result = payload as {
          translations: unknown;
          ok?: unknown;
          failedIndexes?: unknown;
        };
        const translations = Array.isArray(result.translations) ? result.translations : [];
        const failedIndexes = new Set(
          Array.isArray(result.failedIndexes)
            ? result.failedIndexes.filter((index): index is number => Number.isInteger(index))
            : []
        );

        batch.forEach((entry, index) => {
          const success = result.ok === true &&
            !failedIndexes.has(index) &&
            typeof translations[index] === 'string' &&
            !isRejectedTranslation(translations[index] as string);
          entry.resolve({
            value: success ? translations[index] as string : entry.text,
            success
          });
          inFlightTranslations.delete(entry.key);
        });
      } catch {
        batch.forEach((entry) => {
          entry.resolve({ value: entry.text, success: false });
          inFlightTranslations.delete(entry.key);
        });
      }
    }
  }));

  if (queuedTranslations.size > 0 && flushTimer === null) {
    flushTimer = setTimeout(() => { void flushQueuedTranslations(); }, 20);
  }
}

function queueTranslation(text: string, targetLang: Lang, key: string): Promise<TranslationOutcome> {
  const current = inFlightTranslations.get(key);
  if (current) return current;

  let resolvePromise: (result: TranslationOutcome) => void = () => undefined;
  const promise = new Promise<TranslationOutcome>((resolve) => {
    resolvePromise = resolve;
  });

  inFlightTranslations.set(key, promise);
  queuedTranslations.set(key, { key, text, targetLang, resolve: resolvePromise });

  if (flushTimer === null) {
    flushTimer = setTimeout(() => { void flushQueuedTranslations(); }, 20);
  }

  return promise;
}

export function useTranslatedText(sourceText: string | null | undefined): string {
  const text = sourceText ?? '';
  const { lang } = useLang();
  const targetLang: Lang = lang;
  const cacheKey = getCacheKey(targetLang, text);
  const [result, setResult] = useState<TranslationResult>({ key: '', value: '' });
  const cachedValue = shouldTranslate(text) ? readCachedTranslation(cacheKey) : null;
  const visibleText = result.key === cacheKey ? result.value : cachedValue ?? text;

  useEffect(() => {
    if (!shouldTranslate(text)) return;

    if (readCachedTranslation(cacheKey) !== null) return;

    let active = true;
    const pending = queueTranslation(text, targetLang, cacheKey);

    void pending.then((outcome) => {
      if (outcome.success) writeCachedTranslation(cacheKey, outcome.value);
      if (active) {
        setResult({
          key: cacheKey,
          value: outcome.success ? outcome.value : text
        });
      }
    });

    return () => {
      active = false;
    };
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
