'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile, triggerAutoApprovals } from '@/lib/profile';
import WorkerQualityBadge from '@/components/WorkerQualityBadge';
import AutoTranslate from '@/components/AutoTranslate';
import { readSavedTaskIds } from '@/lib/saved-tasks';
import { useWorkMode } from '@/lib/work-mode';

type DashboardTask = {
  id: string;
  title: string;
  details?: string | null;
  links?: { instruction?: string; url: string }[] | null;
  link?: string | null;
  proof_screenshot?: boolean;
  proof_text?: boolean;
  proof_screenshot_instruction?: string | null;
  proof_text_instruction?: string | null;
  price: number | string;
  workers: number;
  filled: number;
  category?: string;
  created_at: string;
  profiles?: { username?: string } | null;
};

type DashboardTransaction = {
  id: string;
  amount: number | string;
  type: string;
  note?: string | null;
  created_at: string;
};

type AnnouncementPreview = {
  id: string;
  message: string;
  created_at: string;
};

type CampaignSummary = {
  active: number;
  pending: number;
  spent: number;
};

type TaskPriceRelation = { price: number | string | null } | TaskPriceRelation[] | null;
type SubmissionWithTaskPrice = {
  task_id?: string;
  status: string;
  tasks: TaskPriceRelation;
};

function relatedTaskPrice(relation: TaskPriceRelation | undefined): number {
  if (Array.isArray(relation)) return relatedTaskPrice(relation[0]);
  return Number(relation?.price ?? 0);
}

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function buildEarningDays(transactions: DashboardTransaction[], count: 7 | 30, locale: string) {
  const today = new Date();
  const days = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    const key = localDateKey(date);
    const matching = transactions.filter((item) =>
      item.type === 'task_earning' &&
      Number(item.amount) > 0 &&
      localDateKey(new Date(item.created_at)) === key
    );

    days.push({
      key,
      label: date.toLocaleDateString(locale, {
        weekday: count === 7 ? 'short' : undefined,
        day: count === 30 ? 'numeric' : undefined,
        month: count === 30 ? 'short' : undefined
      }),
      amount: matching.reduce((total, item) => total + Number(item.amount), 0),
      tasks: matching.length
    });
  }

  return days;
}

function categoryKey(category?: string) {
  const keys: Record<string, string> = {
    youtube: 'categoryYoutube',
    facebook: 'categoryFacebook',
    telegram: 'categoryTelegram',
    website_visit: 'categoryWebsiteVisit',
    app_install: 'categoryAppInstall',
    social_media: 'categorySocialMedia'
  };
  return keys[category || ''] || 'categoryOther';
}

