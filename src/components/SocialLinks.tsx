'use client';

import { useLang } from '@/lib/i18n';

type SocialName = 'Telegram' | 'YouTube' | 'Facebook' | 'Threads';

const socialItems: Array<{ name: SocialName; href: string; color: string }> = [
  { name: 'Telegram', href: 'https://al-workers.online', color: '#229ED9' },
  { name: 'YouTube', href: 'https://youtube.com/@algroupmicrotaskplatforms?si=LuJd8J1hFXo374U0', color: '#FF0033' },
  { name: 'Facebook', href: 'https://www.facebook.com/profile.php?id=61597456964508', color: '#1877F2' },
  { name: 'Threads', href: 'https://www.threads.com/@algroupmicrotaskplatforms', color: 'var(--al-text)' }
];

function SocialIcon({ name, iconClass }: { name: SocialName; iconClass: string }) {
  if (name === 'Telegram') {
    return (
      <svg viewBox="0 0 24 24" className={iconClass} aria-hidden="true">
        <path fill="currentColor" d="M21.8 3.4 2.6 10.8c-1.3.5-1.3 1.2-.2 1.6l4.9 1.5 1.8 5.4c.2.6.1.8.7.8.5 0 .8-.2 1.1-.5l2.4-2.3 5 3.7c.9.5 1.5.2 1.7-.8l3.4-16c.3-1.2-.4-1.8-1.6-1.3ZM8.1 13.5 18.8 6.8c.5-.3.9-.1.6.2l-8.8 8-.3 3.5-2.2-5Z" />
      </svg>
    );
  }

  if (name === 'YouTube') {
    return (
      <svg viewBox="0 0 24 24" className={iconClass} aria-hidden="true">
        <path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8ZM9.6 15.6V8.4l6.2 3.6-6.2 3.6Z" />
      </svg>
    );
  }

  if (name === 'Facebook') {
    return (
      <svg viewBox="0 0 24 24" className={iconClass} aria-hidden="true">
        <path fill="currentColor" d="M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H7.3v3h2.8v8h3.4Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className={iconClass} aria-hidden="true">
      <path d="M18.9 8.8c-.4-3.2-2.5-5.1-5.8-5.1-3.9 0-6.5 2.6-6.5 7.5 0 4.7 2.6 7.5 6.5 7.5 3.5 0 5.7-1.9 5.7-4.8 0-2.6-1.7-4.2-4.3-4.2-1.8 0-3.1 1-3.1 2.5 0 1.3.9 2.1 2.1 2.1 2.2 0 3.6-2.4 3.6-5.2" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M15.7 12.7c2.7 0 4.3 1.3 4.3 3.5 0 2.3-1.8 4-4.8 4.7" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export default function SocialLinks({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const { t } = useLang();
  const iconClass = compact ? 'h-4 w-4' : 'h-[18px] w-[18px]';

  return (
    <section className={((compact ? 'px-0 pb-1 ' : 'px-4 pb-2 ') + className).trim()} aria-label={t('socialFollowUs')}>
      <p className={compact ? 'mb-1.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-[var(--al-muted)]' : 'mb-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[var(--al-muted)]'}>{t('socialFollowUs')}</p>
      <div className={compact ? 'flex items-center gap-1.5' : 'flex items-center gap-2'}>
        {socialItems.map((item) => (
          <a
            key={item.name}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={item.name}
            title={item.name}
            className={compact ? 'grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--al-border)] bg-[var(--al-surface-soft)] transition-colors duration-150 hover:border-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2' : 'grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] transition-colors duration-150 hover:border-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2'}
            style={{ color: item.color }}
          >
            <SocialIcon name={item.name} iconClass={iconClass} />
          </a>
        ))}
      </div>
    </section>
  );
}
