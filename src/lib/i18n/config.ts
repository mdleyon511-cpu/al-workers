export const LANGUAGES = [
  { code: 'en', label: 'English', shortCode: 'EN' },
  { code: 'bn', label: 'বাংলা', shortCode: 'BN' },
  { code: 'hi', label: 'हिन्दी', shortCode: 'HI' },
  { code: 'es', label: 'Español', shortCode: 'ES' },
  { code: 'id', label: 'Bahasa Indonesia', shortCode: 'ID' },
  { code: 'pt', label: 'Português', shortCode: 'PT' },
  { code: 'ru', label: 'Русский', shortCode: 'RU' }
] as const;

export type Lang = (typeof LANGUAGES)[number]['code'];

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && LANGUAGES.some((language) => language.code === value);
}
