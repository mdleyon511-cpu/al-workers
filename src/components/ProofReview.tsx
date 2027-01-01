'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { notifyBalanceChanged } from '@/lib/profile';
import AutoApproveBadge from '@/components/AutoApproveBadge';
import WorkerQualityBadge from '@/components/WorkerQualityBadge';
import AutoTranslate from '@/components/AutoTranslate';
import AuthorizedProofImage from '@/components/AuthorizedProofImage';

type ReviewStatus = 'all' | 'on_review' | 'approved' | 'rejected';

type WorkerStats = {
  verified_pro: boolean;
  approval_rate: number;
  completed_tasks: number;
};

export default function ProofReview({
  tasks,
  subs,
  onChanged,
  adminMode = false
}: {
  tasks: any[];
  subs: any[];
  onChanged: () => void | Promise<void>;
  adminMode?: boolean;
}) {
  const [zoom, setZoom] = useState('');
  const [busyId, setBusyId] = useState('');
  const [taskBusyId, setTaskBusyId] = useState('');
  const [statusFilter, setStatusFilter] = useState<ReviewStatus>('all');
  const [expandedTaskId, setExpandedTaskId] = useState('');
  const [expandedSubmissionId, setExpandedSubmissionId] = useState('');
  const [search, setSearch] = useState('');
  const [workerStats, setWorkerStats] = useState<Record<string, WorkerStats>>({});
  const [rejectingId, setRejectingId] = useState('');
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [reportingId, setReportingId] = useState('');
  const [reportReasons, setReportReasons] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const { t } = useLang();

  useEffect(() => {
    let active = true;
    const workerIds = Array.from(new Set<string>((subs || [])
      .map((item: any) => String(item.worker || ''))
      .filter((id: string) => id.length > 0)));

    if (workerIds.length === 0) {
      setWorkerStats({});
      return () => { active = false; };
    }

    (async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase.rpc('get_worker_quality_stats', { p_workers: workerIds });
        if (error) {
          console.error('[ProofReview] worker stats:', error.message);
          return;
        }

        if (active) {
          const next: Record<string, WorkerStats> = {};
          (data || []).forEach((item: any) => {
            next[item.worker_id] = {
              verified_pro: !!item.verified_pro,
              approval_rate: Number(item.approval_rate || 0),
              completed_tasks: Number(item.completed_tasks || 0)
            };
          });
          setWorkerStats(next);
        }
      } catch (error) {
        console.error('[ProofReview] worker stats failed:', error);
      }
    })();

    return () => { active = false; };
  }, [subs]);

  const counts = useMemo(() => ({
    all: subs.length,
    on_review: subs.filter((item) => item.status === 'on_review').length,
    approved: subs.filter((item) => item.status === 'approved').length,
    rejected: subs.filter((item) => item.status === 'rejected').length
  }), [subs]);

  const filteredSubs = useMemo(() => {
    const term = search.trim().toLowerCase();
    return subs.filter((item) => {
      const statusMatch = statusFilter === 'all' || item.status === statusFilter;
      const searchMatch = !term ||
        String(item.tasks?.title || '').toLowerCase().includes(term) ||
        String(item.profiles?.username || '').toLowerCase().includes(term);
      return statusMatch && searchMatch;
    });
  }, [subs, statusFilter, search]);

  async function approve(id: string) {
    setBusyId(id);
    setFeedback((current) => ({ ...current, [id]: '' }));
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('approve_submission', { p_submission: id });
      if (error) {
        setFeedback((current) => ({ ...current, [id]: '❌ ' + error.message }));
        return;
      }
      notifyBalanceChanged();
      setFeedback((current) => ({ ...current, [id]: '✅ ' + t('submissionApproved') }));
      await onChanged();
    } catch (error: any) {
      setFeedback((current) => ({ ...current, [id]: '❌ ' + (error?.message || t('actionFailed')) }));
    } finally {
      setBusyId('');
    }
  }

  async function reject(id: string) {
    setBusyId(id);
    setFeedback((current) => ({ ...current, [id]: '' }));
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('reject_submission', {
        p_submission: id,
        p_reason: (rejectReasons[id] || '').trim()
      });
      if (error) {
        setFeedback((current) => ({ ...current, [id]: '❌ ' + error.message }));
        return;
      }
      setRejectingId('');
      setRejectReasons((current) => ({ ...current, [id]: '' }));
      setFeedback((current) => ({ ...current, [id]: '✅ ' + t('submissionRejected') }));
      await onChanged();
    } catch (error: any) {
      setFeedback((current) => ({ ...current, [id]: '❌ ' + (error?.message || t('actionFailed')) }));
    } finally {
      setBusyId('');
    }
  }

  async function changeTaskPause(taskId: string, paused: boolean) {
    setTaskBusyId(taskId);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc(adminMode ? 'admin_set_task_paused' : 'set_task_paused', {
        p_task: taskId,
        p_paused: paused
      });
      if (error) {
        setFeedback((current) => ({ ...current, ['task-' + taskId]: '❌ ' + error.message }));
        return;
      }
      await onChanged();
    } catch (error: any) {
      setFeedback((current) => ({ ...current, ['task-' + taskId]: '❌ ' + (error?.message || t('actionFailed')) }));
    } finally {
      setTaskBusyId('');
    }
  }

  async function cancelTask(task: any) {
    const unusedSlots = Math.max(0, Number(task.workers) - Number(task.filled));
    if (unusedSlots <= 0 || !window.confirm(t('confirmCancelTask'))) return;

    setTaskBusyId(task.id);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc('cancel_and_refund_task', {
        p_task: task.id
      });
      if (error) {
        setFeedback((current) => ({ ...current, ['task-' + task.id]: '❌ ' + error.message }));
        return;
      }
      notifyBalanceChanged();
      setFeedback((current) => ({
        ...current,
        ['task-' + task.id]: t('taskCancelled') + ' ' + Number(data || 0).toFixed(2) + ' USDT'
      }));
      await onChanged();
    } catch (error: any) {
      setFeedback((current) => ({ ...current, ['task-' + task.id]: '❌ ' + (error?.message || t('actionFailed')) }));
    } finally {
      setTaskBusyId('');
    }
  }

  async function report(sub: any) {
    const reason = (reportReasons[sub.id] || '').trim();
    if (!reason) {
      setFeedback((current) => ({ ...current, [sub.id]: '❌ ' + t('reportReasonRequired') }));
      return;
    }

    setBusyId(sub.id);
    setFeedback((current) => ({ ...current, [sub.id]: '' }));
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('report_user', {
        p_reported: sub.worker,
        p_task: sub.task_id,
        p_reason: reason
      });
      if (error) {
        setFeedback((current) => ({ ...current, [sub.id]: '❌ ' + error.message }));
        return;
      }
      setReportingId('');
      setReportReasons((current) => ({ ...current, [sub.id]: '' }));
      setFeedback((current) => ({ ...current, [sub.id]: '✅ ' + t('reportSubmitted') }));
    } catch (error: any) {
      setFeedback((current) => ({ ...current, [sub.id]: '❌ ' + (error?.message || t('actionFailed')) }));
    } finally {
      setBusyId('');
    }
  }

  const filters: { value: ReviewStatus; label: string }[] = [
    { value: 'on_review', label: t('pending') },
    { value: 'approved', label: t('approved') },
    { value: 'rejected', label: t('rejected') },
    { value: 'all', label: t('allStatuses') }
  ];

  return (
    <div className="space-y-6">
      {tasks.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="al-page-eyebrow">{t('advertiserWorkspace')}</p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight">{t('managePostedTasks')}</h2>
              <p className="mt-1 text-xs text-[var(--al-muted)]">{t('managePostedTasksDescription')}</p>
            </div>
            <span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface)] px-3 py-2 text-xs font-semibold text-[var(--al-muted)]">
              {tasks.length} {t('postedTasks')}
            </span>
          </div>

          <div className="space-y-2">
            {tasks.map((task) => {
              const unusedSlots = Math.max(0, Number(task.workers) - Number(task.filled));
              const pendingCount = subs.filter((sub) => sub.task_id === task.id && sub.status === 'on_review').length;
              const approvedCount = subs.filter((sub) => sub.task_id === task.id && sub.status === 'approved').length;
              const isBusy = taskBusyId === task.id;

              return (
                <article key={task.id} className="al-card min-w-0 overflow-hidden">
                  <button type="button" aria-expanded={expandedTaskId === task.id}
                    onClick={() => setExpandedTaskId((current) => current === task.id ? '' : task.id)}
                    className="flex w-full min-w-0 items-center gap-3 px-3 py-3 text-left transition hover:bg-[var(--al-surface-soft)] sm:px-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                      <span className="text-xs font-extrabold">T</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold"><AutoTranslate text={task.title} /></span>
                      <span className="mt-1 block text-[10px] text-[var(--al-muted)]">{new Date(task.created_at).toLocaleDateString()}</span>
                    </span>
                    <span className="hidden min-w-[74px] text-right sm:block">
                      <span className="block text-[9px] font-bold text-[var(--al-muted)]">{t('taskReward')}</span>
                      <span className="mt-1 block whitespace-nowrap text-sm font-extrabold text-emerald-700 dark:text-emerald-300">{'$' + Number(task.price).toFixed(2)} <span className="text-[9px]">USDT</span></span>
                    </span>
                    <span className="min-w-[68px] text-right">
                      <span className="block text-[9px] font-bold text-[var(--al-muted)]">{t('remainingSlots')}</span>
                      <span className="mt-1 block text-sm font-extrabold tabular-nums">{unusedSlots}/{task.workers}</span>
                    </span>
                    <span className="min-w-[58px] text-right">
                      <span className="block text-[9px] font-bold text-[var(--al-muted)]">{t('pendingReviewCount')}</span>
                      <span className="mt-1 block text-sm font-extrabold tabular-nums text-amber-700 dark:text-amber-300">{pendingCount}</span>
                    </span>
                    <span className={'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ' + (task.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : task.status === 'paused'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300')}>
                      {t(task.status) || task.status}
                    </span>
                    <span className="text-[var(--al-muted)]" aria-hidden="true">{expandedTaskId === task.id ? '−' : '→'}</span>
                  </button>
                  <div className={expandedTaskId === task.id ? 'border-t border-[var(--al-border)] p-4 sm:p-5' : 'hidden'}>
                  {task.details && (
                    <p className="mt-3 whitespace-pre-wrap text-xs leading-5 text-[var(--al-muted)]">
                      <AutoTranslate text={task.details} />
                    </p>
                  )}
                  {Array.isArray(task.links) && task.links.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {task.links.map((taskLink: { instruction?: string; url?: string }, index: number) => (
                        <div key={index} className="rounded-xl border border-[var(--al-border)] p-3">
                          {taskLink.instruction && (
                            <p className="mb-2 whitespace-pre-wrap text-xs font-semibold">
                              <AutoTranslate text={taskLink.instruction} />
                            </p>
                          )}
                          {taskLink.url && (
                            <a href={taskLink.url} target="_blank" rel="noopener noreferrer" className="break-all text-xs font-bold text-blue-600 underline dark:text-blue-400">
                              {taskLink.url}
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {(!Array.isArray(task.links) || task.links.length === 0) && task.link && (
                    <div className="mt-3 rounded-xl border border-[var(--al-border)] p-3">
                      <a href={task.link} target="_blank" rel="noopener noreferrer" className="break-all text-xs font-bold text-blue-600 underline dark:text-blue-400">
                        {task.link}
                      </a>
                    </div>
                  )}
                  {(task.proof_screenshot || task.proof_text || task.proof_screenshot_instruction || task.proof_text_instruction) && (
                    <div className="mt-3 rounded-xl border border-[var(--al-border)] p-3">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{t('proofRequirements')}</p>
                      {(task.proof_screenshot || task.proof_screenshot_instruction) && (
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-5">
                          <strong>{t('screenshot')}:</strong>{' '}
                          {task.proof_screenshot_instruction ? <AutoTranslate text={task.proof_screenshot_instruction} /> : t('screenshotRequired')}
                        </p>
                      )}
                      {(task.proof_text || task.proof_text_instruction) && (
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-5">
                          <strong>{t('text')}:</strong>{' '}
                          {task.proof_text_instruction ? <AutoTranslate text={task.proof_text_instruction} /> : t('textRequired')}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[var(--al-surface-soft)] p-3">
                    <div>
                      <p className="text-[9px] font-bold text-[var(--al-muted)]">{t('taskReward')}</p>
                      <p className="mt-1 text-sm font-extrabold">{'$' + Number(task.price).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-bold text-[var(--al-muted)]">{t('remainingSlots')}</p>
                      <p className="mt-1 text-sm font-extrabold">{unusedSlots}/{task.workers}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-bold text-[var(--al-muted)]">{t('pendingReviewCount')}</p>
                      <p className="mt-1 text-sm font-extrabold text-amber-700 dark:text-amber-300">{pendingCount}</p>
                    </div>
                    <div className="col-span-3 flex items-center justify-between border-t border-[var(--al-border)] pt-2 text-[10px] text-[var(--al-muted)]">
                      <span>{t('approved')}: {approvedCount}</span>
                      <span>{t('filledSlots')}: {task.filled}/{task.workers}</span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {task.status === 'active' && (
                      <button type="button" disabled={isBusy} onClick={() => changeTaskPause(task.id, true)}
                        className="al-control min-h-9 rounded-lg border-amber-200 px-3 text-xs text-amber-700 disabled:opacity-50 dark:border-amber-900 dark:text-amber-300">
                        {t('pauseTask')}
                      </button>
                    )}
                    {task.status === 'paused' && (
                      <button type="button" disabled={isBusy} onClick={() => changeTaskPause(task.id, false)}
                        className="al-control min-h-9 rounded-lg border-blue-200 px-3 text-xs text-blue-700 disabled:opacity-50 dark:border-blue-900 dark:text-blue-300">
                        {t('resumeTask')}
                      </button>
                    )}
                    {!adminMode && (task.status === 'active' || task.status === 'paused') && unusedSlots > 0 && (
                      <button type="button" disabled={isBusy} onClick={() => cancelTask(task)}
                        className="al-control min-h-9 rounded-lg border-rose-200 px-3 text-xs text-rose-700 disabled:opacity-50 dark:border-rose-900 dark:text-rose-300">
                        {t('cancelAndRefund')}
                      </button>
                    )}
                  </div>

                  {feedback['task-' + task.id] && (
                    <p role="status" aria-live="polite" className={'al-feedback mt-3 rounded-lg p-2.5 text-xs font-semibold ' + (feedback['task-' + task.id].startsWith('✅') ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/45 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/45 dark:text-rose-300')}>{feedback['task-' + task.id]}</p>
                  )}
                  {task.status === 'cancelled' && pendingCount > 0 && (
                    <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{t('cancelledPendingReview')}</p>
                  )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="al-page-eyebrow">{t('reviewQueue')}</p>
            <h2 className="mt-1 text-lg font-extrabold tracking-tight">{t('taskSubmissions')}</h2>
            <p className="mt-1 text-xs text-[var(--al-muted)]">{t('reviewQueueDescription')}</p>
          </div>
          <span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface)] px-3 py-2 text-xs font-semibold text-[var(--al-muted)]">
            {counts.on_review} {t('pendingReviewCount')}
          </span>
        </div>

        <div className="al-card space-y-3 p-3 sm:p-4">
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[var(--al-muted)]">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                <circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" strokeLinecap="round" />
              </svg>
            </span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('searchWorkerOrTask')} aria-label={t('searchWorkerOrTask')}
              className="al-field min-h-11 pl-10 text-sm" />
          </div>

          <div className="flex flex-wrap gap-2">
            {filters.map((filter) => (
              <button key={filter.value} type="button" onClick={() => setStatusFilter(filter.value)} aria-pressed={statusFilter === filter.value}
                className={'rounded-full border px-3 py-2 text-xs font-bold transition ' + (statusFilter === filter.value
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-[var(--al-border)] bg-[var(--al-surface)] text-[var(--al-muted)] hover:border-blue-300')}>
                {filter.label} <span className="ml-1 opacity-75">{counts[filter.value]}</span>
              </button>
            ))}
          </div>
        </div>

        {filteredSubs.length === 0 ? (
          <div className="al-card px-5 py-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">✓</span>
            <h3 className="mt-3 text-sm font-extrabold">{subs.length === 0 ? t('noSubmissions') : t('noMatchingSubmissions')}</h3>
            <p className="mt-1 text-xs text-[var(--al-muted)]">{t('reviewQueueEmptyHelp')}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredSubs.map((sub) => {
              const stats = workerStats[sub.worker];
              const isBusy = busyId === sub.id;
              const pending = sub.status === 'on_review';

              return (
                <article key={sub.id} className="al-card min-w-0 overflow-hidden">
                  <div className="overflow-hidden">
                    <button type="button" aria-expanded={expandedSubmissionId === sub.id}
                      onClick={() => setExpandedSubmissionId((current) => current === sub.id ? '' : sub.id)}
                      className="flex w-full min-w-0 items-center gap-3 px-3 py-3 text-left transition hover:bg-[var(--al-surface-soft)] sm:px-4">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300">
                        <span className="text-xs font-extrabold">@</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-extrabold">{sub.tasks?.title ? <AutoTranslate text={sub.tasks.title} /> : t('taskSubmission')}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[var(--al-muted)]">
                          <span>@{sub.profiles?.username || 'worker'}</span>
                          <WorkerQualityBadge verified={!!stats?.verified_pro} />
                        </span>
                      </span>
                      <span className="hidden min-w-[78px] text-right sm:block">
                        <span className="block text-[9px] font-bold text-[var(--al-muted)]">{t('taskReward')}</span>
                        <span className="mt-1 block text-sm font-extrabold text-emerald-700 dark:text-emerald-300">{'$' + Number(sub.tasks?.price || 0).toFixed(2)}</span>
                      </span>
                      <span className="hidden min-w-[108px] text-right sm:block">
                        <span className="block text-[9px] font-bold text-[var(--al-muted)]">{t('submittedOn')}</span>
                        <span className="mt-1 block text-[11px] font-semibold">{new Date(sub.created_at).toLocaleDateString()}</span>
                      </span>
                      <span className={'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ' + (pending
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                        : sub.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300')}>
                        {t(sub.status === 'on_review' ? 'onReview' : sub.status) || sub.status}
                      </span>
                      <span className="text-[var(--al-muted)]" aria-hidden="true">{expandedSubmissionId === sub.id ? '−' : '→'}</span>
                    </button>
                    <div className={expandedSubmissionId === sub.id ? 'border-t border-[var(--al-border)] p-4 sm:p-5' : 'hidden'}>
                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[var(--al-surface-soft)] p-3">
                      <div>
                        <p className="text-[9px] font-bold text-[var(--al-muted)]">{t('taskReward')}</p>
                        <p className="mt-1 text-base font-extrabold text-emerald-700 dark:text-emerald-300">{'$' + Number(sub.tasks?.price || 0).toFixed(2)} <span className="text-[10px]">USDT</span></p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] font-bold text-[var(--al-muted)]">{t('submittedOn')}</p>
                        <p className="mt-1 text-xs font-bold">{new Date(sub.created_at).toLocaleString()}</p>
                      </div>
                      {stats && (
                        <>
                          <div className="border-t border-[var(--al-border)] pt-2">
                            <p className="text-[9px] font-bold text-[var(--al-muted)]">{t('workerApprovalRate')}</p>
                            <p className="mt-1 text-xs font-extrabold">{stats.approval_rate.toFixed(1)}%</p>
                          </div>
                          <div className="border-t border-[var(--al-border)] pt-2 text-right">
                            <p className="text-[9px] font-bold text-[var(--al-muted)]">{t('workerCompletedTasks')}</p>
                            <p className="mt-1 text-xs font-extrabold">{stats.completed_tasks}</p>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="mt-4 space-y-3">
                      {sub.tasks?.details && (
                        <p className="whitespace-pre-wrap text-xs leading-5 text-[var(--al-muted)]">
                          <AutoTranslate text={sub.tasks.details} />
                        </p>
                      )}
                      {Array.isArray(sub.tasks?.links) && sub.tasks.links.length > 0 && (
                        <div className="space-y-2">
                          {sub.tasks.links.map((taskLink: { instruction?: string; url?: string }, index: number) => (
                            <div key={index} className="rounded-xl border border-[var(--al-border)] p-3">
                              {taskLink.instruction && (
                                <p className="mb-2 whitespace-pre-wrap text-xs font-semibold">
                                  <AutoTranslate text={taskLink.instruction} />
                                </p>
                              )}
                              {taskLink.url && (
                                <a href={taskLink.url} target="_blank" rel="noopener noreferrer" className="break-all text-xs font-bold text-blue-600 underline dark:text-blue-400">
                                  {taskLink.url}
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {(!Array.isArray(sub.tasks?.links) || sub.tasks.links.length === 0) && sub.tasks?.link && (
                        <div className="rounded-xl border border-[var(--al-border)] p-3">
                          <a href={sub.tasks.link} target="_blank" rel="noopener noreferrer" className="break-all text-xs font-bold text-blue-600 underline dark:text-blue-400">
                            {sub.tasks.link}
                          </a>
                        </div>
                      )}
                      {(sub.tasks?.proof_screenshot || sub.tasks?.proof_text || sub.tasks?.proof_screenshot_instruction || sub.tasks?.proof_text_instruction) && (
                        <div className="rounded-xl border border-[var(--al-border)] p-3">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{t('proofRequirements')}</p>
                          {(sub.tasks?.proof_screenshot || sub.tasks?.proof_screenshot_instruction) && (
                            <p className="mt-2 whitespace-pre-wrap text-xs leading-5">
                              <strong>{t('screenshot')}:</strong>{' '}
                              {sub.tasks?.proof_screenshot_instruction ? <AutoTranslate text={sub.tasks.proof_screenshot_instruction} /> : t('screenshotRequired')}
                            </p>
                          )}
                          {(sub.tasks?.proof_text || sub.tasks?.proof_text_instruction) && (
                            <p className="mt-2 whitespace-pre-wrap text-xs leading-5">
                              <strong>{t('text')}:</strong>{' '}
                              {sub.tasks?.proof_text_instruction ? <AutoTranslate text={sub.tasks.proof_text_instruction} /> : t('textRequired')}
                            </p>
                          )}
                        </div>
                      )}
                      {sub.screenshot_url && (
                        <div>
                          <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{t('screenshotProof')}</p>
                          <AuthorizedProofImage value={sub.screenshot_url} onZoom={setZoom} label={t('viewFullSize')} />
                        </div>
                      )}
                      {sub.text_proof && (
                        <div>
                          <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{t('textProof')}</p>
                          <p className="whitespace-pre-wrap break-words rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3 text-xs leading-5">{sub.text_proof}</p>
                        </div>
                      )}
                      {sub.status === 'rejected' && sub.reject_reason && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/35">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">{t('rejectReason')}</p>
                          <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-rose-800 dark:text-rose-200"><AutoTranslate text={sub.reject_reason} /></p>
                        </div>
                      )}
                      {sub.tasks?.status === 'cancelled' && pending && (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{t('cancelledPendingReview')}</p>
                      )}
                    </div>

                    {pending && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--al-border)] pt-3">
                        <span className="text-[10px] font-semibold text-[var(--al-muted)]">{t('autoApproval')}</span>
                        <AutoApproveBadge createdAt={sub.created_at} />
                      </div>
                    )}

                    {feedback[sub.id] && (
                      <p role="status" aria-live="polite" className={'al-feedback mt-3 rounded-lg p-2.5 text-xs font-semibold ' + (feedback[sub.id].startsWith('✅') ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/45 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/45 dark:text-rose-300')}>
                        {feedback[sub.id]}
                      </p>
                    )}

                    {pending && (
                      <div className="mt-4 space-y-3">
                        {rejectingId === sub.id ? (
                          <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/25">
                            <label className="block text-xs font-bold text-rose-800 dark:text-rose-200">
                              {t('rejectReason')} ({t('optional')})
                              <textarea value={rejectReasons[sub.id] || ''} onChange={(event) => setRejectReasons((current) => ({ ...current, [sub.id]: event.target.value }))}
                                rows={3} placeholder={t('rejectReasonPlaceholder')} className="al-field mt-2 resize-y bg-white text-xs dark:bg-slate-950" />
                            </label>
                            <div className="flex flex-wrap gap-2">
                              <button type="button" disabled={isBusy} onClick={() => reject(sub.id)} className="al-control min-h-9 rounded-lg border-rose-200 px-3 text-xs font-bold text-rose-700 disabled:opacity-50 dark:border-rose-900 dark:text-rose-300">
                                {isBusy ? t('processing') : t('confirmReject')}
                              </button>
                              <button type="button" disabled={isBusy} onClick={() => setRejectingId('')} className="al-control min-h-9 rounded-lg px-3 text-xs">{t('cancel')}</button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" disabled={isBusy} onClick={() => approve(sub.id)}
                              className="al-control al-control-primary min-h-10 flex-1 rounded-xl text-xs disabled:opacity-50">
                              {isBusy ? t('processing') : '✓ ' + t('approve')}
                            </button>
                            <button type="button" disabled={isBusy} onClick={() => { setFeedback((current) => ({ ...current, [sub.id]: '' })); setRejectingId(sub.id); }}
                              className="al-control min-h-10 flex-1 rounded-xl border-rose-200 text-xs font-bold text-rose-700 disabled:opacity-50 dark:border-rose-900 dark:text-rose-300">
                              {t('reject')}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {sub.status === 'rejected' && (
                      <div className="mt-4 border-t border-[var(--al-border)] pt-3">
                        {reportingId === sub.id ? (
                          <div className="space-y-2">
                            <label className="block text-xs font-bold">
                              {t('reportReason')}
                              <textarea value={reportReasons[sub.id] || ''} onChange={(event) => setReportReasons((current) => ({ ...current, [sub.id]: event.target.value }))}
                                rows={2} placeholder={t('reportReasonPlaceholder')} className="al-field mt-2 resize-y text-xs" />
                            </label>
                            <div className="flex gap-2">
                              <button type="button" disabled={isBusy} onClick={() => report(sub)} className="al-control min-h-9 rounded-lg border-orange-200 px-3 text-xs font-bold text-orange-700 disabled:opacity-50 dark:border-orange-900 dark:text-orange-300">
                                {isBusy ? t('processing') : t('submitReport')}
                              </button>
                              <button type="button" disabled={isBusy} onClick={() => setReportingId('')} className="al-control min-h-9 rounded-lg px-3 text-xs">{t('cancel')}</button>
                            </div>
                          </div>
                        ) : (
                          <button type="button" onClick={() => { setFeedback((current) => ({ ...current, [sub.id]: '' })); setReportingId(sub.id); }}
                            className="text-xs font-bold text-orange-700 hover:underline dark:text-orange-300">
                            ⚑ {t('reportWorker')}
                          </button>
                        )}
                      </div>
                    )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {zoom && (
        <div role="dialog" aria-modal="true" aria-label={t('proofImagePreview')} className="al-modal-overlay fixed inset-0 z-[100] flex items-center justify-center p-4">
          <button type="button" aria-label={t('close')} onClick={() => setZoom('')} className="al-modal-backdrop absolute inset-0 cursor-zoom-out bg-slate-950/85" />
          <div className="al-modal-panel relative z-10 max-h-full max-w-5xl rounded-2xl border border-white/15 bg-slate-900 p-3 shadow-2xl">
            <button type="button" onClick={() => setZoom('')} className="mb-2 ml-auto flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-lg text-white hover:bg-white/20" aria-label={t('close')}>×</button>
            <img src={zoom} alt={t('proofImagePreview')} className="max-h-[78vh] max-w-full rounded-lg object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}

