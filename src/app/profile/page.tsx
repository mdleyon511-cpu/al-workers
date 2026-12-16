'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile } from '@/lib/profile';
import WorkerQualityBadge from '@/components/WorkerQualityBadge';

type Feedback = { type: 'success' | 'error'; text: string } | null;

export default function Profile() {
  const [p, setP] = useState<any>(null);
  const [authUser, setAuthUser] = useState<any>(null);
  const [quality, setQuality] = useState({ completedTasks: 0, approvalRate: 0, verifiedPro: false });
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [saving, setSaving] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'success' | 'error'>('idle');
  const { t, lang } = useLang();

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const profile = await ensureProfile(supabase, user);
        if (!profile) {
          throw new Error('Profile could not be loaded. Run supabase/migration-3-fix.sql in the Supabase SQL Editor, then refresh.');
        }
        if (!active) return;
        setP(profile);
        setAuthUser(user);

        const { data: submissions, error: submissionsError } = await supabase
          .from('submissions')
          .select('status')
          .eq('worker', user.id);

        if (submissionsError) {
          console.error('[profile] submission stats:', submissionsError.message);
        } else {
          const approved = (submissions || []).filter((item) => item.status === 'approved').length;
          const rejected = (submissions || []).filter((item) => item.status === 'rejected').length;
          const reviewed = approved + rejected;
          const approvalRate = reviewed > 0 ? Math.round((approved / reviewed) * 1000) / 10 : 0;
          if (active) setQuality({
            completedTasks: approved,
            approvalRate,
            verifiedPro: approved >= 5 && approvalRate >= 90
          });
        }
      } catch (error: any) {
        console.error('[profile]', error);
        if (active) setLoadError(error?.message || 'Something went wrong');
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!p || saving) return;

    setFeedback(null);
    const updates = {
      name: String(p.name || '').trim(),
      username: String(p.username || '').trim(),
      country: String(p.country || '').trim(),
      city: String(p.city || '').trim(),
      occupation: String(p.occupation || '').trim(),
      main_device: String(p.main_device || '').trim(),
      language: String(p.language || '').trim()
    };

    if (!updates.name) {
      setFeedback({ type: 'error', text: t('profileNameRequired') });
      return;
    }
    if (!updates.username) {
      setFeedback({ type: 'error', text: t('profileUsernameRequired') });
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', p.id);

      if (updateError) throw updateError;

      setP((current: any) => ({ ...current, ...updates }));
      setFeedback({ type: 'success', text: t('profileSaved') });
    } catch (error: any) {
      console.error('[profile] save:', error);
      setFeedback({ type: 'error', text: error?.message || 'Could not save your profile.' });
    } finally {
      setSaving(false);
    }
  }

  async function copyReferralLink() {
    const link = typeof window !== 'undefined' && p?.referral_code
      ? window.location.origin + '/signup?ref=' + encodeURIComponent(p.referral_code)
      : '';

    if (!link) return;

    try {
      await navigator.clipboard.writeText(link);
      setCopyState('success');
    } catch {
      setCopyState('error');
    }
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-rose-50 p-6 dark:border-rose-900/60 dark:bg-rose-950/35">
        <h2 className="text-lg font-bold text-rose-800 dark:text-rose-200">Could not load your profile</h2>
        <p className="mt-2 text-sm leading-6 text-rose-700 dark:text-rose-300">{loadError}</p>
        <button type="button" onClick={() => window.location.reload()} className="al-control al-control-primary mt-4">
          Retry
        </button>
      </div>
    );
  }

  if (!p) return <SkeletonPage />;

  const displayName = String(p.name || p.username || 'User').trim();
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part: string) => part.charAt(0)).join('').toUpperCase() || 'U';
  const accountEmail = authUser?.email || p.email || '—';
  const emailVerified = Boolean(authUser?.email_confirmed_at);
  const status = p.status || 'active';
  const statusLabel = status === 'restricted' ? t('restricted') : status === 'suspended' ? t('suspended') : t('active');
  const memberSince = p.created_at && !Number.isNaN(Date.parse(p.created_at))
    ? new Date(p.created_at).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { year: 'numeric', month: 'long' })
    : '—';
  const numericBalance = Number(p.balance || 0);
  const balanceLabel = (Number.isFinite(numericBalance) ? numericBalance : 0).toFixed(2) + ' USDT';
  const fieldClass = 'mt-2 w-full rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-3.5 py-3 text-sm text-[var(--al-text)] transition placeholder:text-[var(--al-muted)] focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10';
  const labelClass = 'block text-xs font-bold uppercase tracking-[0.08em] text-[var(--al-muted)]';

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-blue-600 dark:text-blue-400">AL WORKERS / ACCOUNT</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--al-text)] sm:text-3xl">{t('accountCenter')}</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[var(--al-muted)]">{t('accountCenterDescription')}</p>
        </div>
        <Link href="/referral" className="al-control self-start sm:self-auto">
          <span aria-hidden="true">↗</span>
          {t('referral')}
        </Link>
      </header>

      <section className="relative overflow-hidden rounded-3xl border border-[var(--al-border)] bg-[var(--al-surface)] shadow-sm">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute right-40 top-16 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-xl font-extrabold text-white shadow-lg shadow-blue-600/20">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-extrabold tracking-tight text-[var(--al-text)] sm:text-2xl">{displayName}</h2>
                <WorkerQualityBadge verified={quality.verifiedPro} />
              </div>
              <p className="mt-1 truncate text-sm text-[var(--al-muted)]">@{p.username || '—'}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className={'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ' + (
                  status === 'active'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                )}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {statusLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--al-muted)]">
                  <span aria-hidden="true">{emailVerified ? '✓' : '!'}</span>
                  {emailVerified ? t('emailVerified') : t('emailNotVerified')}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-[var(--al-border)] pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--al-muted)]">{t('memberSince')}</p>
              <p className="mt-1 text-sm font-bold text-[var(--al-text)]">{memberSince}</p>
            </div>
            <div className="hidden h-10 w-px bg-[var(--al-border)] sm:block" />
            <Link href="/wallet" className="al-control al-control-primary">
              {t('wallet')}
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section aria-label={t('accountOverview')} className="grid gap-3 sm:grid-cols-3">
        <div className="al-accent-card rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface)] p-4 shadow-sm sm:p-5" data-tone="emerald">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-[var(--al-muted)]">{t('balance')}</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-lg text-emerald-600" aria-hidden="true">$</span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tracking-tight text-[var(--al-text)]">{balanceLabel}</p>
          <Link href="/wallet" className="mt-2 inline-flex text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">{t('wallet')} →</Link>
        </div>
        <div className="al-accent-card rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface)] p-4 shadow-sm sm:p-5" data-tone="blue">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-[var(--al-muted)]">{t('completedTasksCount')}</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-lg text-blue-600" aria-hidden="true">✓</span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tracking-tight text-[var(--al-text)]">{quality.completedTasks}</p>
          <p className="mt-2 text-xs text-[var(--al-muted)]">{t('verifiedPro')}</p>
        </div>
        <div className="al-accent-card rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface)] p-4 shadow-sm sm:p-5" data-tone="violet">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-[var(--al-muted)]">{t('approvalRate')}</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-lg text-violet-600" aria-hidden="true">↗</span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tracking-tight text-[var(--al-text)]">{quality.approvalRate.toFixed(1)}%</p>
          <p className="mt-2 text-xs text-[var(--al-muted)]">{t('accountOverview')}</p>
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.85fr)]">
        <section className="rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface)] p-5 shadow-sm sm:p-6">
          <div className="mb-5 border-b border-[var(--al-border)] pb-4">
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--al-text)]">{t('personalInformation')}</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--al-muted)]">{t('personalInformationDescription')}</p>
          </div>

          <form onSubmit={save} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                {t('fullName')}
                <input required autoComplete="name" value={p.name || ''} onChange={(event) => setP({ ...p, name: event.target.value })} className={fieldClass} placeholder={t('fullNamePlaceholder')} />
              </label>
              <label className={labelClass}>
                {t('username')}
                <input required autoComplete="username" value={p.username || ''} onChange={(event) => setP({ ...p, username: event.target.value })} className={fieldClass} placeholder={t('usernamePlaceholder')} />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                {t('country')}
                <input autoComplete="country-name" value={p.country || ''} onChange={(event) => setP({ ...p, country: event.target.value })} className={fieldClass} placeholder={t('country')} />
              </label>
              <label className={labelClass}>
                {t('city')}
                <input autoComplete="address-level2" value={p.city || ''} onChange={(event) => setP({ ...p, city: event.target.value })} className={fieldClass} placeholder={t('city')} />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                {t('occupation')}
                <input autoComplete="organization-title" value={p.occupation || ''} onChange={(event) => setP({ ...p, occupation: event.target.value })} className={fieldClass} placeholder={t('occupation')} />
              </label>
              <label className={labelClass}>
                {t('mainDevice')}
                <select value={p.main_device || ''} onChange={(event) => setP({ ...p, main_device: event.target.value })} className={fieldClass}>
                  <option value="">{t('selectDevice')}</option>
                  <option value="Android">{t('deviceAndroid')}</option>
                  <option value="iPhone">{t('deviceIphone')}</option>
                  <option value="Laptop">{t('deviceLaptop')}</option>
                  <option value="Desktop">{t('deviceDesktop')}</option>
                </select>
              </label>
            </div>

            <label className={labelClass}>
              {t('language')}
              <input value={p.language || ''} onChange={(event) => setP({ ...p, language: event.target.value })} className={fieldClass} placeholder="Bangla, English..." />
            </label>

            <div className="flex flex-col gap-3 border-t border-[var(--al-border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
              {feedback ? (
                <p role="status" className={'text-sm font-semibold ' + (feedback.type === 'success' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')}>
                  {feedback.text}
                </p>
              ) : (
                <p className="text-xs leading-5 text-[var(--al-muted)]">{t('profileDetailsHint')}</p>
              )}
              <button type="submit" disabled={saving} className="al-control al-control-primary min-h-11 justify-center px-5 disabled:cursor-not-allowed disabled:opacity-60">
                {saving ? t('savingChanges') : t('saveChanges')}
              </button>
            </div>
          </form>
        </section>

        <div className="space-y-5">
          <section className="rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface)] p-5 shadow-sm sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-extrabold text-[var(--al-text)]">{t('profileSecurity')}</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{t('profileSecurityDescription')}</p>
            </div>
            <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">{t('emailAddress')}</p>
              <p className="mt-1 break-all text-sm font-semibold text-[var(--al-text)]">{accountEmail}</p>
              <div className="mt-2 flex items-center gap-2 text-xs font-semibold">
                <span className={'h-2 w-2 rounded-full ' + (emailVerified ? 'bg-emerald-500' : 'bg-amber-500')} />
                <span className={emailVerified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                  {emailVerified ? t('emailVerified') : t('emailNotVerified')}
                </span>
              </div>
            </div>
            <Link href="/forgot-password" className="mt-4 flex min-h-11 items-center justify-between rounded-xl border border-[var(--al-border)] px-3.5 py-2.5 text-sm font-bold text-[var(--al-text)] transition hover:border-blue-300 hover:bg-blue-500/5">
              {t('resetPassword')}
              <span className="text-blue-600 dark:text-blue-400" aria-hidden="true">→</span>
            </Link>
          </section>

          <section className="overflow-hidden rounded-2xl border border-violet-300/60 bg-gradient-to-br from-violet-700 to-indigo-700 p-5 text-white shadow-sm sm:p-6">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/65">{t('referralAtAGlance')}</p>
            <h2 className="mt-2 text-lg font-extrabold">{t('referralCode')}</h2>
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/10 px-3.5 py-3">
              <span className="min-w-0 truncate font-mono text-lg font-extrabold tracking-wider">{p.referral_code || '—'}</span>
              <button type="button" onClick={copyReferralLink} className="shrink-0 rounded-lg bg-white px-3 py-2 text-xs font-extrabold text-violet-700 transition hover:bg-violet-50">
                {copyState === 'success' ? t('copied') : t('copyReferralLink')}
              </button>
            </div>
            {copyState === 'error' && <p role="status" className="mt-2 text-xs font-semibold text-violet-100">{t('copyFailed')}</p>}
            <p className="mt-3 text-xs leading-5 text-white/70">{t('referralLink')}</p>
            <Link href="/referral" className="mt-4 inline-flex items-center gap-2 text-sm font-extrabold text-white hover:text-violet-100">
              {t('openReferral')}
              <span aria-hidden="true">→</span>
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
