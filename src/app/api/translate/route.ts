import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 10;

const MAX_TEXTS = 30;
const MAX_TEXT_LENGTH = 5000;
const MAX_TOTAL_LENGTH = 30000;
const PRIMARY_TIMEOUT_MS = 5000;
const FALLBACK_TIMEOUT_MS = 3500;
const MYMEMORY_CHUNK_LENGTH = 350;

type TargetLanguage = 'en' | 'bn' | 'hi' | 'es' | 'id' | 'pt' | 'ru';
type DetectedSourceLanguage = 'en' | 'bn' | 'hi' | 'ru';
type TranslationOutcome = { translation: string; ok: boolean };
type ProtectedValue = { token: string; value: string };

const SUPPORTED_LANGUAGES: readonly TargetLanguage[] = ['en', 'bn', 'hi', 'es', 'id', 'pt', 'ru'];

function isTargetLanguage(value: unknown): value is TargetLanguage {
  return typeof value === 'string' && SUPPORTED_LANGUAGES.includes(value as TargetLanguage);
}

function detectSourceLanguage(text: string): DetectedSourceLanguage {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0400-\u04FF]/.test(text)) return 'ru';
  return 'en';
}

function protectValues(text: string): { text: string; values: ProtectedValue[] } {
  const values: ProtectedValue[] = [];
  const protectedText = text.replace(/https?:\/\/[^\s<>"'\x60]+|@[A-Za-z0-9_]+/gi, (value) => {
    const token = 'ZXQALKEEP' + values.length + 'TOKENQXZ';
    values.push({ token, value });
    return token;
  });
  return { text: protectedText, values };
}

function restoreValues(text: string, values: ProtectedValue[]): string | null {
  let restored = text;
  for (const item of values) {
    if (!restored.includes(item.token)) return null;
    restored = restored.replaceAll(item.token, item.value);
  }
  return restored;
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => String.fromCodePoint(parseInt(code, 16)));
}

async function translateWithGooglePost(text: string, targetLang: TargetLanguage): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      client: 'gtx',
      sl: 'auto',
      tl: targetLang,
      dt: 't'
    });
    const form = new URLSearchParams({ q: text });
    const response = await fetch('https://translate.googleapis.com/translate_a/single?' + params.toString(), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
      },
      body: form.toString(),
      signal: AbortSignal.timeout(PRIMARY_TIMEOUT_MS),
      cache: 'no-store'
    });

    if (!response.ok) return null;

    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || !Array.isArray(payload[0])) return null;

    const translated = payload[0]
      .map((segment: unknown) => Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : '')
      .join('');

    return translated || null;
  } catch {
    return null;
  }
}

type MemoryChunk = { text: string; separator: string };

function splitForMyMemory(value: string): { leading: string; trailing: string; chunks: MemoryChunk[] } {
  const leading = value.match(/^\s+/)?.[0] || '';
  const trailing = value.match(/\s+$/)?.[0] || '';
  let remaining = value.slice(leading.length, value.length - trailing.length);
  const chunks: MemoryChunk[] = [];

  while (remaining.length > MYMEMORY_CHUNK_LENGTH) {
    let splitAt = remaining.lastIndexOf(' ', MYMEMORY_CHUNK_LENGTH);
    if (splitAt < MYMEMORY_CHUNK_LENGTH * 0.5) splitAt = MYMEMORY_CHUNK_LENGTH;

    const chunkText = remaining.slice(0, splitAt);
    const separator = splitAt < remaining.length
      ? (remaining.slice(splitAt).match(/^\s+/)?.[0] || '')
      : '';
    chunks.push({ text: chunkText, separator });
    remaining = remaining.slice(splitAt + separator.length);

    if (!chunkText && !separator) break;
  }

  if (remaining) chunks.push({ text: remaining, separator: '' });
  return { leading, trailing, chunks };
}

const MYMEMORY_REJECTED_MESSAGES = [
  'INVALID SOURCE LANGUAGE',
  'MYMEMORY WARNING',
  'QUERY LENGTH LIMIT',
  'PLEASE SELECT TWO DISTINCT LANGUAGES'
] as const;

function isMyMemoryErrorMessage(value: string): boolean {
  const upper = value.toUpperCase();
  return MYMEMORY_REJECTED_MESSAGES.some((message) => upper.includes(message));
}

async function translateWithMyMemory(
  text: string,
  sourceLang: DetectedSourceLanguage,
  targetLang: TargetLanguage
): Promise<string | null> {
  const query = new URLSearchParams({
    q: text,
    langpair: sourceLang + '|' + targetLang
  });

  try {
    const response = await fetch('https://api.mymemory.translated.net/get?' + query.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(FALLBACK_TIMEOUT_MS),
      cache: 'no-store'
    });
    if (!response.ok) return null;

    const payload: unknown = await response.json();
    if (payload === null || typeof payload !== 'object') return null;

    const result = payload as {
      responseStatus?: unknown;
      responseDetails?: unknown;
      responseData?: { translatedText?: unknown };
    };

    // MyMemory can return HTTP 200 with an error encoded in its JSON payload.
    if (
      result.responseStatus !== 200 ||
      typeof result.responseData?.translatedText !== 'string' ||
      (typeof result.responseDetails === 'string' && isMyMemoryErrorMessage(result.responseDetails))
    ) {
      return null;
    }

    const rawTranslation = result.responseData.translatedText;
    const translated = decodeHtmlEntities(rawTranslation);
    if (
      !translated.trim() ||
      isMyMemoryErrorMessage(rawTranslation) ||
      isMyMemoryErrorMessage(translated)
    ) {
      return null;
    }

    return translated;
  } catch {
    return null;
  }
}

