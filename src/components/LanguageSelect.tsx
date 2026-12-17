'use client';

import { LANGUAGES, useLang, type Lang } from '@/lib/i18n';

export default function LanguageSelect({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useLang();

  return (
    <label className={'relative flex min-w-0 items-center ' + className} title={LANGUAGES.find((item) => item.code === lang)?.label || 'English'}>
      <svg className="pointer-events-none absolute left-3 h-4 w-4 shrink-0 text-[var(--al-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
        <circle cx="12" cy="12" r="9.25" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.9 12h18.2M12 2.75c2.35 2.55 3.55 5.65 3.55 9.25s-1.2 6.7-3.55 9.25c-2.35-2.55-3.55-5.65-3.55-9.25S9.65 5.3 12 2.75Z" />
      </svg>
      <select
        value={lang}
        onChange={(event) => setLang(event.target.value as Lang)}
        aria-label={t('language')}
        className="w-full min-w-0 cursor-pointer appearance-none truncate rounded-lg border border-[var(--al-border)] bg-[var(--al-surface)] py-2 pl-9 pr-7 text-xs font-semibold text-[var(--al-text)] shadow-sm outline-none transition hover:bg-[var(--al-surface-soft)] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
      >
        {LANGUAGES.map((language) => (
          <option key={language.code} value={language.code}>
            {language.label}
          </option>
        ))}
      </select>
      <svg className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[var(--al-muted)]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="m5 7 5 5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}
