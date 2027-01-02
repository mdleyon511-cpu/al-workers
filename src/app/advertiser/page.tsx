'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile, triggerAutoApprovals } from '@/lib/profile';
import ProofReview from '@/components/ProofReview';

type CampaignStatus = 'all' | 'active' | 'paused' | 'closed' | 'cancelled';

type Campaign = {
  id: string;
  title: string;
  price: number | string;
  workers: number;
  filled: number;
  fee: number | string;
  status: string;
  category: string;
  created_at: string;
};

type CampaignSubmission = {
  id: string;
  task_id: string;
  worker: string;
  status: string;
  created_at: string;
  reject_reason?: string;
  screenshot_url?: string;
  text_proof?: string;
  tasks?: {
    title?: string;
    price?: number | string;
    status?: string;
    proof_screenshot_instruction?: string;
    proof_text_instruction?: string;
  } | null;
  profiles?: { username?: string } | null;
};

function statusClass(status: string) {
  if (status === 'active') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300';
  if (status === 'paused') return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
  if (status === 'cancelled') return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
}

function categoryKey(category: string) {
  const keys: Record<string, string> = {
    youtube: 'categoryYoutube',
    facebook: 'categoryFacebook',
    telegram: 'categoryTelegram',
    website_visit: 'categoryWebsiteVisit',
    app_install: 'categoryAppInstall',
    social_media: 'categorySocialMedia'
  };
  return keys[category] || 'categoryOther';
}

