'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile, triggerAutoApprovals } from '@/lib/profile';
import ProofReview from '@/components/ProofReview';

type CampaignStatus = 'all' | 'active' | 'paused' | 'closed' | 'cancelled';
type Campaign = { id: string; title: string; details: string; links: any[] | null; price: number | string; workers: number; filled: number; fee: number | string; escrow: number | string; status: string; category: string; created_at: string };
type CampaignSubmission = { id: string; task_id: string; worker: string; status: string; created_at: string; reject_reason?: string; screenshot_url?: string; text_proof?: string; tasks?: { title?: string; price?: number | string; status?: string; proof_screenshot_instruction?: string; proof_text_instruction?: string } | null; profiles?: { username?: string } | null };

function Icon({ path, className = 'h-5 w-5' }: { path: string; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={path} /></svg>;
}
function statusClass(status: string) {
  if (status === 'active') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300';
  if (status === 'paused') return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
  if (status === 'cancelled') return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
}
function categoryKey(category?: string) {
  const keys: Record<string, string> = { youtube: 'categoryYoutube', facebook: 'categoryFacebook', telegram: 'categoryTelegram', website_visit: 'categoryWebsiteVisit', app_install: 'categoryAppInstall', social_media: 'categorySocialMedia' };
  return keys[category || ''] || 'categoryOther';
}

export default function AdvertiserDashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [tasks, setTasks] = useState<Campaign[]>([]);
  const [subs, setSubs] = useState<CampaignSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<CampaignStatus>('all');
  const [search, setSearch] = useState('');
  const { t } = useLang();
  const tRef = useRef(t);
  tRef.current = t;

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true); else setRefreshing(true);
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

      const { data: campaignData, error: campaignError } = await supabase.from('tasks')
        .select('id, title, price, workers, filled, fee, status, category, created_at')
        .eq('poster', currentProfile.id).order('created_at', { ascending: false });
      if (campaignError) throw campaignError;
      const campaignList = (campaignData || []) as Campaign[];
      setTasks(campaignList);
      const ids = campaignList.map((item) => item.id);
      if (!ids.length) setSubs([]);
      else {
        const { data, error: submissionError } = await supabase.from('submissions')
          .select('id, task_id, worker, status, created_at, reject_reason, screenshot_url, text_proof, tasks(title, price, status, proof_screenshot_instruction, proof_text_instruction), profiles!submissions_worker_fkey(username)')
          .in('task_id', ids).order('created_at', { ascending: false });
        if (submissionError) throw submissionError;
        setSubs((data || []) as CampaignSubmission[]);
      }
    } catch (loadError: any) {
      console.error('[advertiser] load failed:', loadError);
      setError(loadError?.message || tRef.current('campaignLoadError'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(true); }, [load]);

  const metrics = useMemo(() => {
    const approved = subs.filter((item) => item.status === 'approved');
    const pending = subs.filter((item) => item.status === 'on_review');
    const rejected = subs.filter((item) => item.status === 'rejected');
    const reviewed = approved.length + rejected.length;
    const totalSlots = tasks.reduce((sum, item) => sum + Number(item.workers || 0), 0);
    const filledSlots = tasks.reduce((sum, item) => sum + Number(item.filled || 0), 0);
    const rewardAllocation = tasks.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.workers || 0), 0);
    const platformFees = tasks.reduce((sum, item) => sum + Number(item.fee || 0), 0);
    const approvedPayouts = approved.reduce((sum, item) => sum + Number(item.tasks?.price || 0), 0);
    const pendingValue = pending.reduce((sum, item) => sum + Number(item.tasks?.price || 0), 0);
    const openSlotValue = tasks.filter((item) => item.status === 'active' || item.status === 'paused')
      .reduce((sum, item) => sum + Math.max(0, Number(item.workers || 0) - Number(item.filled || 0)) * Number(item.price || 0), 0);
    return {
      total: tasks.length, active: tasks.filter((item) => item.status === 'active').length,
      paused: tasks.filter((item) => item.status === 'paused').length,
      pending, approved, rejected, totalSlots, filledSlots,
      progress: totalSlots > 0 ? Math.min(100, Math.round((filledSlots / totalSlots) * 100)) : 0,
      rewardAllocation, platformFees, approvedPayouts, pendingValue, openSlotValue,
      approvalRate: reviewed > 0 ? Math.round((approved.length / reviewed) * 1000) / 10 : 0
    };
  }, [tasks, subs]);

  const visibleTasks = useMemo(() => {
    const term = search.trim().toLowerCase();
    return tasks.filter((task) => (filter === 'all' || task.status === filter) &&
      (!term || task.title.toLowerCase().includes(term) || task.id.toLowerCase().includes(term)));
  }, [tasks, filter, search]);

  if (loading) return <SkeletonPage />;

  const metricCards = [
    { label: t('campaignTotalCount'), value: metrics.total, detail: t('campaignCreatedCount'), icon: 'M4 5h16v14H4zM8 9h8M8 13h5', tone: 'blue' },
    { label: t('campaignActiveCount'), value: metrics.active, detail: metrics.paused + ' ' + t('campaignPausedCount').toLowerCase(), icon: 'M5 12h14M12 5v14', tone: 'green' },
    { label: t('campaignSlotsFilled'), value: metrics.filledSlots + '/' + metrics.totalSlots, detail: metrics.progress + '% ' + t('campaignOverallProgress').toLowerCase(), icon: 'M4 19V5m0 14h16M8 15l3-4 3 2 5-7', tone: 'cyan' },
    { label: t('campaignPendingReviews'), value: metrics.pending.length, detail: '$' + metrics.pendingValue.toFixed(2) + ' USDT', icon: 'M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z', tone: 'amber' }
  ];
  const toneClass: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
    green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    cyan: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
  };
  const filters: { value: CampaignStatus; label: string }[] = [
    { value: 'all', label: t('campaignFilterAll') }, { value: 'active', label: t('campaignStatusActive') },
    { value: 'paused', label: t('campaignStatusPaused') }, { value: 'closed', label: t('campaignStatusClosed') },
    { value: 'cancelled', label: t('campaignStatusCancelled') }
  ];

  return (
    <div className="al-enter space-y-7 pb-8">
      <section className="relative overflow-hidden rounded-3xl bg-slate-950 p-6 text-white shadow-sm sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">{t('advertiserWorkspace')}</p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{t('advertiserDashboard')}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">{t('advertiserDashboardIntro')}</p>
            <p className="mt-4 text-sm font-semibold text-white">{t('welcomeBack')}, {profile?.name || profile?.username}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/post-task" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-500">{t('createCampaign')} <span className="ml-2">+</span></Link>
            <button type="button" onClick={() => void load(false)} disabled={refreshing} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-50">
              <Icon path="M20 7v5h-5M4 17v-5h5m-3.1-3.1A7 7 0 0118.4 7L20 12M4 12l1.6 5a7 7 0 0012.5-1.9" className="mr-2 h-4 w-4" />
              {refreshing ? t('refreshing') : t('refresh')}
            </button>
          </div>
        </div>
      </section>

      {error && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"><p className="font-bold">{t('campaignLoadError')}</p><p className="mt-1 break-words text-xs">{error}</p><button type="button" onClick={() => void load(false)} className="mt-3 text-xs font-bold underline">{t('retry')}</button></div>}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metricCards.map((item) => <article key={item.label} className="al-card flex items-center gap-3 p-4 transition duration-150 hover:-translate-y-0.5 hover:shadow-md"><span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' + toneClass[item.tone]}><Icon path={item.icon} /></span><div className="min-w-0"><p className="text-xs font-semibold text-[var(--al-muted)]">{item.label}</p><p className="mt-1 text-2xl font-extrabold tabular-nums">{item.value}</p><p className="mt-1 text-[10px] text-[var(--al-muted)]">{item.detail}</p></div></article>)}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
        <article className="al-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="al-page-eyebrow">{t('campaignPerformance')}</p><h2 className="mt-1 text-lg font-extrabold">{t('campaignPerformanceOverview')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignPerformanceDescription')}</p></div><span className="rounded-xl bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">{metrics.approvalRate.toFixed(1)}% {t('campaignApprovalRate')}</span></div>
          <div className="mt-5"><div className="flex items-center justify-between text-xs font-semibold"><span>{t('campaignOverallProgress')}</span><span className="tabular-nums">{metrics.filledSlots}/{metrics.totalSlots}</span></div><div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 transition-all" style={{ width: metrics.progress + '%' }} /></div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30"><p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">{metrics.approved.length}</p><p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">{t('campaignApproved')}</p></div>
              <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30"><p className="text-xl font-extrabold text-amber-700 dark:text-amber-300">{metrics.pending.length}</p><p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">{t('campaignPendingReviews')}</p></div>
              <div className="rounded-xl bg-rose-50 p-3 dark:bg-rose-950/30"><p className="text-xl font-extrabold text-rose-700 dark:text-rose-300">{metrics.rejected.length}</p><p className="text-[10px] font-semibold text-rose-700 dark:text-rose-300">{t('campaignRejected')}</p></div>
            </div>
          </div>
        </article>

        <article className="al-card p-5 sm:p-6">
          <div><p className="al-page-eyebrow">{t('campaignSpending')}</p><h2 className="mt-1 text-lg font-extrabold">{t('campaignSpendingOverview')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignSpendingDescription')}</p></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-semibold text-[var(--al-muted)]">{t('campaignRewardAllocation')}</p><p className="mt-1 text-lg font-extrabold tabular-nums">{'$' + metrics.rewardAllocation.toFixed(2)}</p><p className="text-[10px] text-[var(--al-muted)]">USDT</p></div>
            <div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-semibold text-[var(--al-muted)]">{t('campaignPlatformFees')}</p><p className="mt-1 text-lg font-extrabold tabular-nums">{'$' + metrics.platformFees.toFixed(2)}</p><p className="text-[10px] text-[var(--al-muted)]">USDT</p></div>
            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30"><p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">{t('campaignApprovedPayouts')}</p><p className="mt-1 text-lg font-extrabold tabular-nums text-emerald-800 dark:text-emerald-200">{'$' + metrics.approvedPayouts.toFixed(2)}</p><p className="text-[10px] text-emerald-700 dark:text-emerald-300">USDT</p></div>
            <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30"><p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">{t('campaignPendingValue')}</p><p className="mt-1 text-lg font-extrabold tabular-nums text-amber-800 dark:text-amber-200">{'
          </div>
          <p className="mt-4 text-[10px] leading-5 text-[var(--al-muted)]">{t('campaignSpendingNote')}</p>
        </article>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="al-page-eyebrow">{t('campaignOverview')}</p><h2 className="mt-1 text-xl font-extrabold">{t('yourCampaigns')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignOverviewDescription')}</p></div><span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface)] px-3 py-2 text-xs font-semibold text-[var(--al-muted)]">{tasks.length} {t('campaignTotalCount').toLowerCase()}</span></div>
        <div className="al-card grid gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_190px]"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('campaignSearchPlaceholder')} className="al-field min-h-11 text-sm" /><select value={filter} onChange={(event) => setFilter(event.target.value as CampaignStatus)} aria-label={t('campaignFilterStatus')} className="al-field min-h-11 text-sm">{filters.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
        {visibleTasks.length === 0 ? (
          <div className="al-card px-5 py-12 text-center"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><Icon path="M12 4v16m8-8H4" className="h-6 w-6" /></span><h3 className="mt-4 text-base font-extrabold">{tasks.length === 0 ? t('campaignNoCampaigns') : t('campaignNoMatches')}</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--al-muted)]">{tasks.length === 0 ? t('campaignNoCampaignsHelp') : t('campaignChangeFilterHelp')}</p>{tasks.length === 0 ? <Link href="/post-task" className="al-control al-control-primary mt-4">{t('createCampaign')}</Link> : <button type="button" onClick={() => { setFilter('all'); setSearch(''); }} className="al-control mt-4">{t('clearFilters')}</button>}</div>
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">
            {visibleTasks.map((task) => {
              const taskSubs = subs.filter((item) => item.task_id === task.id);
              const approved = taskSubs.filter((item) => item.status === 'approved').length;
              const pending = taskSubs.filter((item) => item.status === 'on_review').length;
              const rejected = taskSubs.filter((item) => item.status === 'rejected').length;
              const capacity = Math.max(1, Number(task.workers || 0));
              const filled = Math.min(capacity, Number(task.filled || 0));
              const percent = Math.round((filled / capacity) * 100);
              const rewardBudget = Number(task.price || 0) * Number(task.workers || 0);
              const statusText = task.status === 'active' ? t('campaignStatusActive') : task.status === 'paused' ? t('campaignStatusPaused') : task.status === 'cancelled' ? t('campaignStatusCancelled') : t('campaignStatusClosed');
              return (
                <article key={task.id} className="al-card min-w-0 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--al-muted)]">{t(categoryKey(task.category))} · {new Date(task.created_at).toLocaleDateString()}</p><h3 className="mt-1 break-words text-base font-extrabold">{task.title}</h3></div><span className={'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ' + statusClass(task.status)}>{statusText}</span></div>
                  <div className="mt-4 flex items-center justify-between text-xs font-semibold"><span>{t('campaignWorkerProgress')}</span><span className="tabular-nums">{filled}/{capacity} · {percent}%</span></div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500" style={{ width: percent + '%' }} /></div>
                  <div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[9px] font-bold text-[var(--al-muted)]">{t('campaignRewardPerWorker')}</p><p className="mt-1 text-sm font-extrabold">{'$' + Number(task.price).toFixed(2)}</p></div><div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[9px] font-bold text-[var(--al-muted)]">{t('campaignRewardAllocation')}</p><p className="mt-1 text-sm font-extrabold">{'$' + rewardBudget.toFixed(2)}</p></div></div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--al-border)] pt-3 text-[11px] text-[var(--al-muted)]"><span>{t('campaignApproved')}: <strong className="text-emerald-700 dark:text-emerald-300">{approved}</strong></span><span>{t('campaignPendingReviews')}: <strong className="text-amber-700 dark:text-amber-300">{pending}</strong></span><span>{t('campaignRejected')}: <strong>{rejected}</strong></span></div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div><p className="al-page-eyebrow">{t('campaignWorkerProgress')}</p><h2 className="mt-1 text-xl font-extrabold">{t('campaignWorkerProgressTitle')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignWorkerProgressDescription')}</p></div>
        {tasks.length === 0 ? <div className="al-card p-5 text-sm text-[var(--al-muted)]">{t('campaignWorkerProgressEmpty')}</div> : (
          <div className="al-card overflow-hidden">
            <div className="hidden grid-cols-[minmax(0,1.6fr)_0.7fr_0.5fr_0.5fr_0.5fr] gap-3 border-b border-[var(--al-border)] bg-[var(--al-surface-soft)] px-4 py-3 text-[10px] font-bold uppercase tracking-wide text-[var(--al-muted)] sm:grid"><span>{t('campaigns')}</span><span>{t('campaignSlotsFilled')}</span><span>{t('campaignApproved')}</span><span>{t('campaignPendingReviews')}</span><span>{t('campaignRejected')}</span></div>
            {tasks.map((task) => {
              const taskSubs = subs.filter((item) => item.task_id === task.id);
              return <div key={task.id} className="grid gap-2 border-b border-[var(--al-border)] px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1.6fr)_0.7fr_0.5fr_0.5fr_0.5fr] sm:items-center sm:gap-3">
                <div className="min-w-0"><p className="truncate text-xs font-bold">{task.title}</p><p className="text-[10px] text-[var(--al-muted)]">{task.filled}/{task.workers} {t('campaignWorkerSlots')}</p></div><span className="text-xs font-semibold text-[var(--al-muted)] sm:hidden">{t('campaignSlotsFilled')}</span><span className="text-xs font-extrabold">{task.filled}/{task.workers}</span>
                <span className="text-xs"><span className="sm:hidden">{t('campaignApproved')}: </span><strong className="text-emerald-700 dark:text-emerald-300">{taskSubs.filter((item) => item.status === 'approved').length}</strong></span>
                <span className="text-xs"><span className="sm:hidden">{t('campaignPendingReviews')}: </span><strong className="text-amber-700 dark:text-amber-300">{taskSubs.filter((item) => item.status === 'on_review').length}</strong></span>
                <span className="text-xs"><span className="sm:hidden">{t('campaignRejected')}: </span><strong>{taskSubs.filter((item) => item.status === 'rejected').length}</strong></span>
              </div>;
            })}
          </div>
        )}
      </section>

      <section className="space-y-4"><div><p className="al-page-eyebrow">{t('reviewQueue')}</p><h2 className="mt-1 text-xl font-extrabold">{t('campaignSubmissionReview')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignSubmissionReviewDescription')}</p></div><ProofReview tasks={tasks} subs={subs} onChanged={() => load(false)} /></section>
    </div>
  );
}
 + metrics.pendingValue.toFixed(2)}</p><p className="text-[10px] text-amber-700 dark:text-amber-300">USDT</p></div>
            <div className="rounded-xl bg-blue-50 p-3 dark:bg-blue-950/30"><p className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">{t('campaignOpenSlotValue')}</p><p className="mt-1 text-lg font-extrabold tabular-nums text-blue-800 dark:text-blue-200">{'
          </div>
          <p className="mt-4 text-[10px] leading-5 text-[var(--al-muted)]">{t('campaignSpendingNote')}</p>
        </article>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="al-page-eyebrow">{t('campaignOverview')}</p><h2 className="mt-1 text-xl font-extrabold">{t('yourCampaigns')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignOverviewDescription')}</p></div><span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface)] px-3 py-2 text-xs font-semibold text-[var(--al-muted)]">{tasks.length} {t('campaignTotalCount').toLowerCase()}</span></div>
        <div className="al-card grid gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_190px]"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('campaignSearchPlaceholder')} className="al-field min-h-11 text-sm" /><select value={filter} onChange={(event) => setFilter(event.target.value as CampaignStatus)} aria-label={t('campaignFilterStatus')} className="al-field min-h-11 text-sm">{filters.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
        {visibleTasks.length === 0 ? (
          <div className="al-card px-5 py-12 text-center"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><Icon path="M12 4v16m8-8H4" className="h-6 w-6" /></span><h3 className="mt-4 text-base font-extrabold">{tasks.length === 0 ? t('campaignNoCampaigns') : t('campaignNoMatches')}</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--al-muted)]">{tasks.length === 0 ? t('campaignNoCampaignsHelp') : t('campaignChangeFilterHelp')}</p>{tasks.length === 0 ? <Link href="/post-task" className="al-control al-control-primary mt-4">{t('createCampaign')}</Link> : <button type="button" onClick={() => { setFilter('all'); setSearch(''); }} className="al-control mt-4">{t('clearFilters')}</button>}</div>
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">
            {visibleTasks.map((task) => {
              const taskSubs = subs.filter((item) => item.task_id === task.id);
              const approved = taskSubs.filter((item) => item.status === 'approved').length;
              const pending = taskSubs.filter((item) => item.status === 'on_review').length;
              const rejected = taskSubs.filter((item) => item.status === 'rejected').length;
              const capacity = Math.max(1, Number(task.workers || 0));
              const filled = Math.min(capacity, Number(task.filled || 0));
              const percent = Math.round((filled / capacity) * 100);
              const rewardBudget = Number(task.price || 0) * Number(task.workers || 0);
              const statusText = task.status === 'active' ? t('campaignStatusActive') : task.status === 'paused' ? t('campaignStatusPaused') : task.status === 'cancelled' ? t('campaignStatusCancelled') : t('campaignStatusClosed');
              return (
                <article key={task.id} className="al-card min-w-0 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--al-muted)]">{t(categoryKey(task.category))} · {new Date(task.created_at).toLocaleDateString()}</p><h3 className="mt-1 break-words text-base font-extrabold">{task.title}</h3></div><span className={'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ' + statusClass(task.status)}>{statusText}</span></div>
                  <div className="mt-4 flex items-center justify-between text-xs font-semibold"><span>{t('campaignWorkerProgress')}</span><span className="tabular-nums">{filled}/{capacity} · {percent}%</span></div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500" style={{ width: percent + '%' }} /></div>
                  <div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[9px] font-bold text-[var(--al-muted)]">{t('campaignRewardPerWorker')}</p><p className="mt-1 text-sm font-extrabold">{'$' + Number(task.price).toFixed(2)}</p></div><div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[9px] font-bold text-[var(--al-muted)]">{t('campaignRewardAllocation')}</p><p className="mt-1 text-sm font-extrabold">{'$' + rewardBudget.toFixed(2)}</p></div></div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--al-border)] pt-3 text-[11px] text-[var(--al-muted)]"><span>{t('campaignApproved')}: <strong className="text-emerald-700 dark:text-emerald-300">{approved}</strong></span><span>{t('campaignPendingReviews')}: <strong className="text-amber-700 dark:text-amber-300">{pending}</strong></span><span>{t('campaignRejected')}: <strong>{rejected}</strong></span></div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div><p className="al-page-eyebrow">{t('campaignWorkerProgress')}</p><h2 className="mt-1 text-xl font-extrabold">{t('campaignWorkerProgressTitle')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignWorkerProgressDescription')}</p></div>
        {tasks.length === 0 ? <div className="al-card p-5 text-sm text-[var(--al-muted)]">{t('campaignWorkerProgressEmpty')}</div> : (
          <div className="al-card overflow-hidden">
            <div className="hidden grid-cols-[minmax(0,1.6fr)_0.7fr_0.5fr_0.5fr_0.5fr] gap-3 border-b border-[var(--al-border)] bg-[var(--al-surface-soft)] px-4 py-3 text-[10px] font-bold uppercase tracking-wide text-[var(--al-muted)] sm:grid"><span>{t('campaigns')}</span><span>{t('campaignSlotsFilled')}</span><span>{t('campaignApproved')}</span><span>{t('campaignPendingReviews')}</span><span>{t('campaignRejected')}</span></div>
            {tasks.map((task) => {
              const taskSubs = subs.filter((item) => item.task_id === task.id);
              return <div key={task.id} className="grid gap-2 border-b border-[var(--al-border)] px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1.6fr)_0.7fr_0.5fr_0.5fr_0.5fr] sm:items-center sm:gap-3">
                <div className="min-w-0"><p className="truncate text-xs font-bold">{task.title}</p><p className="text-[10px] text-[var(--al-muted)]">{task.filled}/{task.workers} {t('campaignWorkerSlots')}</p></div><span className="text-xs font-semibold text-[var(--al-muted)] sm:hidden">{t('campaignSlotsFilled')}</span><span className="text-xs font-extrabold">{task.filled}/{task.workers}</span>
                <span className="text-xs"><span className="sm:hidden">{t('campaignApproved')}: </span><strong className="text-emerald-700 dark:text-emerald-300">{taskSubs.filter((item) => item.status === 'approved').length}</strong></span>
                <span className="text-xs"><span className="sm:hidden">{t('campaignPendingReviews')}: </span><strong className="text-amber-700 dark:text-amber-300">{taskSubs.filter((item) => item.status === 'on_review').length}</strong></span>
                <span className="text-xs"><span className="sm:hidden">{t('campaignRejected')}: </span><strong>{taskSubs.filter((item) => item.status === 'rejected').length}</strong></span>
              </div>;
            })}
          </div>
        )}
      </section>

      <section className="space-y-4"><div><p className="al-page-eyebrow">{t('reviewQueue')}</p><h2 className="mt-1 text-xl font-extrabold">{t('campaignSubmissionReview')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignSubmissionReviewDescription')}</p></div><ProofReview tasks={tasks} subs={subs} onChanged={() => load(false)} /></section>
    </div>
  );
}
 + metrics.openSlotValue.toFixed(2)}</p><p className="text-[10px] text-blue-700 dark:text-blue-300">USDT</p></div>
          </div>
          <p className="mt-4 text-[10px] leading-5 text-[var(--al-muted)]">{t('campaignSpendingNote')}</p>
        </article>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="al-page-eyebrow">{t('campaignOverview')}</p><h2 className="mt-1 text-xl font-extrabold">{t('yourCampaigns')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignOverviewDescription')}</p></div><span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface)] px-3 py-2 text-xs font-semibold text-[var(--al-muted)]">{tasks.length} {t('campaignTotalCount').toLowerCase()}</span></div>
        <div className="al-card grid gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_190px]"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('campaignSearchPlaceholder')} className="al-field min-h-11 text-sm" /><select value={filter} onChange={(event) => setFilter(event.target.value as CampaignStatus)} aria-label={t('campaignFilterStatus')} className="al-field min-h-11 text-sm">{filters.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
        {visibleTasks.length === 0 ? (
          <div className="al-card px-5 py-12 text-center"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><Icon path="M12 4v16m8-8H4" className="h-6 w-6" /></span><h3 className="mt-4 text-base font-extrabold">{tasks.length === 0 ? t('campaignNoCampaigns') : t('campaignNoMatches')}</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--al-muted)]">{tasks.length === 0 ? t('campaignNoCampaignsHelp') : t('campaignChangeFilterHelp')}</p>{tasks.length === 0 ? <Link href="/post-task" className="al-control al-control-primary mt-4">{t('createCampaign')}</Link> : <button type="button" onClick={() => { setFilter('all'); setSearch(''); }} className="al-control mt-4">{t('clearFilters')}</button>}</div>
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">
            {visibleTasks.map((task) => {
              const taskSubs = subs.filter((item) => item.task_id === task.id);
              const approved = taskSubs.filter((item) => item.status === 'approved').length;
              const pending = taskSubs.filter((item) => item.status === 'on_review').length;
              const rejected = taskSubs.filter((item) => item.status === 'rejected').length;
              const capacity = Math.max(1, Number(task.workers || 0));
              const filled = Math.min(capacity, Number(task.filled || 0));
              const percent = Math.round((filled / capacity) * 100);
              const rewardBudget = Number(task.price || 0) * Number(task.workers || 0);
              const statusText = task.status === 'active' ? t('campaignStatusActive') : task.status === 'paused' ? t('campaignStatusPaused') : task.status === 'cancelled' ? t('campaignStatusCancelled') : t('campaignStatusClosed');
              return (
                <article key={task.id} className="al-card min-w-0 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--al-muted)]">{t(categoryKey(task.category))} · {new Date(task.created_at).toLocaleDateString()}</p><h3 className="mt-1 break-words text-base font-extrabold">{task.title}</h3></div><span className={'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ' + statusClass(task.status)}>{statusText}</span></div>
                  <div className="mt-4 flex items-center justify-between text-xs font-semibold"><span>{t('campaignWorkerProgress')}</span><span className="tabular-nums">{filled}/{capacity} · {percent}%</span></div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500" style={{ width: percent + '%' }} /></div>
                  <div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[9px] font-bold text-[var(--al-muted)]">{t('campaignRewardPerWorker')}</p><p className="mt-1 text-sm font-extrabold">{'$' + Number(task.price).toFixed(2)}</p></div><div className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-[9px] font-bold text-[var(--al-muted)]">{t('campaignRewardAllocation')}</p><p className="mt-1 text-sm font-extrabold">{'$' + rewardBudget.toFixed(2)}</p></div></div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--al-border)] pt-3 text-[11px] text-[var(--al-muted)]"><span>{t('campaignApproved')}: <strong className="text-emerald-700 dark:text-emerald-300">{approved}</strong></span><span>{t('campaignPendingReviews')}: <strong className="text-amber-700 dark:text-amber-300">{pending}</strong></span><span>{t('campaignRejected')}: <strong>{rejected}</strong></span></div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div><p className="al-page-eyebrow">{t('campaignWorkerProgress')}</p><h2 className="mt-1 text-xl font-extrabold">{t('campaignWorkerProgressTitle')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignWorkerProgressDescription')}</p></div>
        {tasks.length === 0 ? <div className="al-card p-5 text-sm text-[var(--al-muted)]">{t('campaignWorkerProgressEmpty')}</div> : (
          <div className="al-card overflow-hidden">
            <div className="hidden grid-cols-[minmax(0,1.6fr)_0.7fr_0.5fr_0.5fr_0.5fr] gap-3 border-b border-[var(--al-border)] bg-[var(--al-surface-soft)] px-4 py-3 text-[10px] font-bold uppercase tracking-wide text-[var(--al-muted)] sm:grid"><span>{t('campaigns')}</span><span>{t('campaignSlotsFilled')}</span><span>{t('campaignApproved')}</span><span>{t('campaignPendingReviews')}</span><span>{t('campaignRejected')}</span></div>
            {tasks.map((task) => {
              const taskSubs = subs.filter((item) => item.task_id === task.id);
              return <div key={task.id} className="grid gap-2 border-b border-[var(--al-border)] px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1.6fr)_0.7fr_0.5fr_0.5fr_0.5fr] sm:items-center sm:gap-3">
                <div className="min-w-0"><p className="truncate text-xs font-bold">{task.title}</p><p className="text-[10px] text-[var(--al-muted)]">{task.filled}/{task.workers} {t('campaignWorkerSlots')}</p></div><span className="text-xs font-semibold text-[var(--al-muted)] sm:hidden">{t('campaignSlotsFilled')}</span><span className="text-xs font-extrabold">{task.filled}/{task.workers}</span>
                <span className="text-xs"><span className="sm:hidden">{t('campaignApproved')}: </span><strong className="text-emerald-700 dark:text-emerald-300">{taskSubs.filter((item) => item.status === 'approved').length}</strong></span>
                <span className="text-xs"><span className="sm:hidden">{t('campaignPendingReviews')}: </span><strong className="text-amber-700 dark:text-amber-300">{taskSubs.filter((item) => item.status === 'on_review').length}</strong></span>
                <span className="text-xs"><span className="sm:hidden">{t('campaignRejected')}: </span><strong>{taskSubs.filter((item) => item.status === 'rejected').length}</strong></span>
              </div>;
            })}
          </div>
        )}
      </section>

      <section className="space-y-4"><div><p className="al-page-eyebrow">{t('reviewQueue')}</p><h2 className="mt-1 text-xl font-extrabold">{t('campaignSubmissionReview')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignSubmissionReviewDescription')}</p></div><ProofReview tasks={tasks} subs={subs} onChanged={() => load(false)} /></section>
    </div>
  );
}
