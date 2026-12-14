'use client';

import Link from 'next/link';
import { useLang } from '@/lib/i18n';

type AuthLayoutProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
};

export default function AuthLayout({
  eyebrow,
  title,
  description,
  children,
  footer
}: AuthLayoutProps) {
  const { t } = useLang();

  return (
    <div className="mx-auto grid min-h-[min(760px,calc(100vh-190px))] w-full max-w-6xl items-center gap-6 py-4 lg:grid-cols-[1fr_0.9fr] lg:gap-10">
      <aside className="al-auth-showcase relative hidden min-h-[570px] flex-col justify-between overflow-hidden rounded-[28px] p-8 text-white shadow-xl lg:flex xl:p-10">
        <div className="al-auth-orbit al-auth-orbit-one" aria-hidden="true" />
        <div className="al-auth-orbit al-auth-orbit-two" aria-hidden="true" />

        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" className="h-11 w-11 rounded-xl bg-white/10 p-1" />
            <span className="text-lg font-extrabold tracking-tight">AL Workers</span>
          </Link>
        </div>

        <div className="relative z-10 max-w-md">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-200">
            {t('authPanelEyebrow')}
          </p>
          <h2 className="mt-4 text-4xl font-extrabold leading-[1.13] tracking-tight xl:text-[42px]">
            {t('authPanelTitle')}
          </h2>
          <p className="mt-5 max-w-sm text-sm leading-7 text-blue-100/85">
            {t('authPanelDescription')}
          </p>

          <div className="mt-8 space-y-3">
            {[
              t('authPanelPoint1'),
              t('authPanelPoint2'),
              t('authPanelPoint3')
            ].map((point) => (
              <div key={point} className="flex items-start gap-3 text-sm font-medium text-white/90">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] text-cyan-100">
                  ✓
                </span>
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-5 text-[11px] text-blue-100/75">
          <span>AL Workers</span>
          <span>{t('authPanelTagline')}</span>
        </div>
      </aside>

      <section className="al-auth-card al-enter mx-auto w-full max-w-[520px] rounded-[24px] border p-5 shadow-sm sm:p-8">
        <div className="mb-7">
          <Link href="/" className="mb-6 inline-flex items-center gap-2 lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" className="h-9 w-9 rounded-lg" />
            <span className="text-base font-extrabold tracking-tight">AL Workers</span>
          </Link>
          <p className="al-page-eyebrow">{eyebrow}</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-[28px]">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-[var(--al-muted)]">{description}</p>
        </div>

        {children}

        {footer && (
          <div className="mt-6 border-t border-[var(--al-border)] pt-5 text-center text-sm text-[var(--al-muted)]">
            {footer}
          </div>
        )}
      </section>
    </div>
  );
}
