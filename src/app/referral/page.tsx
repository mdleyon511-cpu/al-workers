'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang, INTL_LOCALES, type Lang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile } from '@/lib/profile';

type ReferralProfile = { id: string; referral_code: string };
type ReferredUser = { username: string; created_at: string };
type Earning = { id: string; source_type: 'task' | 'deposit'; source_label: string; masked_user: string; source_amount: number | string; amount: number | string; status: string; created_at: string };
type IconName = 'gift' | 'share' | 'users' | 'coins' | 'user-plus' | 'wallet' | 'shield' | 'calendar' | 'check' | 'copy' | 'sparkles' | 'info';

const REFERRAL_SIGNUP_URL = 'https://al-workers.online/signup?ref=';

function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  const common = {
    className, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };
  switch (name) {
    case 'gift': return <svg {...common}><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18M12 8H7.5a2.5 2.5 0 1 1 2.5-2.5V8Zm0 0h4.5a2.5 2.5 0 1 0-2.5-2.5V8Z" /></svg>;
    case 'share': return <svg {...common}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.7 10.7 6.6-4.4m-6.6 7 6.6 4.4" /></svg>;
    case 'users': return <svg {...common}><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case 'coins': return <svg {...common}><circle cx="8" cy="8" r="5" /><path d="M3 8v4a5 5 0 0 0 9.5 2M8 5v6m-2-4h4" /><path d="M16 13a5 5 0 1 0 5 5 5 5 0 0 0-5-5Zm0 2v6m-2-4h4" /></svg>;
    case 'user-plus': return <svg {...common}><path d="M15 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6m-3-3h6" /></svg>;
    case 'wallet': return <svg {...common}><path d="M20 8V5a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h15v11H5a3 3 0 0 1-3-3V6" /><path d="M20 12h-4a2 2 0 0 0 0 4h4v-4Z" /><path d="M16 14h.01" /></svg>;
    case 'shield': return <svg {...common}><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></svg>;
    case 'calendar': return <svg {...common}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>;
    case 'check': return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>;
    case 'copy': return <svg {...common}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></svg>;
    case 'sparkles': return <svg {...common}><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" /><path d="m19 14 1.1 3.1L23 18l-2.9.9L19 22l-.9-3.1L15 18l3.1-.9L19 14Z" /></svg>;
    case 'info': return <svg {...common}><circle cx="12" cy="12" r="10" /><path d="M12 11v5m0-8h.01" /></svg>;
  }
}

function initials(username: string) {
  return username.trim().slice(0, 2).toUpperCase() || '?';
}