async function translateFallbackLine(
  line: string,
  sourceLang: DetectedSourceLanguage,
  targetLang: TargetLanguage
): Promise<string | null> {
  const split = splitForMyMemory(line);
  if (split.chunks.length === 0) return line;

  const translatedChunks = await Promise.all(
    split.chunks.map((chunk) => translateWithMyMemory(chunk.text, sourceLang, targetLang))
  );

  if (translatedChunks.some((chunk) => chunk === null)) return null;

  return split.leading + split.chunks.map((chunk, index) =>
    (translatedChunks[index] || '') + chunk.separator
  ).join('') + split.trailing;
}

async function translateWithFallback(
  text: string,
  sourceLang: DetectedSourceLanguage,
  targetLang: TargetLanguage
): Promise<string | null> {
  // Preserve original newline separators and keep every MyMemory query short.
  const parts = text.split(/(\r\n|\r|\n)/);
  const translatedParts = await Promise.all(parts.map((part) => {
    if (part === '\r\n' || part === '\r' || part === '\n' || !part.trim()) {
      return Promise.resolve(part);
    }
    return translateFallbackLine(part, sourceLang, targetLang);
  }));

  if (translatedParts.some((part) => part === null)) return null;
  return translatedParts.join('');
}

async function translateOne(text: string, targetLang: TargetLanguage): Promise<TranslationOutcome> {
  if (
    !text.trim() ||
    /^https?:\/\/\S+$/i.test(text.trim()) ||
    /^@[A-Za-z0-9_]+$/.test(text.trim())
  ) {
    return { translation: text, ok: true };
  }

  const detectedSource = detectSourceLanguage(text);
  if (detectedSource === targetLang) {
    return { translation: text, ok: true };
  }

  const protectedContent = protectValues(text);
  if (!protectedContent.text.trim()) return { translation: text, ok: true };

  const googleTranslation = await translateWithGooglePost(protectedContent.text, targetLang);
  if (googleTranslation !== null) {
    const restored = restoreValues(googleTranslation, protectedContent.values);
    if (restored !== null) return { translation: restored, ok: true };
  }

  const fallbackTranslation = await translateWithFallback(
    protectedContent.text,
    detectedSource,
    targetLang
  );

  if (fallbackTranslation !== null) {
    const restored = restoreValues(fallbackTranslation, protectedContent.values);
    if (restored !== null) return { translation: restored, ok: true };
  }

  return { translation: text, ok: false };
}

function failedResponse(translations: string[], failedIndexes: number[], status = 200) {
  return NextResponse.json({
    translations,
    ok: translations.length === 0 || failedIndexes.length < translations.length,
    ...(failedIndexes.length > 0 ? { failedIndexes } : {})
  }, { status });
}

export async function POST(request: Request) {
  let texts: string[] = [];

  try {
    const body: unknown = await request.json();
    if (body === null || typeof body !== 'object' || !('texts' in body) || !('targetLang' in body)) {
      return NextResponse.json({ translations: [], ok: false, failedIndexes: [] }, { status: 400 });
    }

    const input = body as { texts: unknown; targetLang: unknown };
    if (!Array.isArray(input.texts) || !isTargetLanguage(input.targetLang)) {
      const safeTexts = Array.isArray(input.texts)
        ? input.texts.map((value) => typeof value === 'string' ? value : '')
        : [];
      return failedResponse(safeTexts, safeTexts.map((_value, index) => index), 400);
    }

    if (input.texts.length > MAX_TEXTS || input.texts.some((value) =>
      typeof value !== 'string' || value.length > MAX_TEXT_LENGTH
    )) {
      const safeTexts = input.texts.map((value) => typeof value === 'string' ? value : '');
      return failedResponse(safeTexts, safeTexts.map((_value, index) => index), 400);
    }

    texts = input.texts as string[];
    if (texts.reduce((total, value) => total + value.length, 0) > MAX_TOTAL_LENGTH) {
      return failedResponse(texts, texts.map((_value, index) => index), 400);
    }

    const outcomes: TranslationOutcome[] = new Array(texts.length);
    let nextIndex = 0;
    const workerCount = Math.min(6, texts.length);
    await Promise.all(Array.from({ length: workerCount }, async () => {
      while (nextIndex < texts.length) {
        const index = nextIndex++;
        outcomes[index] = await translateOne(texts[index], input.targetLang as TargetLanguage);
      }
    }));

    const translations = outcomes.map((outcome) => outcome.translation);
    const failedIndexes = outcomes
      .map((outcome, index) => outcome.ok ? -1 : index)
      .filter((index) => index >= 0);

    return failedResponse(translations, failedIndexes);
  } catch {
    return failedResponse(texts, texts.map((_value, index) => index));
  }
}
