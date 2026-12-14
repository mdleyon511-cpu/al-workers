'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';

function FeatureIcon({ path }: { path: string }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d={path} />
      </svg>
    </span>
  );
}

export default function Home() {
  const [checked, setChecked] = useState(false);
  const { t } = useLang();
  const router = useRouter();

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const { data, error } = await createClient().auth.getUser();
        if (error) console.error('[home] session check:', error.message);
        if (data.user) {
          router.replace('/dashboard');
          return;
        }
      } catch (error) {
        console.error('[home] session check failed:', error);
      }
      if (active) setChecked(true);
    })();

    return () => {
      active = false;
    };
  }, [router]);

  if (!checked) {
    return (
      <div className="mx-auto max-w-6xl space-y-5 py-8" aria-label={t('loading')}>
        <div className="h-72 animate-pulse rounded-3xl bg-slate-200/70 dark:bg-slate-800/70" />
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
          <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
          <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
        </div>
      </div>
    );
  }

  const capabilities = [
    {
      icon: 'M4 5h16M4 10h16M4 15h10M4 20h7',
      title: t('landingTaskToolsTitle'),
      description: t('landingTaskToolsDescription')
    },
    {
      icon: 'M12 2v20m7-16H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H5',
      title: t('landingWalletTitle'),
      description: t('landingWalletDescription')
    },
    {
      icon: 'M3 12a9 9 0 1018 0 9 9 0 00-18 0zm9-4v4l3 2',
      title: t('landingSupportTitle'),
      description: t('landingSupportDescription')
    }
  ];

  const steps = [
    { number: '01', title: t('landingStepOneTitle'), description: t('landingStepOneDescription') },
    { number: '02', title: t('landingStepTwoTitle'), description: t('landingStepTwoDescription') },
    { number: '03', title: t('landingStepThreeTitle'), description: t('landingStepThreeDescription') }
  ];

  return (
    <div className="al-enter mx-auto max-w-6xl space-y-16 pb-8 sm:space-y-20">
      <section className="al-home-hero relative overflow-hidden rounded-[28px] border p-6 shadow-sm sm:p-9 lg:p-12">
        <div className="al-home-grid-pattern" aria-hidden="true" />
        <div className="relative z-10 grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white/75 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700 shadow-sm dark:border-blue-900 dark:bg-slate-950/60 dark:text-blue-300">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" />
              {t('landingEyebrow')}
            </div>
            <h1 className="mt-6 text-[clamp(2.45rem,6vw,4.4rem)] font-extrabold leading-[1.04] tracking-[-0.055em] text-slate-950 dark:text-white">
              {t('landingTitleFirst')}{' '}
              <span className="bg-gradient-to-r from-blue-600 via-blue-600 to-cyan-500 bg-clip-text text-transparent">
                {t('landingTitleAccent')}
              </span>
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-slate-600 dark:text-slate-300 sm:text-[17px]">
              {t('landingDescription')}
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="al-control al-control-primary min-h-12 rounded-xl px-5 text-sm">
                {t('createFreeAccount')}
                <span aria-hidden="true">→</span>
              </Link>
              <Link href="/login" className="al-control min-h-12 rounded-xl px-5 text-sm">
                {t('signIn')}
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-2">
                <svg className="h-4 w-4 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m5 12 4 4L19 6" />
                </svg>
                {t('landingNoSubscription')}
              </span>
              <span className="inline-flex items-center gap-2">
                <svg className="h-4 w-4 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m5 12 4 4L19 6" />
                </svg>
                {t('landingOneAccount')}
              </span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[490px]">
            <div className="absolute -inset-5 rounded-[34px] bg-gradient-to-br from-blue-500/15 via-cyan-400/10 to-transparent blur-2xl" aria-hidden="true" />
            <div className="al-home-preview relative rounded-2xl border p-4 shadow-xl sm:p-5">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--al-border)] pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h10M4 18h7" />
                    </svg>
                  </span>
                  <div>
                    <p className="text-sm font-extrabold">{t('landingPreviewWorkspace')}</p>
                    <p className="text-[11px] text-[var(--al-muted)]">{t('landingPreviewCaption')}</p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {t('landingPreviewLabel')}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-blue-50 p-3 dark:bg-blue-950/50">
                  <p className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">{t('landingPreviewTasks')}</p>
                  <div className="mt-2 flex items-end gap-1.5">
                    <span className="text-2xl font-extrabold text-slate-900 dark:text-white">—</span>
                    <span className="pb-1 text-[10px] text-slate-500 dark:text-slate-400">{t('landingPreviewLiveData')}</span>
                  </div>
                </div>
                <div className="rounded-xl bg-cyan-50 p-3 dark:bg-cyan-950/40">
                  <p className="text-[10px] font-semibold text-cyan-800 dark:text-cyan-300">{t('landingPreviewWallet')}</p>
                  <div className="mt-2 flex items-end gap-1.5">
                    <span className="text-2xl font-extrabold text-slate-900 dark:text-white">USDT</span>
                    <span className="pb-1 text-[10px] text-slate-500 dark:text-slate-400">{t('landingPreviewWalletCaption')}</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between">
                <p className="text-xs font-extrabold">{t('landingPreviewExamples')}</p>
                <span className="text-[10px] font-medium text-[var(--al-muted)]">{t('landingPreviewSample')}</span>
              </div>
              <div className="mt-3 space-y-2.5">
                {[
                  { color: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300', icon: '▶', title: t('landingSampleOne'), meta: t('landingSampleOneMeta') },
                  { color: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300', icon: '↗', title: t('landingSampleTwo'), meta: t('landingSampleTwoMeta') },
                  { color: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300', icon: '◎', title: t('landingSampleThree'), meta: t('landingSampleThreeMeta') }
                ].map((item) => (
                  <div key={item.title} className="flex items-center gap-3 rounded-xl border border-[var(--al-border)] p-3">
                    <span className={'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold ' + item.color}>{item.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">{item.title}</p>
                      <p className="mt-1 text-[10px] text-[var(--al-muted)]">{item.meta}</p>
                    </div>
                    <span className="text-[10px] font-semibold text-[var(--al-muted)]">→</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-center text-[10px] leading-relaxed text-[var(--al-muted)]">
                {t('landingPreviewDisclaimer')}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-6">
        <div className="max-w-2xl">
          <p className="al-page-eyebrow">{t('landingForEveryoneEyebrow')}</p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('landingForEveryoneTitle')}</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--al-muted)]">{t('landingForEveryoneDescription')}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <article className="al-card p-5 sm:p-6">
            <FeatureIcon path="M4 19V5m0 14h16M8 15l3-4 3 2 5-7" />
            <h3 className="mt-4 text-lg font-extrabold">{t('landingWorkerTitle')}</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--al-muted)]">{t('landingWorkerDescription')}</p>
            <Link href="/signup" className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-blue-600 transition hover:gap-3 dark:text-blue-400">
              {t('landingStartAsWorker')} <span aria-hidden="true">→</span>
            </Link>
          </article>
          <article className="al-card p-5 sm:p-6">
            <FeatureIcon path="M3 7h18M5 7V5a2 2 0 012-2h10a2 2 0 012 2v2m-14 0v12h14V7m-10 5h6m-6 4h4" />
            <h3 className="mt-4 text-lg font-extrabold">{t('landingAdvertiserTitle')}</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--al-muted)]">{t('landingAdvertiserDescription')}</p>
            <Link href="/signup" className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-blue-600 transition hover:gap-3 dark:text-blue-400">
              {t('landingStartAsAdvertiser')} <span aria-hidden="true">→</span>
            </Link>
          </article>
        </div>
      </section>

      <section className="space-y-6">
        <div className="max-w-2xl">
          <p className="al-page-eyebrow">{t('landingHowEyebrow')}</p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('landingHowTitle')}</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--al-muted)]">{t('landingHowDescription')}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {steps.map((step) => (
            <article key={step.number} className="al-card p-5">
              <span className="text-xs font-extrabold tracking-[0.16em] text-blue-600 dark:text-blue-400">{step.number}</span>
              <h3 className="mt-4 text-base font-extrabold">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--al-muted)]">{step.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-6">
        <div className="max-w-2xl">
          <p className="al-page-eyebrow">{t('landingToolsEyebrow')}</p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('landingToolsTitle')}</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {capabilities.map((item) => (
            <article key={item.title} className="al-card flex gap-4 p-5">
              <FeatureIcon path={item.icon} />
              <div>
                <h3 className="text-sm font-extrabold">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-6 text-[var(--al-muted)]">{item.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="al-home-cta overflow-hidden rounded-[24px] p-6 text-white sm:p-9">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t('landingCtaTitle')}</h2>
            <p className="mt-3 text-sm leading-6 text-blue-100/85">{t('landingCtaDescription')}</p>
          </div>
          <Link href="/signup" className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-blue-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-blue-50">
            {t('createFreeAccount')} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