export default function AdvertiserDashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [tasks, setTasks] = useState<Campaign[]>([]);
  const [subs, setSubs] = useState<CampaignSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<CampaignStatus>('all');
  const [expandedCampaignId, setExpandedCampaignId] = useState('');
  const [search, setSearch] = useState('');
  const { t } = useLang();
  const tRef = useRef(t);
  tRef.current = t;

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    else setRefreshing(true);
    setError('');

    try {
      const supabase = createClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error(tRef.current('loginRequiredToSubmit'));

      triggerAutoApprovals(supabase);
      const currentProfile = await ensureProfile(supabase, authData.user);
      if (!currentProfile) throw new Error(tRef.current('profileLoadError'));
      setProfile(currentProfile);

      const campaignResult = await supabase.from('tasks')
        .select('id, title, price, workers, filled, fee, status, category, created_at')
        .eq('poster', currentProfile.id)
        .order('created_at', { ascending: false });
      if (campaignResult.error) throw campaignResult.error;

      const campaignList = (campaignResult.data || []) as Campaign[];
      setTasks(campaignList);
      const ids = campaignList.map((item) => item.id);

      if (ids.length === 0) {
        setSubs([]);
      } else {
        const submissionResult = await supabase.from('submissions')
          .select('id, task_id, worker, status, created_at, reject_reason, screenshot_url, text_proof, tasks(title, price, status, proof_screenshot_instruction, proof_text_instruction), profiles:public_profiles!submissions_worker_fkey(username)')
          .in('task_id', ids)
          .order('created_at', { ascending: false });
        if (submissionResult.error) throw submissionResult.error;
        setSubs((submissionResult.data || []) as CampaignSubmission[]);
      }
    } catch (loadError: any) {
      console.error('[advertiser] load failed:', loadError);
      setError(loadError?.message || tRef.current('campaignLoadError'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(true); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const visibleTasks = useMemo(() => {
    const term = search.trim().toLowerCase();
    return tasks.filter((task) => {
      const statusMatches = filter === 'all' || task.status === filter;
      const searchMatches = !term || task.title.toLowerCase().includes(term) || task.id.toLowerCase().includes(term);
      return statusMatches && searchMatches;
    });
  }, [tasks, filter, search]);

  const totalSlots = tasks.reduce((sum, task) => sum + Number(task.workers || 0), 0);
  const filledSlots = tasks.reduce((sum, task) => sum + Number(task.filled || 0), 0);
  const progress = totalSlots > 0 ? Math.min(100, Math.round((filledSlots / totalSlots) * 100)) : 0;
  const approved = subs.filter((item) => item.status === 'approved');
  const pending = subs.filter((item) => item.status === 'on_review');
  const rejected = subs.filter((item) => item.status === 'rejected');
  const reviewedCount = approved.length + rejected.length;
  const approvalRate = reviewedCount > 0 ? (approved.length / reviewedCount) * 100 : 0;
  const rewardAllocation = tasks.reduce((sum, task) => sum + Number(task.price || 0) * Number(task.workers || 0), 0);
  const platformFees = tasks.reduce((sum, task) => sum + Number(task.fee || 0), 0);
  const approvedPayouts = approved.reduce((sum, item) => sum + Number(item.tasks?.price || 0), 0);
  const pendingValue = pending.reduce((sum, item) => sum + Number(item.tasks?.price || 0), 0);
  const openSlotValue = tasks
    .filter((task) => task.status === 'active' || task.status === 'paused')
    .reduce((sum, task) => sum + Math.max(0, Number(task.workers || 0) - Number(task.filled || 0)) * Number(task.price || 0), 0);

  if (loading) return <SkeletonPage />;

  return (
    <div className="al-enter space-y-7 pb-8">
      <section className="al-ambient-hero relative overflow-hidden rounded-3xl p-6 text-white shadow-sm sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">{t('advertiserWorkspace')}</p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{t('advertiserDashboard')}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">{t('advertiserDashboardIntro')}</p>
            <p className="mt-4 text-sm font-semibold text-white">{t('welcomeBack')}, {profile?.name || profile?.username}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/post-task" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-500">
              {t('createCampaign')} <span className="ml-2">+</span>
            </Link>
            <button type="button" onClick={() => void load(false)} disabled={refreshing}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-50">
              {refreshing ? t('refreshing') : t('refresh')}
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          <p className="font-bold">{t('campaignLoadError')}</p>
          <p className="mt-1 break-words text-xs">{error}</p>
          <button type="button" onClick={() => void load(false)} className="mt-3 text-xs font-bold underline">{t('retry')}</button>
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="al-card al-accent-card p-4" data-tone="blue">
          <p className="text-xs font-semibold text-[var(--al-muted)]">{t('campaignTotalCount')}</p>
          <p className="mt-2 text-2xl font-extrabold">{tasks.length}</p>
          <p className="mt-1 text-[10px] text-[var(--al-muted)]">{t('campaignCreatedCount')}</p>
        </article>
        <article className="al-card al-accent-card p-4" data-tone="emerald">
          <p className="text-xs font-semibold text-[var(--al-muted)]">{t('campaignActiveCount')}</p>
          <p className="mt-2 text-2xl font-extrabold">{tasks.filter((item) => item.status === 'active').length}</p>
          <p className="mt-1 text-[10px] text-[var(--al-muted)]">{tasks.filter((item) => item.status === 'paused').length} {t('campaignPausedCount').toLowerCase()}</p>
        </article>
        <article className="al-card al-accent-card p-4" data-tone="cyan">
          <p className="text-xs font-semibold text-[var(--al-muted)]">{t('campaignSlotsFilled')}</p>
          <p className="mt-2 text-2xl font-extrabold">{filledSlots}/{totalSlots}</p>
          <p className="mt-1 text-[10px] text-[var(--al-muted)]">{progress}% {t('campaignOverallProgress').toLowerCase()}</p>
        </article>
        <article className="al-card al-accent-card p-4" data-tone="amber">
          <p className="text-xs font-semibold text-[var(--al-muted)]">{t('campaignPendingReviews')}</p>
          <p className="mt-2 text-2xl font-extrabold">{pending.length}</p>
          <p className="mt-1 text-[10px] text-[var(--al-muted)]">{'$' + pendingValue.toFixed(2)} USDT</p>
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <article className="al-card p-5">
          <p className="al-page-eyebrow">{t('campaignPerformance')}</p>
          <h2 className="mt-1 text-lg font-extrabold">{t('campaignPerformanceOverview')}</h2>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignPerformanceDescription')}</p>
          <div className="mt-5 flex justify-between text-xs font-semibold">
            <span>{t('campaignOverallProgress')}</span>
            <span>{filledSlots}/{totalSlots} · {progress}%</span>
          </div>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="al-progress-fill h-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-500 to-violet-500" style={{ width: progress + '%' }} />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 p-3 dark:bg-blue-950/30">
            <span className="text-xs font-semibold text-blue-800 dark:text-blue-200">{t('campaignApprovalRate')}</span>
            <span className="text-lg font-extrabold text-blue-800 dark:text-blue-200">{approvalRate.toFixed(1)}%</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30"><p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">{approved.length}</p><p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">{t('campaignApproved')}</p></div>
            <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30"><p className="text-xl font-extrabold text-amber-700 dark:text-amber-300">{pending.length}</p><p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">{t('campaignPendingReviews')}</p></div>
            <div className="rounded-xl bg-rose-50 p-3 dark:bg-rose-950/30"><p className="text-xl font-extrabold text-rose-700 dark:text-rose-300">{rejected.length}</p><p className="text-[10px] font-semibold text-rose-700 dark:text-rose-300">{t('campaignRejected')}</p></div>
          </div>
        </article>

        <article className="al-card p-5">
          <p className="al-page-eyebrow">{t('campaignSpending')}</p>
          <h2 className="mt-1 text-lg font-extrabold">{t('campaignSpendingOverview')}</h2>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignSpendingDescription')}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-semibold text-[var(--al-muted)]">{t('campaignRewardAllocation')}</p><p className="mt-1 text-lg font-extrabold">{'$' + rewardAllocation.toFixed(2)}</p><p className="text-[10px] text-[var(--al-muted)]">USDT</p></div>
            <div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-semibold text-[var(--al-muted)]">{t('campaignPlatformFees')}</p><p className="mt-1 text-lg font-extrabold">{'$' + platformFees.toFixed(2)}</p><p className="text-[10px] text-[var(--al-muted)]">USDT</p></div>
            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30"><p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">{t('campaignApprovedPayouts')}</p><p className="mt-1 text-lg font-extrabold text-emerald-800 dark:text-emerald-200">{'$' + approvedPayouts.toFixed(2)}</p><p className="text-[10px] text-emerald-700 dark:text-emerald-300">USDT</p></div>
            <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30"><p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">{t('campaignPendingValue')}</p><p className="mt-1 text-lg font-extrabold text-amber-800 dark:text-amber-200">{'$' + pendingValue.toFixed(2)}</p><p className="text-[10px] text-amber-700 dark:text-amber-300">USDT</p></div>
            <div className="rounded-xl bg-blue-50 p-3 dark:bg-blue-950/30"><p className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">{t('campaignOpenSlotValue')}</p><p className="mt-1 text-lg font-extrabold text-blue-800 dark:text-blue-200">{'$' + openSlotValue.toFixed(2)}</p><p className="text-[10px] text-blue-700 dark:text-blue-300">USDT</p></div>
          </div>
          <p className="mt-4 text-[10px] leading-5 text-[var(--al-muted)]">{t('campaignSpendingNote')}</p>
        </article>
      </section>

      <section className="space-y-4">
        <div>
          <p className="al-page-eyebrow">{t('campaignOverview')}</p>
          <h2 className="mt-1 text-xl font-extrabold">{t('yourCampaigns')}</h2>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignOverviewDescription')}</p>
        </div>

        <div className="al-card grid gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_190px]">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('campaignSearchPlaceholder')} className="al-field min-h-11 text-sm" />
          <select value={filter} onChange={(event) => setFilter(event.target.value as CampaignStatus)} aria-label={t('campaignFilterStatus')} className="al-field min-h-11 text-sm">
            <option value="all">{t('campaignFilterAll')}</option>
            <option value="active">{t('campaignStatusActive')}</option>
            <option value="paused">{t('campaignStatusPaused')}</option>
            <option value="closed">{t('campaignStatusClosed')}</option>
            <option value="cancelled">{t('campaignStatusCancelled')}</option>
          </select>
        </div>

        {visibleTasks.length === 0 ? (
          <div className="al-card px-5 py-12 text-center">
            <h3 className="text-base font-extrabold">{tasks.length === 0 ? t('campaignNoCampaigns') : t('campaignNoMatches')}</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--al-muted)]">{tasks.length === 0 ? t('campaignNoCampaignsHelp') : t('campaignChangeFilterHelp')}</p>
            {tasks.length === 0
              ? <Link href="/post-task" className="al-control al-control-primary mt-4">{t('createCampaign')}</Link>
              : <button type="button" onClick={() => { setFilter('all'); setSearch(''); }} className="al-control mt-4">{t('clearFilters')}</button>}
          </div>
        ) : (
          <div className="space-y-2">
            {visibleTasks.map((task) => {
              const taskSubs = subs.filter((item) => item.task_id === task.id);
              const usedSlots = Math.min(Number(task.workers || 0), Number(task.filled || 0));
              const percent = Number(task.workers) > 0 ? Math.round((usedSlots / Number(task.workers)) * 100) : 0;
              const taskStatus = task.status === 'active' ? t('campaignStatusActive') : task.status === 'paused' ? t('campaignStatusPaused') : task.status === 'cancelled' ? t('campaignStatusCancelled') : t('campaignStatusClosed');
              return (
                <article key={task.id} className="al-card min-w-0 overflow-hidden">
                  <button type="button" aria-expanded={expandedCampaignId === task.id}
                    onClick={() => setExpandedCampaignId((current) => current === task.id ? '' : task.id)}
                    className="flex w-full min-w-0 items-center gap-2.5 px-3 py-3 text-left transition hover:bg-[var(--al-surface-soft)] sm:gap-3 sm:px-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                      <span className="text-xs font-extrabold">T</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold leading-5">{task.title}</span>
                      <span className="mt-1 block truncate text-[10px] text-[var(--al-muted)]">{t(categoryKey(task.category))} · {new Date(task.created_at).toLocaleDateString()}</span>
                    </span>
                    <span className="hidden min-w-[74px] text-right sm:block">
                      <span className="block text-[9px] font-bold text-[var(--al-muted)]">{t('campaignWorkerProgress')}</span>
                      <span className="mt-1 block text-xs font-extrabold tabular-nums">{usedSlots}/{task.workers}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="hidden text-[9px] font-bold text-[var(--al-muted)] sm:block">{t('campaignRewardPerWorker')}</span>
                      <span className="mt-1 block whitespace-nowrap text-xs font-extrabold text-emerald-700 dark:text-emerald-300 sm:text-sm">{'$' + Number(task.price).toFixed(2)}</span>
                    </span>
                    <span className={'shrink-0 rounded-full px-2 py-1 text-[9px] font-bold sm:px-2.5 sm:text-[10px] ' + statusClass(task.status)}>{taskStatus}</span>
                    <span className="shrink-0 text-xs text-[var(--al-muted)]" aria-hidden="true">{expandedCampaignId === task.id ? '−' : '→'}</span>
                  </button>
                  <div className={expandedCampaignId === task.id ? 'border-t border-[var(--al-border)] p-4 sm:p-5' : 'hidden'}>
                    <div className="flex items-center justify-between gap-3 text-xs font-semibold">
                      <span>{t('campaignWorkerProgress')}</span><span>{usedSlots}/{task.workers} · {percent}%</span>
                    </div>
                    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500" style={{ width: percent + '%' }} />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[9px] font-bold text-[var(--al-muted)]">{t('campaignRewardPerWorker')}</p><p className="mt-1 text-sm font-extrabold">{'$' + Number(task.price).toFixed(2)}</p><p className="text-[9px] text-[var(--al-muted)]">USDT</p></div>
                      <div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[9px] font-bold text-[var(--al-muted)]">{t('campaignRewardAllocation')}</p><p className="mt-1 text-sm font-extrabold">{'$' + (Number(task.price) * Number(task.workers)).toFixed(2)}</p><p className="text-[9px] text-[var(--al-muted)]">USDT</p></div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--al-border)] pt-3 text-[11px] text-[var(--al-muted)]">
                      <span>{t('campaignApproved')}: <strong className="text-emerald-700 dark:text-emerald-300">{taskSubs.filter((item) => item.status === 'approved').length}</strong></span>
                      <span>{t('campaignPendingReviews')}: <strong className="text-amber-700 dark:text-amber-300">{taskSubs.filter((item) => item.status === 'on_review').length}</strong></span>
                      <span>{t('campaignRejected')}: <strong>{taskSubs.filter((item) => item.status === 'rejected').length}</strong></span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <p className="al-page-eyebrow">{t('campaignWorkerProgress')}</p>
          <h2 className="mt-1 text-xl font-extrabold">{t('campaignWorkerProgressTitle')}</h2>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignWorkerProgressDescription')}</p>
        </div>
        {tasks.length === 0 ? (
          <div className="al-card p-5 text-sm text-[var(--al-muted)]">{t('campaignWorkerProgressEmpty')}</div>
        ) : (
          <div className="al-card divide-y divide-[var(--al-border)] overflow-hidden">
            {tasks.map((task) => {
              const rows = subs.filter((item) => item.task_id === task.id);
              return (
                <div key={task.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1.5fr)_0.7fr_0.6fr_0.6fr_0.6fr] sm:items-center sm:gap-3">
                  <div className="min-w-0"><p className="truncate text-xs font-bold">{task.title}</p><p className="text-[10px] text-[var(--al-muted)]">{task.filled}/{task.workers} {t('campaignWorkerSlots')}</p></div>
                  <div className="text-xs"><span className="text-[var(--al-muted)]">{t('campaignSlotsFilled')}: </span><strong>{task.filled}/{task.workers}</strong></div>
                  <div className="text-xs"><span className="text-[var(--al-muted)]">{t('campaignApproved')}: </span><strong className="text-emerald-700 dark:text-emerald-300">{rows.filter((item) => item.status === 'approved').length}</strong></div>
                  <div className="text-xs"><span className="text-[var(--al-muted)]">{t('campaignPendingReviews')}: </span><strong className="text-amber-700 dark:text-amber-300">{rows.filter((item) => item.status === 'on_review').length}</strong></div>
                  <div className="text-xs"><span className="text-[var(--al-muted)]">{t('campaignRejected')}: </span><strong>{rows.filter((item) => item.status === 'rejected').length}</strong></div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <p className="al-page-eyebrow">{t('reviewQueue')}</p>
          <h2 className="mt-1 text-xl font-extrabold">{t('campaignSubmissionReview')}</h2>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignSubmissionReviewDescription')}</p>
        </div>
        <ProofReview tasks={tasks} subs={subs} onChanged={() => load(false)} />
      </section>
    </div>
  );
}