export default function Dashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [transactions, setTransactions] = useState<DashboardTransaction[]>([]);
  const [recent, setRecent] = useState<DashboardTransaction[]>([]);
  const [recommended, setRecommended] = useState<DashboardTask[]>([]);
  const [savedCount, setSavedCount] = useState(0);
  const [announcement, setAnnouncement] = useState<AnnouncementPreview | null>(null);
  const [campaignStats, setCampaignStats] = useState<CampaignSummary | null>(null);
  const [period, setPeriod] = useState<7 | 30>(7);
  const [error, setError] = useState('');
  const { t, lang } = useLang();
  const { mode } = useWorkMode();


  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || !active) return;

        triggerAutoApprovals(supabase);
        const currentProfile = await ensureProfile(supabase, user);
        if (!active) return;
        if (!currentProfile) {
          throw new Error('Profile could not be loaded. The database fix SQL may not have been run yet — see migration-3-fix.sql, then refresh this page.');
        }
        setProfile(currentProfile);

        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setHours(0, 0, 0, 0);
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);

        const [
          submissionsResult,
          withdrawalsResult,
          transactionsResult,
          tasksResult,
          announcementResult,
          campaignTasksResult
        ] = await Promise.all([
          supabase.from('submissions')
            .select('task_id, status, tasks(price)')
            .eq('worker', user.id),
          supabase.from('withdrawals')
            .select('amount, status')
            .eq('user', user.id),
          supabase.from('transactions')
            .select('id, amount, type, note, created_at')
            .eq('user', user.id)
            .gte('created_at', thirtyDaysAgo.toISOString())
            .order('created_at', { ascending: false })
            .limit(500),
          supabase.from('tasks')
            .select('id, title, details, links, link, proof_screenshot, proof_text, proof_screenshot_instruction, proof_text_instruction, price, workers, filled, category, created_at, poster, profiles:public_profiles!tasks_poster_fkey(username)')
            .eq('status', 'active')
            .order('created_at', { ascending: false })
            .limit(40),
          supabase.from('announcements')
            .select('id, message, created_at')
            .order('created_at', { ascending: false })
            .limit(1),
          supabase.from('tasks')
            .select('id, status, price, workers, filled, fee')
            .eq('poster', user.id)
        ]);

        if (submissionsResult.error) console.error('[dashboard] submissions:', submissionsResult.error.message);
        if (withdrawalsResult.error) console.error('[dashboard] withdrawals:', withdrawalsResult.error.message);
        if (transactionsResult.error) console.error('[dashboard] transactions:', transactionsResult.error.message);
        if (tasksResult.error) console.error('[dashboard] recommended tasks:', tasksResult.error.message);
        if (announcementResult.error) console.error('[dashboard] latest announcement:', announcementResult.error.message);
        if (campaignTasksResult.error) console.error('[dashboard] advertiser tasks:', campaignTasksResult.error.message);
        if (!active) return;

        const submissionRows = (submissionsResult.data || []) as SubmissionWithTaskPrice[];
        const submittedTaskIds = new Set(
          submissionRows
            .filter((item) => ['on_review', 'pending', 'approved'].includes(item.status))
            .map((item) => item.task_id)
            .filter((taskId): taskId is string => Boolean(taskId))
        );
        const withdrawalRows = withdrawalsResult.data || [];
        const transactionRows = (transactionsResult.data || []) as DashboardTransaction[];
        const todayKey = localDateKey(new Date());
        const approvedTasks = submissionRows.filter((item) => item.status === 'approved');
        const rejectedTasks = submissionRows.filter((item) => item.status === 'rejected');
        const pendingTasks = submissionRows.filter((item) => item.status === 'on_review');
        const reviewedTasks = approvedTasks.length + rejectedTasks.length;
        const approvalRate = reviewedTasks > 0
          ? Math.round((approvedTasks.length / reviewedTasks) * 1000) / 10
          : 0;
        const todayEarnings = transactionRows.filter((item) =>
          item.type === 'task_earning' &&
          Number(item.amount) > 0 &&
          localDateKey(new Date(item.created_at)) === todayKey
        );
        const completedWithdrawals = withdrawalRows.filter((item) => item.status === 'complete');

        setStats({
          approved: approvedTasks.length,
          review: pendingTasks.length,
          rejected: rejectedTasks.length,
          completedTasks: approvedTasks.length,
          approvalRate,
          verifiedPro: approvedTasks.length >= 5 && approvalRate >= 90,
          todayEarned: todayEarnings.reduce((total, item) => total + Number(item.amount), 0),
          todayTasks: todayEarnings.length,
          reviewAmount: pendingTasks.reduce((total, item) => total + relatedTaskPrice(item.tasks), 0),
          reviewTasks: pendingTasks.length,
          withdrawn: completedWithdrawals.reduce((total, item) => total + Number(item.amount), 0),
          payoutCount: completedWithdrawals.length
        });

        setTransactions(transactionRows);
        setRecent(transactionRows.slice(0, 6));
        setRecommended((tasksResult.data || [])
          .filter((task: any) => task.poster !== user.id && !submittedTaskIds.has(task.id) && Number(task.workers || 0) > Number(task.filled || 0))
          .slice(0, 4) as DashboardTask[]);
        setAnnouncement((announcementResult.data?.[0] || null) as AnnouncementPreview | null);

        const campaignTasks = campaignTasksResult.data || [];
        const campaignIds = campaignTasks.map((task) => task.id);
        let campaignSubmissions: SubmissionWithTaskPrice[] = [];

        if (campaignIds.length > 0) {
          const campaignSubmissionsResult = await supabase.from('submissions')
            .select('status, tasks(price)')
            .in('task_id', campaignIds);

          if (campaignSubmissionsResult.error) {
            console.error('[dashboard] advertiser submissions:', campaignSubmissionsResult.error.message);
          } else {
            campaignSubmissions = (campaignSubmissionsResult.data || []) as SubmissionWithTaskPrice[];
          }
        }

        if (!active) return;
        const approvedCampaignSubmissions = campaignSubmissions.filter((item) => item.status === 'approved');
        const approvedCampaignPayouts = approvedCampaignSubmissions.reduce(
          (total, item) => total + relatedTaskPrice(item.tasks), 0
        );
        const campaignFees = campaignTasks.reduce((total, item) => total + Number(item.fee || 0), 0);

        setCampaignStats({
          active: campaignTasks.filter((item) => item.status === 'active').length,
          pending: campaignSubmissions.filter((item) => item.status === 'on_review').length,
          spent: approvedCampaignPayouts + campaignFees
        });
      } catch (loadError: any) {
        console.error('[dashboard]', loadError);
        if (active) setError(loadError?.message || 'Something went wrong');
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const updateSaved = () => setSavedCount(readSavedTaskIds().length);
    updateSaved();
    window.addEventListener('al-saved-tasks-changed', updateSaved);
    window.addEventListener('storage', updateSaved);
    return () => {
      window.removeEventListener('al-saved-tasks-changed', updateSaved);
      window.removeEventListener('storage', updateSaved);
    };
  }, []);

  if (error) {
    return (
      <div className="al-card mx-auto max-w-2xl border-rose-200 p-6 dark:border-rose-900">
        <h2 className="text-lg font-bold text-rose-700 dark:text-rose-300">{t('dashboardLoadError')}</h2>
        <p className="mt-2 text-sm text-[var(--al-muted)]">{error}</p>
        <button type="button" onClick={() => location.reload()} className="al-control al-control-primary mt-4">
          {t('retry')}
        </button>
      </div>
    );
  }

  if (!profile || !stats) return <SkeletonPage />;

  if (!profile || !stats || !campaignStats) return <SkeletonPage />;

  const earningDays = buildEarningDays(transactions, period, lang === 'bn' ? 'bn-BD' : 'en-US');
  const earningTotal = earningDays.reduce((total, day) => total + day.amount, 0);
  const earningTaskCount = earningDays.reduce((total, day) => total + day.tasks, 0);
  const chartMax = Math.max(...earningDays.map((day) => day.amount), 0.01);
  const chartPoints = earningDays.map((day, index) => ({
    x: 18 + (index / Math.max(earningDays.length - 1, 1)) * 524,
    y: 126 - (day.amount / chartMax) * 92
  }));
  const chartLine = chartPoints.map((point) => point.x + ',' + point.y).join(' ');
  const chartArea = chartPoints.length > 0
    ? 'M ' + chartPoints[0].x + ',136 L ' + chartPoints.map((point) => point.x + ',' + point.y).join(' L ') + ' L ' + chartPoints[chartPoints.length - 1].x + ',136 Z'
    : '';
  const chartLabels = earningDays.filter((_, index) =>
    period === 7 || index === 0 || index === 29 || index % 5 === 0
  );

  const statusBadge: Record<string, string> = {
    active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    restricted: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    suspended: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
  };

  const actions = [
    { href: '/find-task', label: t('browseTasks'), detail: t('browseTasksDescription'), icon: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35', primary: true },
    { href: '/my-task', label: t('myTask'), detail: t('myTaskDescription'), icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2' },
    { href: '/withdraw', label: t('withdraw'), detail: t('withdrawDescription'), icon: 'M12 19V5m-7 7 7 7 7-7' },
    { href: '/post-task', label: t('postTask'), detail: t('postTaskDescription'), icon: 'M12 4v16m8-8H4' },
    { href: '/advertiser', label: t('advertiserDashboard'), detail: t('advertiserDashboardIntro'), icon: 'M3 4h18v16H3zM7 8h10M7 12h4m-4 4h10' }
  ];

  const announcementText = String(announcement?.message || '').trim();
  const announcementLines = announcementText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const announcementHasHeading = announcementLines.length > 1;
  const announcementTitle = announcementHasHeading ? announcementLines[0] : t('dashboardLatestAnnouncement');
  const announcementSummary = announcementHasHeading ? announcementLines.slice(1).join(' ') : announcementText;
  const announcementDate = announcement
    ? new Date(announcement.created_at).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';

  if (mode === 'advertiser') {
    return (
      <div className="al-enter space-y-6 pb-8">
        <section className="al-ambient-hero relative overflow-hidden rounded-[22px] p-5 text-white shadow-lg sm:p-7">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-5 -top-12 h-52 w-52 rounded-full border border-white/10" />
          <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-100/80">{t('advertiserWorkspace')}</p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('welcomeBack')}, {profile.name || profile.username}</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-blue-100/80">{t('advertiserDashboardIntro')}</p>
              <div className="mt-5 flex flex-wrap items-end gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-blue-100/80">{t('availableBalance')}</span>
                <span className="text-3xl font-extrabold tracking-tight tabular-nums">{'$' + Number(profile.balance || 0).toFixed(2)}</span>
                <span className="pb-1 text-xs font-bold text-blue-100">USDT</span>
              </div>
            </div>
            <Link href="/advertiser" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/35 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/15">
              {t('advertiserDashboard')} →
            </Link>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          <article className="al-card p-4 sm:p-5">
            <p className="text-xs font-semibold text-[var(--al-muted)]">{t('campaignActiveCount')}</p>
            <p className="mt-2 text-3xl font-extrabold tabular-nums">{campaignStats.active}</p>
            <p className="mt-1 text-[10px] text-[var(--al-muted)]">{t('campaignCreatedCount')}</p>
          </article>
          <article className="al-card p-4 sm:p-5">
            <p className="text-xs font-semibold text-[var(--al-muted)]">{t('pendingProofsToReview')}</p>
            <p className="mt-2 text-3xl font-extrabold tabular-nums">{campaignStats.pending}</p>
            <p className="mt-1 text-[10px] text-[var(--al-muted)]">{t('campaignPendingReviews')}</p>
          </article>
          <article className="al-card p-4 sm:p-5">
            <p className="text-xs font-semibold text-[var(--al-muted)]">{t('totalSpent')}</p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight tabular-nums">{'$' + campaignStats.spent.toFixed(2)}</p>
            <p className="mt-1 text-[10px] text-[var(--al-muted)]">USDT</p>
          </article>
        </section>

        <section className="al-card p-4 sm:p-5">
          <p className="al-page-eyebrow">{t('quickActions')}</p>
          <h2 className="mt-1 text-lg font-extrabold">{t('advertiserActionsTitle')}</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Link href="/post-task" className="flex min-h-14 items-center justify-between rounded-xl bg-gradient-to-r from-blue-700 to-cyan-600 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:-translate-y-0.5">
              <span>+ {t('postTask')}</span><span aria-hidden="true">→</span>
            </Link>
            <Link href="/advertiser" className="flex min-h-14 items-center justify-between rounded-xl border border-[var(--al-border)] px-4 py-3 text-sm font-extrabold transition hover:bg-[var(--al-surface-soft)]">
              <span>{t('reviewProofs')}</span><span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>

        {announcement && (
          <section className="al-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="al-page-eyebrow">{t('dashboardLatestAnnouncement')}</p>
              <span className="text-xs text-[var(--al-muted)]">{announcementDate}</span>
            </div>
            <h2 className="mt-2 text-base font-extrabold">{announcementHasHeading ? <AutoTranslate text={announcementTitle} /> : announcementTitle}</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--al-muted)]"><AutoTranslate text={announcementSummary.slice(0, 220)} />{announcementSummary.length > 220 ? '…' : ''}</p>
            <Link href="/announcements" className="mt-4 inline-flex text-xs font-bold text-blue-600 dark:text-blue-400">{t('announcementViewAll')} →</Link>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="al-enter space-y-7">
      <section className="al-ambient-hero relative overflow-hidden rounded-[22px] p-5 text-white shadow-lg sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-5 -top-12 h-52 w-52 rounded-full border border-white/10" />
        <div className="relative grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.92fr)] xl:items-stretch">
          <div className="flex min-w-0 flex-col">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-100/80">{t('workerWorkspace')}</p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('welcomeBack')}, {profile.name || profile.username}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-blue-100">
              <span>@{profile.username}</span>
              <span className="text-white/40">•</span>
              <span className={'rounded-full px-2.5 py-1 text-[11px] font-bold ' + (statusBadge[profile.status] || 'bg-white/15 text-white')}>{t(profile.status) || profile.status}</span>
              <WorkerQualityBadge verified={!!stats.verifiedPro} />
            </div>

            <div className="mt-5">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-100/80">{t('availableBalance')}</p>
              <div className="mt-1 flex flex-wrap items-end gap-2">
                <span className="text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">{'$' + Number(profile.balance || 0).toFixed(2)}</span>
                <span className="pb-1 text-sm font-bold text-blue-100">USDT</span>
              </div>
              <p className="mt-1 text-xs text-blue-100/75">{t('walletBalanceNote')}</p>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2">
              <Link href="/my-task" aria-label={t('today')} className="al-glass-stat min-w-0 rounded-xl p-3" data-tone="cyan">
                <p className="text-[10px] font-bold uppercase tracking-wide text-cyan-100/85">{t('today')}</p>
                <p className="mt-1 truncate text-lg font-extrabold tabular-nums sm:text-xl">{'$' + stats.todayEarned.toFixed(2)}</p>
                <p className="mt-0.5 text-[10px] text-blue-100/75">{stats.todayTasks} {t('taskCountLabel')}</p>
              </Link>
              <Link href="/my-task" aria-label={t('onReview')} className="al-glass-stat min-w-0 rounded-xl p-3" data-tone="amber">
                <p className="text-[10px] font-bold uppercase tracking-wide text-amber-100/90">{t('onReview')}</p>
                <p className="mt-1 truncate text-lg font-extrabold tabular-nums sm:text-xl">{'$' + stats.reviewAmount.toFixed(2)}</p>
                <p className="mt-0.5 text-[10px] text-blue-100/75">{stats.reviewTasks} {t('taskCountLabel')}</p>
              </Link>
              <Link href="/wallet" aria-label={t('paidOut')} className="al-glass-stat min-w-0 rounded-xl p-3" data-tone="violet">
                <p className="text-[10px] font-bold uppercase tracking-wide text-violet-100/90">{t('paidOut')}</p>
                <p className="mt-1 truncate text-lg font-extrabold tabular-nums sm:text-xl">{'$' + stats.withdrawn.toFixed(2)}</p>
                <p className="mt-0.5 text-[10px] text-blue-100/75">{stats.payoutCount} {t('payoutCountLabel')}</p>
              </Link>
            </div>

            {profile.status === 'restricted' && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/30 bg-amber-300/15 px-3 py-2.5 text-xs text-amber-50">
                <span className="font-semibold">{t('restrictedAccountNotice')}{profile.status_reason ? ' ' + profile.status_reason : ''}</span>
                <Link href="/support" className="shrink-0 font-bold underline underline-offset-2">{t('contactSupport')}</Link>
              </div>
            )}
          </div>

          <div className="al-chart-panel flex min-w-0 flex-col rounded-2xl border border-white/15 p-4 backdrop-blur-sm sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-100/80">{t('earningsOverview')}</p>
                <h2 className="mt-1 text-lg font-extrabold">{t('weeklyEarnings')}</h2>
              </div>
              <span className="al-live-indicator" aria-label="Live chart">
                <span className="al-live-indicator-dot" aria-hidden="true" />
                Live
              </span>
              <div className="inline-flex rounded-lg border border-white/15 bg-white/10 p-1" role="group" aria-label={t('earningsPeriod')}>
                <button type="button" onClick={() => setPeriod(7)} aria-pressed={period === 7}
                  className={'rounded-md px-2.5 py-1.5 text-[11px] font-bold transition ' + (period === 7 ? 'bg-white text-blue-800 shadow-sm' : 'text-blue-100 hover:bg-white/10')}>
                  {t('sevenDays')}
                </button>
                <button type="button" onClick={() => setPeriod(30)} aria-pressed={period === 30}
                  className={'rounded-md px-2.5 py-1.5 text-[11px] font-bold transition ' + (period === 30 ? 'bg-white text-blue-800 shadow-sm' : 'text-blue-100 hover:bg-white/10')}>
                  {t('thirtyDays')}
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
              <p className="text-2xl font-extrabold tracking-tight tabular-nums">+{'$' + earningTotal.toFixed(2)}</p>
              <p className="pb-1 text-xs font-semibold text-blue-100/80">{earningTaskCount} {t('taskCountLabel')}</p>
            </div>

            <div className="mt-2 min-h-[150px] flex-1">
              <svg viewBox="0 0 560 150" preserveAspectRatio="none" role="img" aria-label={t('earningsChartDescription')} className="h-36 w-full overflow-visible">
                <defs>
                  <linearGradient id="alEarningsFill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#67e8f9" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <line x1="18" y1="34" x2="542" y2="34" stroke="rgba(255,255,255,0.13)" strokeDasharray="4 6" />
                <line x1="18" y1="82" x2="542" y2="82" stroke="rgba(255,255,255,0.13)" strokeDasharray="4 6" />
                <line x1="18" y1="136" x2="542" y2="136" stroke="rgba(255,255,255,0.18)" />
                {chartArea && <path d={chartArea} fill="url(#alEarningsFill)" />}
                {chartLine && <polyline points={chartLine} fill="none" stroke="#a5f3fc" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
                {chartPoints.filter((_, index) => period === 7 || index === 0 || index === 29 || index % 5 === 0).map((point) => (
                  <g key={point.x}>
                    {point.x === chartPoints[chartPoints.length - 1]?.x && <circle cx={point.x} cy={point.y} r="8" className="al-chart-today-halo" />}
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={point.x === chartPoints[chartPoints.length - 1]?.x ? 4.5 : 3.5}
                      fill="#ffffff"
                      stroke="#0891b2"
                      strokeWidth="2"
                      className={point.x === chartPoints[chartPoints.length - 1]?.x ? 'al-chart-today-point' : undefined}
                    />
                  </g>
                ))}
              </svg>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[10px] font-medium text-blue-100/70">
              {chartLabels.map((day) => <span key={day.key}>{day.label}</span>)}
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="al-page-eyebrow">{t('workspaceShortcuts')}</p>
            <h2 className="mt-1 text-lg font-extrabold tracking-tight">{t('quickActions')}</h2>
          </div>
          <Link href="/profile" className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">{t('manageProfile')} →</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {actions.map((action) => (
            <Link key={action.href} href={action.href} className={'group flex items-center gap-3 rounded-2xl border p-4 transition duration-150 hover:-translate-y-0.5 hover:shadow-md ' + (action.primary ? 'border-blue-200 bg-blue-50/70 dark:border-blue-900 dark:bg-blue-950/35' : 'border-[var(--al-border)] bg-[var(--al-surface)]')}>
              <span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' + (action.primary ? 'bg-blue-600 text-white' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)]')}>
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d={action.icon} />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold">{action.label}</span>
                <span className="mt-1 block text-[11px] leading-5 text-[var(--al-muted)]">{action.detail}</span>
              </span>
              <span className="text-sm text-[var(--al-muted)] transition group-hover:translate-x-0.5">→</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
        <div className="al-card min-w-0 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="al-page-eyebrow">{t('forYou')}</p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight">{t('recommendedTasks')}</h2>
            </div>
            <Link href="/find-task" className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">{t('viewAllTasks')} →</Link>
          </div>

          {recommended.length === 0 ? (
            <div className="mt-4 rounded-xl bg-[var(--al-surface-soft)] p-5 text-center">
              <p className="text-sm font-semibold">{t('noRecommendedTasks')}</p>
              <p className="mt-1 text-xs text-[var(--al-muted)]">{t('checkTaskMarketplace')}</p>
              <Link href="/find-task" className="al-control al-control-primary mt-3">{t('browseTasks')}</Link>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[var(--al-border)]">
              {recommended.map((task) => {
                const remaining = Math.max(Number(task.workers || 0) - Number(task.filled || 0), 0);
                const taskLinks = Array.isArray(task.links) && task.links.length > 0
                  ? task.links
                  : task.link ? [{ instruction: '', url: task.link }] : [];
                return (
                  <article key={task.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                    <Link href="/find-task" className="flex flex-wrap items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">↗</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold"><AutoTranslate text={task.title} /></span>
                        <span className="mt-1 block text-[11px] text-[var(--al-muted)]">{t(categoryKey(task.category))} · {t('by')} @{task.profiles?.username || t('advertiser')}</span>
                      </span>
                      <span className="text-right">
                        <span className="block text-sm font-extrabold text-emerald-700 dark:text-emerald-300">{'
            </div>
          )}
        </div>

        <div className="al-card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="al-page-eyebrow">{t('yourCollection')}</p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight">{t('savedTasks')}</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{t('savedTasksDescription')}</p>
            </div>
            <span className="flex h-10 min-w-10 items-center justify-center rounded-xl bg-amber-50 px-2 text-sm font-extrabold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">{savedCount}</span>
          </div>
          <Link href="/find-task?view=saved" className="mt-5 inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-[var(--al-border)] px-3 text-xs font-bold transition hover:bg-[var(--al-surface-soft)]">
            {t('openSavedTasks')} →
          </Link>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="al-card min-w-0 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="al-page-eyebrow">{t('accountActivity')}</p>
              <h2 className="mt-1 text-base font-extrabold">{t('recentActivity')}</h2>
            </div>
            <Link href="/wallet" className="text-xs font-bold text-blue-600 dark:text-blue-400">{t('wallet')} →</Link>
          </div>
          {recent.length === 0 ? (
            <p className="mt-5 rounded-xl bg-[var(--al-surface-soft)] p-4 text-sm text-[var(--al-muted)]">{t('noRecentActivity')}</p>
          ) : (
            <div className="mt-3 divide-y divide-[var(--al-border)]">
              {recent.map((transaction) => (
                <div key={transaction.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold capitalize">{String(transaction.type || '').replace(/_/g, ' ')}</span>
                    <span className="mt-1 block text-[10px] text-[var(--al-muted)]">{new Date(transaction.created_at).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US')}</span>
                  </span>
                  <span className={'shrink-0 text-sm font-extrabold tabular-nums ' + (Number(transaction.amount) >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300')}>
                    {Number(transaction.amount) >= 0 ? '+' : ''}{Number(transaction.amount).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <article className="al-card flex min-w-0 flex-col overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-blue-700 via-cyan-500 to-sky-400" />
          <div className="flex flex-1 flex-col p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="al-page-eyebrow">{t('dashboardLatestAnnouncement')}</p>
              {announcement && <span className="text-[11px] font-medium text-[var(--al-muted)]">{announcementDate}</span>}
            </div>
            {announcement ? (
              <>
                <h2 className="mt-3 text-lg font-extrabold leading-snug">{announcementHasHeading ? <AutoTranslate text={announcementTitle} /> : announcementTitle}</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--al-muted)]"><AutoTranslate text={announcementSummary.slice(0, 220)} />{announcementSummary.length > 220 ? '…' : ''}</p>
              </>
            ) : (
              <div className="mt-5 rounded-xl bg-[var(--al-surface-soft)] p-4 text-sm text-[var(--al-muted)]">{t('noLatestAnnouncement')}</div>
            )}
            <Link href="/announcements" className="mt-auto inline-flex pt-5 text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
              {t('announcementViewAll')} →
            </Link>
          </div>
        </article>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-4 py-4">
        <div>
          <p className="text-sm font-extrabold">{t('needHelpWithTasks')}</p>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('supportCanHelp')}</p>
        </div>
        <Link href="/support" className="al-control">{t('contactSupport')} →</Link>
      </section>
    </div>
  );
}
 + Number(task.price).toFixed(2)}</span>
                        <span className="mt-1 block text-[10px] text-[var(--al-muted)]">{remaining} {t('slotsLeft')}</span>
                      </span>
                    </Link>
                    {task.details && (
                      <p className="whitespace-pre-wrap pl-12 text-xs leading-5 text-[var(--al-muted)]">
                        <AutoTranslate text={task.details} />
                      </p>
                    )}
                    {taskLinks.length > 0 && (
                      <div className="space-y-1 pl-12">
                        {taskLinks.map((taskLink, index) => (
                          <div key={index} className="text-xs">
                            {taskLink.instruction && (
                              <p className="whitespace-pre-wrap font-medium text-[var(--al-muted)]">
                                <AutoTranslate text={taskLink.instruction} />
                              </p>
                            )}
                            <a href={taskLink.url} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-blue-600 underline dark:text-blue-400">
                              {taskLink.url}
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                    {(task.proof_screenshot || task.proof_text || task.proof_screenshot_instruction || task.proof_text_instruction) && (
                      <div className="space-y-1 pl-12 text-xs leading-5 text-[var(--al-muted)]">
                        {task.proof_screenshot && (
                          <p className="whitespace-pre-wrap">
                            <strong>{t('screenshot')}:</strong>{' '}
                            {task.proof_screenshot_instruction ? <AutoTranslate text={task.proof_screenshot_instruction} /> : t('screenshotRequired')}
                          </p>
                        )}
                        {task.proof_text && (
                          <p className="whitespace-pre-wrap">
                            <strong>{t('text')}:</strong>{' '}
                            {task.proof_text_instruction ? <AutoTranslate text={task.proof_text_instruction} /> : t('textRequired')}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div className="al-card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="al-page-eyebrow">{t('yourCollection')}</p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight">{t('savedTasks')}</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{t('savedTasksDescription')}</p>
            </div>
            <span className="flex h-10 min-w-10 items-center justify-center rounded-xl bg-amber-50 px-2 text-sm font-extrabold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">{savedCount}</span>
          </div>
          <Link href="/find-task?view=saved" className="mt-5 inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-[var(--al-border)] px-3 text-xs font-bold transition hover:bg-[var(--al-surface-soft)]">
            {t('openSavedTasks')} →
          </Link>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="al-card min-w-0 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="al-page-eyebrow">{t('accountActivity')}</p>
              <h2 className="mt-1 text-base font-extrabold">{t('recentActivity')}</h2>
            </div>
            <Link href="/wallet" className="text-xs font-bold text-blue-600 dark:text-blue-400">{t('wallet')} →</Link>
          </div>
          {recent.length === 0 ? (
            <p className="mt-5 rounded-xl bg-[var(--al-surface-soft)] p-4 text-sm text-[var(--al-muted)]">{t('noRecentActivity')}</p>
          ) : (
            <div className="mt-3 divide-y divide-[var(--al-border)]">
              {recent.map((transaction) => (
                <div key={transaction.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold capitalize">{String(transaction.type || '').replace(/_/g, ' ')}</span>
                    <span className="mt-1 block text-[10px] text-[var(--al-muted)]">{new Date(transaction.created_at).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US')}</span>
                  </span>
                  <span className={'shrink-0 text-sm font-extrabold tabular-nums ' + (Number(transaction.amount) >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300')}>
                    {Number(transaction.amount) >= 0 ? '+' : ''}{Number(transaction.amount).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <article className="al-card flex min-w-0 flex-col overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-blue-700 via-cyan-500 to-sky-400" />
          <div className="flex flex-1 flex-col p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="al-page-eyebrow">{t('dashboardLatestAnnouncement')}</p>
              {announcement && <span className="text-[11px] font-medium text-[var(--al-muted)]">{announcementDate}</span>}
            </div>
            {announcement ? (
              <>
                <h2 className="mt-3 text-lg font-extrabold leading-snug">{announcementHasHeading ? <AutoTranslate text={announcementTitle} /> : announcementTitle}</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--al-muted)]"><AutoTranslate text={announcementSummary.slice(0, 220)} />{announcementSummary.length > 220 ? '…' : ''}</p>
              </>
            ) : (
              <div className="mt-5 rounded-xl bg-[var(--al-surface-soft)] p-4 text-sm text-[var(--al-muted)]">{t('noLatestAnnouncement')}</div>
            )}
            <Link href="/announcements" className="mt-auto inline-flex pt-5 text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
              {t('announcementViewAll')} →
            </Link>
          </div>
        </article>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-4 py-4">
        <div>
          <p className="text-sm font-extrabold">{t('needHelpWithTasks')}</p>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('supportCanHelp')}</p>
        </div>
        <Link href="/support" className="al-control">{t('contactSupport')} →</Link>
      </section>
    </div>
  );
}