function formatJoinDate(value: string, language: Lang) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(INTL_LOCALES[language], { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function Referral() {
  const [profile, setProfile] = useState<ReferralProfile | null>(null);
  const [referred, setReferred] = useState<ReferredUser[]>([]);
  const [earnings, setEarnings] = useState<Earning[]>([]);
  const [rates, setRates] = useState({ task: '3', deposit: '5', cap: '5' });
  const [codeCopied, setCodeCopied] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [error, setError] = useState('');
  const { t, lang } = useLang();

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const p = await ensureProfile(supabase, user);
        if (!p) throw new Error('Profile could not be loaded. Run supabase/migration-3-fix.sql in the Supabase SQL Editor, then refresh.');
        setProfile(p as ReferralProfile);
        const [refs, history, config] = await Promise.all([
          supabase.rpc('get_my_referrals'),
          supabase.rpc('get_my_referral_earnings'),
          supabase.from('settings').select('key, value').in('key', ['referral_task_percent', 'referral_deposit_percent', 'referral_deposit_cap'])
        ]);
        if (refs.error) throw refs.error;
        if (history.error) throw history.error;
        setReferred((refs.data || []) as ReferredUser[]);
        setEarnings((history.data || []) as Earning[]);
        const value = (key: string, fallback: string) => config.data?.find((row) => row.key === key)?.value || fallback;
        setRates({ task: value('referral_task_percent', '3'), deposit: value('referral_deposit_percent', '5'), cap: value('referral_deposit_cap', '5') });
      } catch (e: unknown) {
        console.error('[referral]', e);
        setError(e instanceof Error ? e.message : t('referralGenericError'));
      }
    })();
  }, []);

  const link = profile?.referral_code ? REFERRAL_SIGNUP_URL + encodeURIComponent(profile.referral_code) : '';
  const sumOf = (items: Earning[]) => items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalBonus = sumOf(earnings);
  const taskTotal = sumOf(earnings.filter((item) => item.source_type === 'task'));
  const depositTotal = sumOf(earnings.filter((item) => item.source_type === 'deposit'));
  const tr = (key: string) => t(key).replace('{task}', rates.task).replace('{deposit}', rates.deposit).replace('{cap}', rates.cap);
  const money = (value: number | string) => '$' + Number(value).toLocaleString(INTL_LOCALES[lang], { minimumFractionDigits: 2, maximumFractionDigits: 6 });

  async function copyCode() {
    try {
      await writeClipboard(profile?.referral_code || '');
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      setCopyFailed(true);
    }
  }

  async function writeClipboard(text: string) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const didCopy = document.execCommand('copy');
    input.remove();
    if (!didCopy) throw new Error('Clipboard is unavailable');
  }

  async function copyReferralLink() {
    if (!link) return;
    try {
      await writeClipboard(link);
      setCopyFailed(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyFailed(true);
      setCopied(false);
    }
  }

  async function shareReferralLink() {
    if (!link) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t('referralProgramTitle'), text: t('referralShareMessage'), url: link });
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
      }
    }
    await copyReferralLink();
  }

  if (error) {
    return (
      <div className="al-enter mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-rose-50 p-6 dark:border-rose-900/60 dark:bg-rose-950/35">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-300"><Icon name="info" /></span>
          <h2 className="text-lg font-bold text-rose-800 dark:text-rose-200">{t('referralLoadError')}</h2>
        </div>
        <p className="mt-3 text-sm leading-6 text-rose-700 dark:text-rose-300">{error}</p>
        <button type="button" onClick={() => location.reload()} className="mt-5 inline-flex min-h-10 items-center rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-700">{t('retry')}</button>
      </div>
    );
  }

  if (!profile) return <SkeletonPage />;

  const formattedTotal = money(totalBonus).slice(1);
  const numberLocale = INTL_LOCALES[lang];
  const steps: { icon: IconName; title: string; description: string; tone: string }[] = [
    { icon: 'share', title: t('referralStepOneTitle'), description: t('referralStepOneDescription'), tone: 'cyan' },
    { icon: 'user-plus', title: t('referralStepTwoTitle'), description: tr('referralStepTwoDescription'), tone: 'violet' },
    { icon: 'wallet', title: tr('referralStepThreeTitle'), description: tr('referralStepThreeDescription'), tone: 'emerald' },
  ];
  const rules: { icon: IconName; title: string; description: string; tone: string }[] = [
    { icon: 'gift', title: t('referralRuleOneTitle'), description: tr('referralRuleOneDescription'), tone: 'emerald' },
    { icon: 'users', title: t('referralRuleTwoTitle'), description: t('referralRuleTwoDescription'), tone: 'blue' },
    { icon: 'shield', title: t('referralRuleThreeTitle'), description: t('referralRuleThreeDescription'), tone: 'rose' },
  ];

  return (
    <div className="al-enter mx-auto max-w-7xl space-y-6 pb-8">
      <section className="al-ambient-hero rounded-[28px] p-5 text-white sm:p-7 xl:p-8">
        <div className="grid gap-7 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)] xl:items-stretch">
          <div className="flex min-w-0 flex-col">
            <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-100/90">
              <Icon name="gift" className="h-4 w-4" />{t('referralProgramEyebrow')}
            </div>
            <h1 className="mt-3 max-w-2xl text-3xl font-black leading-tight tracking-tight sm:text-4xl">{tr('referralProgramTitle')}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100/85 sm:text-base">{tr('referralProgramDescription')}</p>

            <div className="mt-6 rounded-2xl border border-white/15 bg-slate-950/25 p-3.5 shadow-inner backdrop-blur-xl sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="referral-link" className="text-xs font-bold uppercase tracking-wide text-cyan-100/90">{t('referralLinkLabel')}</label>
                <button type="button" onClick={copyCode} aria-label={t('refCopyCode')} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-blue-100 hover:bg-white/20">
                  {profile.referral_code}<Icon name={codeCopied ? 'check' : 'copy'} className="h-3 w-3" />
                </button>
              </div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input id="referral-link" aria-label={t('referralLinkLabel')} readOnly value={link}
                  className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/10 px-3 font-mono text-[11px] text-white outline-none selection:bg-cyan-300/30 sm:text-xs" />
                <button type="button" onClick={copyReferralLink}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-extrabold text-slate-900 shadow-lg shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-cyan-50 active:translate-y-0">
                  <Icon name={copied ? 'check' : 'copy'} className="h-4 w-4" />
                  {copied ? t('referralCopiedFeedback') : t('referralCopyLink')}
                </button>
              </div>
              <div className="mt-2 flex min-h-5 flex-wrap items-center justify-between gap-2">
                <p aria-live="polite" className="text-[11px] text-blue-100/75">
                  {copyFailed ? t('copyFailed') : copied ? t('referralCopiedFeedback') : tr('referralBonusPerSignup')}
                </p>
                <button type="button" onClick={shareReferralLink}
                  className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-cyan-200/30 bg-cyan-300/10 px-3 py-1.5 text-xs font-bold text-cyan-50 transition hover:border-cyan-100/60 hover:bg-cyan-300/20">
                  <Icon name="share" className="h-3.5 w-3.5" />{t('referralShareLink')}
                </button>
              </div>
            </div>

            <ul className="mt-4 space-y-1.5 text-sm font-bold text-cyan-50">
              <li>✓ {tr('refEarnTask')}</li>
              <li>✓ {tr('refEarnDeposit')}</li>
            </ul>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="al-glass-stat rounded-2xl p-3.5 sm:p-4" data-tone="cyan">
                <div className="flex items-center gap-2 text-cyan-100"><Icon name="users" className="h-4 w-4" /><span className="text-[10px] font-extrabold uppercase tracking-wide sm:text-[11px]">{t('referralInvitedFriends')}</span></div>
                <p className="mt-2 text-2xl font-black tabular-nums sm:text-3xl">{referred.length.toLocaleString(numberLocale)}</p>
              </div>
              <div className="al-glass-stat rounded-2xl p-3.5 sm:p-4" data-tone="violet">
                <div className="flex items-center gap-2 text-violet-100"><Icon name="coins" className="h-4 w-4" /><span className="text-[10px] font-extrabold uppercase tracking-wide sm:text-[11px]">{t('refTotalCommission')}</span></div>
                <p className="mt-2 text-2xl font-black tabular-nums sm:text-3xl">{'$' + formattedTotal}</p>
                <p className="mt-0.5 text-[10px] font-semibold text-blue-100/75">USDT</p>
              </div>
            </div>
          </div>

          <aside className="rounded-2xl border border-white/15 bg-slate-950/25 p-5 shadow-inner backdrop-blur-xl sm:p-6">
            <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-100/80"><Icon name="sparkles" className="h-4 w-4" />{t('referralHowItWorks')}</div>
            <div className="mt-5 space-y-5">
              {steps.map((step, index) => (
                <div key={step.title} className="relative flex gap-3.5">
                  {index < steps.length - 1 && <span aria-hidden="true" className="absolute left-[17px] top-10 h-[calc(100%+1.25rem)] w-px bg-gradient-to-b from-white/30 to-white/5" />}
                  <span className={'relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 shadow-inner ' + (step.tone === 'cyan' ? 'text-cyan-200' : step.tone === 'violet' ? 'text-violet-200' : 'text-emerald-200')}>
                    <Icon name={step.icon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 pt-0.5"><p className="text-sm font-extrabold text-white">{step.title}</p><p className="mt-1 text-xs leading-5 text-blue-100/75">{step.description}</p></div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-tight">{t('refHistory')}</h2>
        <div className="grid grid-cols-2 gap-2">
          {([['refTaskEarnings', taskTotal], ['refDepositEarnings', depositTotal]] as const).map(([key, value]) => (
            <div key={key} className="al-card p-3 sm:p-4">
              <p className="text-[10px] font-bold text-[var(--al-muted)]">{tr(key)}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">{money(value)} <span className="text-[10px]">USDT</span></p>
            </div>
          ))}
        </div>
        {earnings.length === 0 ? (
          <div className="al-card px-5 py-10 text-center text-sm text-[var(--al-muted)]">{t('refNoHistory')}</div>
        ) : (
          <div className="space-y-2">
            {earnings.map((item) => (
              <article key={item.id} className="al-card group min-w-0 overflow-hidden transition duration-150 hover:-translate-y-px hover:border-blue-300 hover:shadow-md dark:hover:border-blue-700">
                <div className="flex min-w-0 items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/55 dark:text-blue-300">
                    <Icon name={item.source_type === 'task' ? 'check' : 'wallet'} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-extrabold leading-5">{item.source_type === 'task' ? item.source_label : t('referralAddFundSource')}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--al-muted)]">
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-extrabold text-blue-700 dark:border-blue-900 dark:bg-blue-950/45 dark:text-blue-300">{tr(item.source_type === 'task' ? 'refBadgeTask' : 'refBadgeDeposit')}</span>
                      <span>@{item.masked_user}</span>
                      <span>{formatJoinDate(item.created_at, lang)}</span>
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-right sm:block sm:w-[100px]">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-[var(--al-muted)]">{t(item.source_type === 'task' ? 'refTaskReward' : 'refDepositAmount')}</span>
                    <span className="mt-0.5 block text-sm font-extrabold tabular-nums">{money(item.source_amount)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-[var(--al-muted)]">{t('refCredited')}</span>
                    <span className="mt-0.5 block whitespace-nowrap text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">+{money(item.amount)} <span className="text-[9px]">USDT</span></span>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
        <div className="al-card min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><div className="al-page-eyebrow">{t('referralFriendsEyebrow')}</div><h2 className="mt-1 text-xl font-extrabold tracking-tight">{t('referralFriendsTitle')}</h2><p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{t('referralFriendsDescription')}</p></div>
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-extrabold text-cyan-800 dark:border-cyan-900/70 dark:bg-cyan-950/35 dark:text-cyan-200"><Icon name="users" className="h-3.5 w-3.5" />{referred.length.toLocaleString(numberLocale)}</span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-bold text-[var(--al-muted)]">{t('referralInvitedFriends')}</p><p className="mt-1 text-xl font-extrabold tabular-nums">{referred.length.toLocaleString(numberLocale)}</p></div>
            <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-bold text-[var(--al-muted)]">{t('refTotalCommission')}</p><p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">{'$' + formattedTotal} <span className="text-[10px] font-bold">USDT</span></p></div>
          </div>

          {referred.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[var(--al-border)] bg-[var(--al-surface-soft)] px-5 py-10 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-300"><Icon name="users" className="h-6 w-6" /></span>
              <h3 className="mt-3 text-sm font-extrabold">{t('referralNoFriends')}</h3>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[var(--al-muted)]">{t('referralNoFriendsDescription')}</p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {referred.map((person) => (
                <article key={person.username + person.created_at} className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3 transition hover:border-cyan-300/70 dark:hover:border-cyan-800">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200/70 bg-gradient-to-br from-blue-500/15 via-cyan-500/10 to-violet-500/15 text-xs font-black text-blue-700 dark:border-blue-900/60 dark:text-cyan-200">{initials(person.username)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold">@{person.username}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-[var(--al-muted)]"><Icon name="calendar" className="h-3 w-3" />{t('referralJoinedOn')} {formatJoinDate(person.created_at, lang)}</p>
                  </div>
                  <div className="ml-auto flex items-end gap-2 sm:flex-col sm:items-end sm:gap-1">
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-extrabold text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/35 dark:text-emerald-300"><Icon name="check" className="h-3 w-3" />{t('referralJoinedStatus')}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <aside className="al-card p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-300"><Icon name="info" /></span>
            <div><p className="al-page-eyebrow">{t('referralRulesEyebrow')}</p><h2 className="text-xl font-extrabold tracking-tight">{t('referralGoodToKnow')}</h2></div>
          </div>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('referralThreeRules')}</p>
          <div className="mt-5 space-y-4">
            {rules.map((rule, index) => (
              <div key={rule.title} className="flex gap-3">
                <span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ' + (
                  rule.tone === 'emerald'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : rule.tone === 'blue'
                      ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300'
                      : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300'
                )}><Icon name={rule.icon} className="h-4 w-4" /></span>
                <div className="min-w-0 pt-0.5"><p className="text-sm font-extrabold">{index + 1}. {rule.title}</p><p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{rule.description}</p></div>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-xl border border-cyan-200/70 bg-cyan-50/70 p-3.5 text-xs leading-5 text-cyan-900 dark:border-cyan-900/60 dark:bg-cyan-950/25 dark:text-cyan-100">
            <div className="flex items-center gap-2 font-extrabold"><Icon name="sparkles" className="h-4 w-4" />{tr('referralBonusPerSignup')}</div>
          </div>
        </aside>
      </section>
    </div>
  );
}
 + Number(value).toLocaleString(INTL_LOCALES[lang], { minimumFractionDigits: 2, maximumFractionDigits: 6 });

  async function copyCode() {
    try {
      await writeClipboard(profile?.referral_code || '');
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      setCopyFailed(true);
    }
  }

  async function writeClipboard(text: string) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const didCopy = document.execCommand('copy');
    input.remove();
    if (!didCopy) throw new Error('Clipboard is unavailable');
  }

  async function copyReferralLink() {
    if (!link) return;
    try {
      await writeClipboard(link);
      setCopyFailed(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyFailed(true);
      setCopied(false);
    }
  }

  async function shareReferralLink() {
    if (!link) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'AL Workers Referral Program', text: t('referralShareMessage'), url: link });
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
      }
    }
    await copyReferralLink();
  }

  if (error) {
    return (
      <div className="al-enter mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-rose-50 p-6 dark:border-rose-900/60 dark:bg-rose-950/35">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-300"><Icon name="info" /></span>
          <h2 className="text-lg font-bold text-rose-800 dark:text-rose-200">{t('referralLoadError')}</h2>
        </div>
        <p className="mt-3 text-sm leading-6 text-rose-700 dark:text-rose-300">{error}</p>
        <button type="button" onClick={() => location.reload()} className="mt-5 inline-flex min-h-10 items-center rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-700">{t('retry')}</button>
      </div>
    );
  }

  if (!profile) return <SkeletonPage />;

  const formattedTotal = money(totalBonus).slice(1);
  const numberLocale = lang === 'bn' ? 'bn-BD' : 'en-US';
  const steps: { icon: IconName; title: string; description: string; tone: string }[] = [
    { icon: 'share', title: t('referralStepOneTitle'), description: t('referralStepOneDescription'), tone: 'cyan' },
    { icon: 'user-plus', title: t('referralStepTwoTitle'), description: tr('referralStepTwoDescription'), tone: 'violet' },
    { icon: 'wallet', title: tr('referralStepThreeTitle'), description: tr('referralStepThreeDescription'), tone: 'emerald' },
  ];
  const rules: { icon: IconName; title: string; description: string; tone: string }[] = [
    { icon: 'gift', title: t('referralRuleOneTitle'), description: tr('referralRuleOneDescription'), tone: 'emerald' },
    { icon: 'users', title: t('referralRuleTwoTitle'), description: t('referralRuleTwoDescription'), tone: 'blue' },
    { icon: 'shield', title: t('referralRuleThreeTitle'), description: t('referralRuleThreeDescription'), tone: 'rose' },
  ];

  return (
    <div className="al-enter mx-auto max-w-7xl space-y-6 pb-8">
      <section className="al-ambient-hero rounded-[28px] p-5 text-white sm:p-7 xl:p-8">
        <div className="grid gap-7 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)] xl:items-stretch">
          <div className="flex min-w-0 flex-col">
            <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-100/90">
              <Icon name="gift" className="h-4 w-4" />{t('referralProgramEyebrow')}
            </div>
            <h1 className="mt-3 max-w-2xl text-3xl font-black leading-tight tracking-tight sm:text-4xl">{tr('referralProgramTitle')}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100/85 sm:text-base">{tr('referralProgramDescription')}</p>

            <div className="mt-6 rounded-2xl border border-white/15 bg-slate-950/25 p-3.5 shadow-inner backdrop-blur-xl sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="referral-link" className="text-xs font-bold uppercase tracking-wide text-cyan-100/90">{t('referralLinkLabel')}</label>
                <button type="button" onClick={copyCode} aria-label={t('refCopyCode')} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-blue-100 hover:bg-white/20">
                  {profile.referral_code}<Icon name={codeCopied ? 'check' : 'copy'} className="h-3 w-3" />
                </button>
              </div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input id="referral-link" aria-label={t('referralLinkLabel')} readOnly value={link}
                  className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/10 px-3 font-mono text-[11px] text-white outline-none selection:bg-cyan-300/30 sm:text-xs" />
                <button type="button" onClick={copyReferralLink}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-extrabold text-slate-900 shadow-lg shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-cyan-50 active:translate-y-0">
                  <Icon name={copied ? 'check' : 'copy'} className="h-4 w-4" />
                  {copied ? t('referralCopiedFeedback') : t('referralCopyLink')}
                </button>
              </div>
              <div className="mt-2 flex min-h-5 flex-wrap items-center justify-between gap-2">
                <p aria-live="polite" className="text-[11px] text-blue-100/75">
                  {copyFailed ? t('copyFailed') : copied ? t('referralCopiedFeedback') : tr('referralBonusPerSignup')}
                </p>
                <button type="button" onClick={shareReferralLink}
                  className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-cyan-200/30 bg-cyan-300/10 px-3 py-1.5 text-xs font-bold text-cyan-50 transition hover:border-cyan-100/60 hover:bg-cyan-300/20">
                  <Icon name="share" className="h-3.5 w-3.5" />{t('referralShareLink')}
                </button>
              </div>
            </div>

            <ul className="mt-4 space-y-1.5 text-sm font-bold text-cyan-50">
              <li>✓ {tr('refEarnTask')}</li>
              <li>✓ {tr('refEarnDeposit')}</li>
            </ul>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="al-glass-stat rounded-2xl p-3.5 sm:p-4" data-tone="cyan">
                <div className="flex items-center gap-2 text-cyan-100"><Icon name="users" className="h-4 w-4" /><span className="text-[10px] font-extrabold uppercase tracking-wide sm:text-[11px]">{t('referralInvitedFriends')}</span></div>
                <p className="mt-2 text-2xl font-black tabular-nums sm:text-3xl">{referred.length.toLocaleString(numberLocale)}</p>
              </div>
              <div className="al-glass-stat rounded-2xl p-3.5 sm:p-4" data-tone="violet">
                <div className="flex items-center gap-2 text-violet-100"><Icon name="coins" className="h-4 w-4" /><span className="text-[10px] font-extrabold uppercase tracking-wide sm:text-[11px]">{t('refTotalCommission')}</span></div>
                <p className="mt-2 text-2xl font-black tabular-nums sm:text-3xl">{'$' + formattedTotal}</p>
                <p className="mt-0.5 text-[10px] font-semibold text-blue-100/75">USDT</p>
              </div>
            </div>
          </div>

          <aside className="rounded-2xl border border-white/15 bg-slate-950/25 p-5 shadow-inner backdrop-blur-xl sm:p-6">
            <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-100/80"><Icon name="sparkles" className="h-4 w-4" />{t('referralHowItWorks')}</div>
            <div className="mt-5 space-y-5">
              {steps.map((step, index) => (
                <div key={step.title} className="relative flex gap-3.5">
                  {index < steps.length - 1 && <span aria-hidden="true" className="absolute left-[17px] top-10 h-[calc(100%+1.25rem)] w-px bg-gradient-to-b from-white/30 to-white/5" />}
                  <span className={'relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 shadow-inner ' + (step.tone === 'cyan' ? 'text-cyan-200' : step.tone === 'violet' ? 'text-violet-200' : 'text-emerald-200')}>
                    <Icon name={step.icon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 pt-0.5"><p className="text-sm font-extrabold text-white">{step.title}</p><p className="mt-1 text-xs leading-5 text-blue-100/75">{step.description}</p></div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-tight">{t('refHistory')}</h2>
        <div className="grid grid-cols-2 gap-2">
          {([['refTaskEarnings', taskTotal], ['refDepositEarnings', depositTotal]] as const).map(([key, value]) => (
            <div key={key} className="al-card p-3 sm:p-4">
              <p className="text-[10px] font-bold text-[var(--al-muted)]">{tr(key)}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">{money(value)} <span className="text-[10px]">USDT</span></p>
            </div>
          ))}
        </div>
        {earnings.length === 0 ? (
          <div className="al-card px-5 py-10 text-center text-sm text-[var(--al-muted)]">{t('refNoHistory')}</div>
        ) : (
          <div className="space-y-2">
            {earnings.map((item) => (
              <article key={item.id} className="al-card group min-w-0 overflow-hidden transition duration-150 hover:-translate-y-px hover:border-blue-300 hover:shadow-md dark:hover:border-blue-700">
                <div className="flex min-w-0 items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/55 dark:text-blue-300">
                    <Icon name={item.source_type === 'task' ? 'check' : 'wallet'} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-extrabold leading-5">{item.source_type === 'task' ? item.source_label : 'Add Fund'}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--al-muted)]">
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-extrabold text-blue-700 dark:border-blue-900 dark:bg-blue-950/45 dark:text-blue-300">{tr(item.source_type === 'task' ? 'refBadgeTask' : 'refBadgeDeposit')}</span>
                      <span>@{item.masked_user}</span>
                      <span>{formatJoinDate(item.created_at, lang)}</span>
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-right sm:block sm:w-[100px]">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-[var(--al-muted)]">{t(item.source_type === 'task' ? 'refTaskReward' : 'refDepositAmount')}</span>
                    <span className="mt-0.5 block text-sm font-extrabold tabular-nums">{money(item.source_amount)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-[var(--al-muted)]">{t('refCredited')}</span>
                    <span className="mt-0.5 block whitespace-nowrap text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">+{money(item.amount)} <span className="text-[9px]">USDT</span></span>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
        <div className="al-card min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><div className="al-page-eyebrow">{t('referralFriendsEyebrow')}</div><h2 className="mt-1 text-xl font-extrabold tracking-tight">{t('referralFriendsTitle')}</h2><p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{t('referralFriendsDescription')}</p></div>
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-extrabold text-cyan-800 dark:border-cyan-900/70 dark:bg-cyan-950/35 dark:text-cyan-200"><Icon name="users" className="h-3.5 w-3.5" />{referred.length.toLocaleString(numberLocale)}</span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-bold text-[var(--al-muted)]">{t('referralInvitedFriends')}</p><p className="mt-1 text-xl font-extrabold tabular-nums">{referred.length.toLocaleString(numberLocale)}</p></div>
            <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-bold text-[var(--al-muted)]">{t('refTotalCommission')}</p><p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">{'$' + formattedTotal} <span className="text-[10px] font-bold">USDT</span></p></div>
          </div>

          {referred.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[var(--al-border)] bg-[var(--al-surface-soft)] px-5 py-10 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-300"><Icon name="users" className="h-6 w-6" /></span>
              <h3 className="mt-3 text-sm font-extrabold">{t('referralNoFriends')}</h3>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[var(--al-muted)]">{t('referralNoFriendsDescription')}</p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {referred.map((person) => (
                <article key={person.username + person.created_at} className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3 transition hover:border-cyan-300/70 dark:hover:border-cyan-800">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200/70 bg-gradient-to-br from-blue-500/15 via-cyan-500/10 to-violet-500/15 text-xs font-black text-blue-700 dark:border-blue-900/60 dark:text-cyan-200">{initials(person.username)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold">@{person.username}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-[var(--al-muted)]"><Icon name="calendar" className="h-3 w-3" />{t('referralJoinedOn')} {formatJoinDate(person.created_at, lang)}</p>
                  </div>
                  <div className="ml-auto flex items-end gap-2 sm:flex-col sm:items-end sm:gap-1">
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-extrabold text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/35 dark:text-emerald-300"><Icon name="check" className="h-3 w-3" />{t('referralJoinedStatus')}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <aside className="al-card p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-300"><Icon name="info" /></span>
            <div><p className="al-page-eyebrow">{t('referralRulesEyebrow')}</p><h2 className="text-xl font-extrabold tracking-tight">{t('referralGoodToKnow')}</h2></div>
          </div>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('referralThreeRules')}</p>
          <div className="mt-5 space-y-4">
            {rules.map((rule, index) => (
              <div key={rule.title} className="flex gap-3">
                <span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ' + (
                  rule.tone === 'emerald'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : rule.tone === 'blue'
                      ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300'
                      : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300'
                )}><Icon name={rule.icon} className="h-4 w-4" /></span>
                <div className="min-w-0 pt-0.5"><p className="text-sm font-extrabold">{index + 1}. {rule.title}</p><p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{rule.description}</p></div>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-xl border border-cyan-200/70 bg-cyan-50/70 p-3.5 text-xs leading-5 text-cyan-900 dark:border-cyan-900/60 dark:bg-cyan-950/25 dark:text-cyan-100">
            <div className="flex items-center gap-2 font-extrabold"><Icon name="sparkles" className="h-4 w-4" />{tr('referralBonusPerSignup')}</div>
          </div>
        </aside>
      </section>
    </div>
  );
}
 + Number(value).toLocaleString(INTL_LOCALES[lang], { minimumFractionDigits: 2, maximumFractionDigits: 6 });

  async function copyCode() {
    try {
      await writeClipboard(profile?.referral_code || '');
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      setCopyFailed(true);
    }
  }

  async function writeClipboard(text: string) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const didCopy = document.execCommand('copy');
    input.remove();
    if (!didCopy) throw new Error('Clipboard is unavailable');
  }

  async function copyReferralLink() {
    if (!link) return;
    try {
      await writeClipboard(link);
      setCopyFailed(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyFailed(true);
      setCopied(false);
    }
  }

  async function shareReferralLink() {
    if (!link) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t('referralProgramTitle'), text: t('referralShareMessage'), url: link });
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
      }
    }
    await copyReferralLink();
  }

  if (error) {
    return (
      <div className="al-enter mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-rose-50 p-6 dark:border-rose-900/60 dark:bg-rose-950/35">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-300"><Icon name="info" /></span>
          <h2 className="text-lg font-bold text-rose-800 dark:text-rose-200">{t('referralLoadError')}</h2>
        </div>
        <p className="mt-3 text-sm leading-6 text-rose-700 dark:text-rose-300">{error}</p>
        <button type="button" onClick={() => location.reload()} className="mt-5 inline-flex min-h-10 items-center rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-700">{t('retry')}</button>
      </div>
    );
  }

  if (!profile) return <SkeletonPage />;

  const formattedTotal = money(totalBonus).slice(1);
  const numberLocale = INTL_LOCALES[lang];
  const steps: { icon: IconName; title: string; description: string; tone: string }[] = [
    { icon: 'share', title: t('referralStepOneTitle'), description: t('referralStepOneDescription'), tone: 'cyan' },
    { icon: 'user-plus', title: t('referralStepTwoTitle'), description: tr('referralStepTwoDescription'), tone: 'violet' },
    { icon: 'wallet', title: tr('referralStepThreeTitle'), description: tr('referralStepThreeDescription'), tone: 'emerald' },
  ];
  const rules: { icon: IconName; title: string; description: string; tone: string }[] = [
    { icon: 'gift', title: t('referralRuleOneTitle'), description: tr('referralRuleOneDescription'), tone: 'emerald' },
    { icon: 'users', title: t('referralRuleTwoTitle'), description: t('referralRuleTwoDescription'), tone: 'blue' },
    { icon: 'shield', title: t('referralRuleThreeTitle'), description: t('referralRuleThreeDescription'), tone: 'rose' },
  ];

  return (
    <div className="al-enter mx-auto max-w-7xl space-y-6 pb-8">
      <section className="al-ambient-hero rounded-[28px] p-5 text-white sm:p-7 xl:p-8">
        <div className="grid gap-7 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)] xl:items-stretch">
          <div className="flex min-w-0 flex-col">
            <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-100/90">
              <Icon name="gift" className="h-4 w-4" />{t('referralProgramEyebrow')}
            </div>
            <h1 className="mt-3 max-w-2xl text-3xl font-black leading-tight tracking-tight sm:text-4xl">{tr('referralProgramTitle')}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100/85 sm:text-base">{tr('referralProgramDescription')}</p>

            <div className="mt-6 rounded-2xl border border-white/15 bg-slate-950/25 p-3.5 shadow-inner backdrop-blur-xl sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="referral-link" className="text-xs font-bold uppercase tracking-wide text-cyan-100/90">{t('referralLinkLabel')}</label>
                <button type="button" onClick={copyCode} aria-label={t('refCopyCode')} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-blue-100 hover:bg-white/20">
                  {profile.referral_code}<Icon name={codeCopied ? 'check' : 'copy'} className="h-3 w-3" />
                </button>
              </div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input id="referral-link" aria-label={t('referralLinkLabel')} readOnly value={link}
                  className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/10 px-3 font-mono text-[11px] text-white outline-none selection:bg-cyan-300/30 sm:text-xs" />
                <button type="button" onClick={copyReferralLink}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-extrabold text-slate-900 shadow-lg shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-cyan-50 active:translate-y-0">
                  <Icon name={copied ? 'check' : 'copy'} className="h-4 w-4" />
                  {copied ? t('referralCopiedFeedback') : t('referralCopyLink')}
                </button>
              </div>
              <div className="mt-2 flex min-h-5 flex-wrap items-center justify-between gap-2">
                <p aria-live="polite" className="text-[11px] text-blue-100/75">
                  {copyFailed ? t('copyFailed') : copied ? t('referralCopiedFeedback') : tr('referralBonusPerSignup')}
                </p>
                <button type="button" onClick={shareReferralLink}
                  className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-cyan-200/30 bg-cyan-300/10 px-3 py-1.5 text-xs font-bold text-cyan-50 transition hover:border-cyan-100/60 hover:bg-cyan-300/20">
                  <Icon name="share" className="h-3.5 w-3.5" />{t('referralShareLink')}
                </button>
              </div>
            </div>

            <ul className="mt-4 space-y-1.5 text-sm font-bold text-cyan-50">
              <li>✓ {tr('refEarnTask')}</li>
              <li>✓ {tr('refEarnDeposit')}</li>
            </ul>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="al-glass-stat rounded-2xl p-3.5 sm:p-4" data-tone="cyan">
                <div className="flex items-center gap-2 text-cyan-100"><Icon name="users" className="h-4 w-4" /><span className="text-[10px] font-extrabold uppercase tracking-wide sm:text-[11px]">{t('referralInvitedFriends')}</span></div>
                <p className="mt-2 text-2xl font-black tabular-nums sm:text-3xl">{referred.length.toLocaleString(numberLocale)}</p>
              </div>
              <div className="al-glass-stat rounded-2xl p-3.5 sm:p-4" data-tone="violet">
                <div className="flex items-center gap-2 text-violet-100"><Icon name="coins" className="h-4 w-4" /><span className="text-[10px] font-extrabold uppercase tracking-wide sm:text-[11px]">{t('refTotalCommission')}</span></div>
                <p className="mt-2 text-2xl font-black tabular-nums sm:text-3xl">{'$' + formattedTotal}</p>
                <p className="mt-0.5 text-[10px] font-semibold text-blue-100/75">USDT</p>
              </div>
            </div>
          </div>

          <aside className="rounded-2xl border border-white/15 bg-slate-950/25 p-5 shadow-inner backdrop-blur-xl sm:p-6">
            <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-100/80"><Icon name="sparkles" className="h-4 w-4" />{t('referralHowItWorks')}</div>
            <div className="mt-5 space-y-5">
              {steps.map((step, index) => (
                <div key={step.title} className="relative flex gap-3.5">
                  {index < steps.length - 1 && <span aria-hidden="true" className="absolute left-[17px] top-10 h-[calc(100%+1.25rem)] w-px bg-gradient-to-b from-white/30 to-white/5" />}
                  <span className={'relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 shadow-inner ' + (step.tone === 'cyan' ? 'text-cyan-200' : step.tone === 'violet' ? 'text-violet-200' : 'text-emerald-200')}>
                    <Icon name={step.icon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 pt-0.5"><p className="text-sm font-extrabold text-white">{step.title}</p><p className="mt-1 text-xs leading-5 text-blue-100/75">{step.description}</p></div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-tight">{t('refHistory')}</h2>
        <div className="grid grid-cols-2 gap-2">
          {([['refTaskEarnings', taskTotal], ['refDepositEarnings', depositTotal]] as const).map(([key, value]) => (
            <div key={key} className="al-card p-3 sm:p-4">
              <p className="text-[10px] font-bold text-[var(--al-muted)]">{tr(key)}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">{money(value)} <span className="text-[10px]">USDT</span></p>
            </div>
          ))}
        </div>
        {earnings.length === 0 ? (
          <div className="al-card px-5 py-10 text-center text-sm text-[var(--al-muted)]">{t('refNoHistory')}</div>
        ) : (
          <div className="space-y-2">
            {earnings.map((item) => (
              <article key={item.id} className="al-card group min-w-0 overflow-hidden transition duration-150 hover:-translate-y-px hover:border-blue-300 hover:shadow-md dark:hover:border-blue-700">
                <div className="flex min-w-0 items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/55 dark:text-blue-300">
                    <Icon name={item.source_type === 'task' ? 'check' : 'wallet'} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-extrabold leading-5">{item.source_type === 'task' ? item.source_label : t('referralAddFundSource')}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--al-muted)]">
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-extrabold text-blue-700 dark:border-blue-900 dark:bg-blue-950/45 dark:text-blue-300">{tr(item.source_type === 'task' ? 'refBadgeTask' : 'refBadgeDeposit')}</span>
                      <span>@{item.masked_user}</span>
                      <span>{formatJoinDate(item.created_at, lang)}</span>
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-right sm:block sm:w-[100px]">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-[var(--al-muted)]">{t(item.source_type === 'task' ? 'refTaskReward' : 'refDepositAmount')}</span>
                    <span className="mt-0.5 block text-sm font-extrabold tabular-nums">{money(item.source_amount)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-[var(--al-muted)]">{t('refCredited')}</span>
                    <span className="mt-0.5 block whitespace-nowrap text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">+{money(item.amount)} <span className="text-[9px]">USDT</span></span>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
        <div className="al-card min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><div className="al-page-eyebrow">{t('referralFriendsEyebrow')}</div><h2 className="mt-1 text-xl font-extrabold tracking-tight">{t('referralFriendsTitle')}</h2><p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{t('referralFriendsDescription')}</p></div>
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-extrabold text-cyan-800 dark:border-cyan-900/70 dark:bg-cyan-950/35 dark:text-cyan-200"><Icon name="users" className="h-3.5 w-3.5" />{referred.length.toLocaleString(numberLocale)}</span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-bold text-[var(--al-muted)]">{t('referralInvitedFriends')}</p><p className="mt-1 text-xl font-extrabold tabular-nums">{referred.length.toLocaleString(numberLocale)}</p></div>
            <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-bold text-[var(--al-muted)]">{t('refTotalCommission')}</p><p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">{'$' + formattedTotal} <span className="text-[10px] font-bold">USDT</span></p></div>
          </div>

          {referred.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[var(--al-border)] bg-[var(--al-surface-soft)] px-5 py-10 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-300"><Icon name="users" className="h-6 w-6" /></span>
              <h3 className="mt-3 text-sm font-extrabold">{t('referralNoFriends')}</h3>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[var(--al-muted)]">{t('referralNoFriendsDescription')}</p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {referred.map((person) => (
                <article key={person.username + person.created_at} className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3 transition hover:border-cyan-300/70 dark:hover:border-cyan-800">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200/70 bg-gradient-to-br from-blue-500/15 via-cyan-500/10 to-violet-500/15 text-xs font-black text-blue-700 dark:border-blue-900/60 dark:text-cyan-200">{initials(person.username)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold">@{person.username}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-[var(--al-muted)]"><Icon name="calendar" className="h-3 w-3" />{t('referralJoinedOn')} {formatJoinDate(person.created_at, lang)}</p>
                  </div>
                  <div className="ml-auto flex items-end gap-2 sm:flex-col sm:items-end sm:gap-1">
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-extrabold text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/35 dark:text-emerald-300"><Icon name="check" className="h-3 w-3" />{t('referralJoinedStatus')}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <aside className="al-card p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-300"><Icon name="info" /></span>
            <div><p className="al-page-eyebrow">{t('referralRulesEyebrow')}</p><h2 className="text-xl font-extrabold tracking-tight">{t('referralGoodToKnow')}</h2></div>
          </div>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('referralThreeRules')}</p>
          <div className="mt-5 space-y-4">
            {rules.map((rule, index) => (
              <div key={rule.title} className="flex gap-3">
                <span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ' + (
                  rule.tone === 'emerald'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : rule.tone === 'blue'
                      ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300'
                      : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300'
                )}><Icon name={rule.icon} className="h-4 w-4" /></span>
                <div className="min-w-0 pt-0.5"><p className="text-sm font-extrabold">{index + 1}. {rule.title}</p><p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{rule.description}</p></div>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-xl border border-cyan-200/70 bg-cyan-50/70 p-3.5 text-xs leading-5 text-cyan-900 dark:border-cyan-900/60 dark:bg-cyan-950/25 dark:text-cyan-100">
            <div className="flex items-center gap-2 font-extrabold"><Icon name="sparkles" className="h-4 w-4" />{tr('referralBonusPerSignup')}</div>
          </div>
        </aside>
      </section>
    </div>
  );
}
 + Number(value).toLocaleString(INTL_LOCALES[lang], { minimumFractionDigits: 2, maximumFractionDigits: 6 });

  async function copyCode() {
    try {
      await writeClipboard(profile?.referral_code || '');
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      setCopyFailed(true);
    }
  }

  async function writeClipboard(text: string) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const didCopy = document.execCommand('copy');
    input.remove();
    if (!didCopy) throw new Error('Clipboard is unavailable');
  }

  async function copyReferralLink() {
    if (!link) return;
    try {
      await writeClipboard(link);
      setCopyFailed(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyFailed(true);
      setCopied(false);
    }
  }

  async function shareReferralLink() {
    if (!link) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'AL Workers Referral Program', text: t('referralShareMessage'), url: link });
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
      }
    }
    await copyReferralLink();
  }

  if (error) {
    return (
      <div className="al-enter mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-rose-50 p-6 dark:border-rose-900/60 dark:bg-rose-950/35">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-300"><Icon name="info" /></span>
          <h2 className="text-lg font-bold text-rose-800 dark:text-rose-200">{t('referralLoadError')}</h2>
        </div>
        <p className="mt-3 text-sm leading-6 text-rose-700 dark:text-rose-300">{error}</p>
        <button type="button" onClick={() => location.reload()} className="mt-5 inline-flex min-h-10 items-center rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-700">{t('retry')}</button>
      </div>
    );
  }

  if (!profile) return <SkeletonPage />;

  const formattedTotal = money(totalBonus).slice(1);
  const numberLocale = lang === 'bn' ? 'bn-BD' : 'en-US';
  const steps: { icon: IconName; title: string; description: string; tone: string }[] = [
    { icon: 'share', title: t('referralStepOneTitle'), description: t('referralStepOneDescription'), tone: 'cyan' },
    { icon: 'user-plus', title: t('referralStepTwoTitle'), description: tr('referralStepTwoDescription'), tone: 'violet' },
    { icon: 'wallet', title: tr('referralStepThreeTitle'), description: tr('referralStepThreeDescription'), tone: 'emerald' },
  ];
  const rules: { icon: IconName; title: string; description: string; tone: string }[] = [
    { icon: 'gift', title: t('referralRuleOneTitle'), description: tr('referralRuleOneDescription'), tone: 'emerald' },
    { icon: 'users', title: t('referralRuleTwoTitle'), description: t('referralRuleTwoDescription'), tone: 'blue' },
    { icon: 'shield', title: t('referralRuleThreeTitle'), description: t('referralRuleThreeDescription'), tone: 'rose' },
  ];

  return (
    <div className="al-enter mx-auto max-w-7xl space-y-6 pb-8">
      <section className="al-ambient-hero rounded-[28px] p-5 text-white sm:p-7 xl:p-8">
        <div className="grid gap-7 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)] xl:items-stretch">
          <div className="flex min-w-0 flex-col">
            <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-100/90">
              <Icon name="gift" className="h-4 w-4" />{t('referralProgramEyebrow')}
            </div>
            <h1 className="mt-3 max-w-2xl text-3xl font-black leading-tight tracking-tight sm:text-4xl">{tr('referralProgramTitle')}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100/85 sm:text-base">{tr('referralProgramDescription')}</p>

            <div className="mt-6 rounded-2xl border border-white/15 bg-slate-950/25 p-3.5 shadow-inner backdrop-blur-xl sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="referral-link" className="text-xs font-bold uppercase tracking-wide text-cyan-100/90">{t('referralLinkLabel')}</label>
                <button type="button" onClick={copyCode} aria-label={t('refCopyCode')} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-blue-100 hover:bg-white/20">
                  {profile.referral_code}<Icon name={codeCopied ? 'check' : 'copy'} className="h-3 w-3" />
                </button>
              </div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input id="referral-link" aria-label={t('referralLinkLabel')} readOnly value={link}
                  className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/10 px-3 font-mono text-[11px] text-white outline-none selection:bg-cyan-300/30 sm:text-xs" />
                <button type="button" onClick={copyReferralLink}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-extrabold text-slate-900 shadow-lg shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-cyan-50 active:translate-y-0">
                  <Icon name={copied ? 'check' : 'copy'} className="h-4 w-4" />
                  {copied ? t('referralCopiedFeedback') : t('referralCopyLink')}
                </button>
              </div>
              <div className="mt-2 flex min-h-5 flex-wrap items-center justify-between gap-2">
                <p aria-live="polite" className="text-[11px] text-blue-100/75">
                  {copyFailed ? t('copyFailed') : copied ? t('referralCopiedFeedback') : tr('referralBonusPerSignup')}
                </p>
                <button type="button" onClick={shareReferralLink}
                  className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-cyan-200/30 bg-cyan-300/10 px-3 py-1.5 text-xs font-bold text-cyan-50 transition hover:border-cyan-100/60 hover:bg-cyan-300/20">
                  <Icon name="share" className="h-3.5 w-3.5" />{t('referralShareLink')}
                </button>
              </div>
            </div>

            <ul className="mt-4 space-y-1.5 text-sm font-bold text-cyan-50">
              <li>✓ {tr('refEarnTask')}</li>
              <li>✓ {tr('refEarnDeposit')}</li>
            </ul>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="al-glass-stat rounded-2xl p-3.5 sm:p-4" data-tone="cyan">
                <div className="flex items-center gap-2 text-cyan-100"><Icon name="users" className="h-4 w-4" /><span className="text-[10px] font-extrabold uppercase tracking-wide sm:text-[11px]">{t('referralInvitedFriends')}</span></div>
                <p className="mt-2 text-2xl font-black tabular-nums sm:text-3xl">{referred.length.toLocaleString(numberLocale)}</p>
              </div>
              <div className="al-glass-stat rounded-2xl p-3.5 sm:p-4" data-tone="violet">
                <div className="flex items-center gap-2 text-violet-100"><Icon name="coins" className="h-4 w-4" /><span className="text-[10px] font-extrabold uppercase tracking-wide sm:text-[11px]">{t('refTotalCommission')}</span></div>
                <p className="mt-2 text-2xl font-black tabular-nums sm:text-3xl">{'$' + formattedTotal}</p>
                <p className="mt-0.5 text-[10px] font-semibold text-blue-100/75">USDT</p>
              </div>
            </div>
          </div>

          <aside className="rounded-2xl border border-white/15 bg-slate-950/25 p-5 shadow-inner backdrop-blur-xl sm:p-6">
            <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-100/80"><Icon name="sparkles" className="h-4 w-4" />{t('referralHowItWorks')}</div>
            <div className="mt-5 space-y-5">
              {steps.map((step, index) => (
                <div key={step.title} className="relative flex gap-3.5">
                  {index < steps.length - 1 && <span aria-hidden="true" className="absolute left-[17px] top-10 h-[calc(100%+1.25rem)] w-px bg-gradient-to-b from-white/30 to-white/5" />}
                  <span className={'relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 shadow-inner ' + (step.tone === 'cyan' ? 'text-cyan-200' : step.tone === 'violet' ? 'text-violet-200' : 'text-emerald-200')}>
                    <Icon name={step.icon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 pt-0.5"><p className="text-sm font-extrabold text-white">{step.title}</p><p className="mt-1 text-xs leading-5 text-blue-100/75">{step.description}</p></div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-tight">{t('refHistory')}</h2>
        <div className="grid grid-cols-2 gap-2">
          {([['refTaskEarnings', taskTotal], ['refDepositEarnings', depositTotal]] as const).map(([key, value]) => (
            <div key={key} className="al-card p-3 sm:p-4">
              <p className="text-[10px] font-bold text-[var(--al-muted)]">{tr(key)}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">{money(value)} <span className="text-[10px]">USDT</span></p>
            </div>
          ))}
        </div>
        {earnings.length === 0 ? (
          <div className="al-card px-5 py-10 text-center text-sm text-[var(--al-muted)]">{t('refNoHistory')}</div>
        ) : (
          <div className="space-y-2">
            {earnings.map((item) => (
              <article key={item.id} className="al-card group min-w-0 overflow-hidden transition duration-150 hover:-translate-y-px hover:border-blue-300 hover:shadow-md dark:hover:border-blue-700">
                <div className="flex min-w-0 items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/55 dark:text-blue-300">
                    <Icon name={item.source_type === 'task' ? 'check' : 'wallet'} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-extrabold leading-5">{item.source_type === 'task' ? item.source_label : 'Add Fund'}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[var(--al-muted)]">
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-extrabold text-blue-700 dark:border-blue-900 dark:bg-blue-950/45 dark:text-blue-300">{tr(item.source_type === 'task' ? 'refBadgeTask' : 'refBadgeDeposit')}</span>
                      <span>@{item.masked_user}</span>
                      <span>{formatJoinDate(item.created_at, lang)}</span>
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-right sm:block sm:w-[100px]">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-[var(--al-muted)]">{t(item.source_type === 'task' ? 'refTaskReward' : 'refDepositAmount')}</span>
                    <span className="mt-0.5 block text-sm font-extrabold tabular-nums">{money(item.source_amount)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-[var(--al-muted)]">{t('refCredited')}</span>
                    <span className="mt-0.5 block whitespace-nowrap text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">+{money(item.amount)} <span className="text-[9px]">USDT</span></span>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
        <div className="al-card min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><div className="al-page-eyebrow">{t('referralFriendsEyebrow')}</div><h2 className="mt-1 text-xl font-extrabold tracking-tight">{t('referralFriendsTitle')}</h2><p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{t('referralFriendsDescription')}</p></div>
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-extrabold text-cyan-800 dark:border-cyan-900/70 dark:bg-cyan-950/35 dark:text-cyan-200"><Icon name="users" className="h-3.5 w-3.5" />{referred.length.toLocaleString(numberLocale)}</span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-bold text-[var(--al-muted)]">{t('referralInvitedFriends')}</p><p className="mt-1 text-xl font-extrabold tabular-nums">{referred.length.toLocaleString(numberLocale)}</p></div>
            <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-bold text-[var(--al-muted)]">{t('refTotalCommission')}</p><p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">{'$' + formattedTotal} <span className="text-[10px] font-bold">USDT</span></p></div>
          </div>

          {referred.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[var(--al-border)] bg-[var(--al-surface-soft)] px-5 py-10 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-300"><Icon name="users" className="h-6 w-6" /></span>
              <h3 className="mt-3 text-sm font-extrabold">{t('referralNoFriends')}</h3>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[var(--al-muted)]">{t('referralNoFriendsDescription')}</p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {referred.map((person) => (
                <article key={person.username + person.created_at} className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3 transition hover:border-cyan-300/70 dark:hover:border-cyan-800">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200/70 bg-gradient-to-br from-blue-500/15 via-cyan-500/10 to-violet-500/15 text-xs font-black text-blue-700 dark:border-blue-900/60 dark:text-cyan-200">{initials(person.username)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold">@{person.username}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-[var(--al-muted)]"><Icon name="calendar" className="h-3 w-3" />{t('referralJoinedOn')} {formatJoinDate(person.created_at, lang)}</p>
                  </div>
                  <div className="ml-auto flex items-end gap-2 sm:flex-col sm:items-end sm:gap-1">
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-extrabold text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/35 dark:text-emerald-300"><Icon name="check" className="h-3 w-3" />{t('referralJoinedStatus')}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <aside className="al-card p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-300"><Icon name="info" /></span>
            <div><p className="al-page-eyebrow">{t('referralRulesEyebrow')}</p><h2 className="text-xl font-extrabold tracking-tight">{t('referralGoodToKnow')}</h2></div>
          </div>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('referralThreeRules')}</p>
          <div className="mt-5 space-y-4">
            {rules.map((rule, index) => (
              <div key={rule.title} className="flex gap-3">
                <span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ' + (
                  rule.tone === 'emerald'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : rule.tone === 'blue'
                      ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300'
                      : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300'
                )}><Icon name={rule.icon} className="h-4 w-4" /></span>
                <div className="min-w-0 pt-0.5"><p className="text-sm font-extrabold">{index + 1}. {rule.title}</p><p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{rule.description}</p></div>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-xl border border-cyan-200/70 bg-cyan-50/70 p-3.5 text-xs leading-5 text-cyan-900 dark:border-cyan-900/60 dark:bg-cyan-950/25 dark:text-cyan-100">
            <div className="flex items-center gap-2 font-extrabold"><Icon name="sparkles" className="h-4 w-4" />{tr('referralBonusPerSignup')}</div>
          </div>
        </aside>
      </section>
    </div>
  );
}
