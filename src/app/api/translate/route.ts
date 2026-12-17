import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
const MAX_TEXTS = 30;
const MAX_TEXT_LENGTH = 5000;
const MAX_TOTAL_LENGTH = 30000;
const REQUEST_TIMEOUT_MS = 4000;

type TargetLanguage = 'en' | 'bn' | 'hi' | 'es' | 'id' | 'pt' | 'ru';
const SUPPORTED_LANGUAGES: readonly TargetLanguage[] = ['en', 'bn', 'hi', 'es', 'id', 'pt', 'ru'];

function isTargetLanguage(value: unknown): value is TargetLanguage {
  return typeof value === 'string' && SUPPORTED_LANGUAGES.includes(value as TargetLanguage);
}

type ProtectedValue = { token: string; value: string };

function protectValues(text: string): { text: string; values: ProtectedValue[] } {
  const values: ProtectedValue[] = [];
  const protectedText = text.replace(/https?:\/\/[^\s<>"'`]+|@[A-Za-z0-9_]+/gi, (value) => {
    const token = `ZXQALKEEP${values.length}TOKENQXZ`;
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

async function translateOne(text: string, targetLang: TargetLanguage): Promise<string> {
  if (!text.trim() || /^https?:\/\/\S+$/i.test(text.trim()) || /^@[A-Za-z0-9_]+$/.test(text.trim())) return text;
  const protectedContent = protectValues(text);
  if (!protectedContent.text.trim()) return text;

  try {
    const query = new URLSearchParams({ client: 'gtx', sl: 'auto', tl: targetLang, dt: 't', q: protectedContent.text });
    const response = await fetch(`https://translate.googleapis.com/translate_a/single?${query.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: 'no-store'
    });
    if (!response.ok) return text;
    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || !Array.isArray(payload[0])) return text;
    const translated = payload[0]
      .map((segment: unknown) => Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : '')
      .join('');
    if (!translated) return text;
    return restoreValues(translated, protectedContent.values) ?? text;
  } catch {
    return text;
  }
}

export async function POST(request: Request) {
  let texts: string[] = [];
  try {
    const body: unknown = await request.json();
    if (body === null || typeof body !== 'object' || !('texts' in body) || !('targetLang' in body)) {
      return NextResponse.json({ translations: [] }, { status: 400 });
    }
    const input = body as { texts: unknown; targetLang: unknown };
    if (!Array.isArray(input.texts) || !isTargetLanguage(input.targetLang)) {
      return NextResponse.json({ translations: [] }, { status: 400 });
    }
    const targetLang = input.targetLang;
    if (input.texts.length > MAX_TEXTS || input.texts.some((value) => typeof value !== 'string' || value.length > MAX_TEXT_LENGTH)) {
      return NextResponse.json({ translations: input.texts.map((value) => typeof value === 'string' ? value : '') }, { status: 400 });
    }
    texts = input.texts as string[];
    if (texts.reduce((total, value) => total + value.length, 0) > MAX_TOTAL_LENGTH) {
      return NextResponse.json({ translations: texts }, { status: 400 });
    }
    const translations: string[] = [];
    for (let index = 0; index < texts.length; index += 5) {
      translations.push(...await Promise.all(texts.slice(index, index + 5).map((text) => translateOne(text, targetLang))));
    }
    return NextResponse.json({ translations });
  } catch {
    return NextResponse.json({ translations: texts });
  }
}
