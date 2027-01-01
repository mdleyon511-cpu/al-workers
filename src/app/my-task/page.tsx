'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import AutoTranslate from '@/components/AutoTranslate';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile, triggerAutoApprovals } from '@/lib/profile';
import ProofReview from '@/components/ProofReview';
import AuthorizedProofImage from '@/components/AuthorizedProofImage';
import AutoApproveBadge from '@/components/AutoApproveBadge';
import { useWorkMode } from '@/lib/work-mode';

type SubmissionFilter = 'all' | 'on_review' | 'approved' | 'rejected';

function relatedTaskPrice(relation: unknown): number {
  if (Array.isArray(relation)) return relatedTaskPrice(relation[0]);
  if (relation === null || typeof relation !== 'object' || !('price' in relation)) return 0;
  return Number((relation as { price?: number | string | null }).price ?? 0);
}

function Icon({ path, className = 'h-4 w-4' }: { path: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>
  );
}

export default function MyTask() {
  const [mySubs, setMySubs] = useState<any[]>([]);
  const [postedSubs, setPostedSubs] = useState<any[]>([]);
  const [postedTasks, setPostedTasks] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<SubmissionFilter>('all');
  const [expandedSubmissionId, setExpandedSubmissionId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState('');
  const { t } = useLang();
  const { mode } = useWorkMode();
  const isAdvertiser = mode === 'advertiser';
  const activeWorkspace = isAdvertiser ? 'posted' : 'mine';
  const tRef = useRef(t);
  tRef.current = t;

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    else setRefreshing(true);
    setError('');

    try {
      const supabase = createClient();
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) {
        setMySubs([]);
        setPostedSubs([]);
        setPostedTasks([]);
        return;
      }

      triggerAutoApprovals(supabase);
      const profile = await ensureProfile(supabase, user);
      if (!profile) throw new Error(tRef.current('profileLoadError'));

      const [mineResult, tasksResult] = await Promise.all([
        supabase.from('submissions')
          .select('*, tasks(id, title, details, links, link, price, poster, status, created_at, proof_screenshot, proof_text, proof_screenshot_instruction, proof_text_instruction, profiles:public_profiles!tasks_poster_fkey(username))')
          .eq('worker', profile.id)
          .order('created_at', { ascending: false }),
        supabase.from('tasks')
          .select('id, title, details, links, link, price, workers, filled, status, created_at, fee, proof_screenshot, proof_text, proof_screenshot_instruction, proof_text_instruction')
          .eq('poster', profile.id)
          .order('created_at', { ascending: false })
      ]);

      if (mineResult.error) throw mineResult.error;
      if (tasksResult.error) throw tasksResult.error;

      const taskList = tasksResult.data || [];
      setMySubs(mineResult.data || []);
      setPostedTasks(taskList);

      const taskIds = taskList.map((item) => item.id);
      if (taskIds.length > 0) {
        const { data: posted, error: postedError } = await supabase.from('submissions')
          .select('*, tasks(title, details, links, link, price, status, proof_screenshot, proof_text, proof_screenshot_instruction, proof_text_instruction), profiles:public_profiles!submissions_worker_fkey(username)')
          .in('task_id', taskIds)
          .order('created_at', { ascending: false });

        if (postedError) throw postedError;
        setPostedSubs(posted || []);
      } else {
        setPostedSubs([]);
      }
    } catch (loadError: any) {
      console.error('[my-task] load failed:', loadError);
      setError(loadError?.message || tRef.current('taskHistoryLoadError'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const loadTask = window.setTimeout(() => { void load(true); }, 0);
    return () => window.clearTimeout(loadTask);
  }, [load]);

  const advertiserStats = useMemo(() => {
    const approvedPayouts = postedSubs
      .filter((sub) => sub.status === 'approved')
      .reduce((total, sub) => total + relatedTaskPrice(sub.tasks), 0);
    const campaignFees = postedTasks.reduce((total, task) => total + Number(task.fee || 0), 0);

    return {
      active: postedTasks.filter((task) => task.status === 'active').length,
      pending: postedSubs.filter((sub) => sub.status === 'on_review').length,
      spent: approvedPayouts + campaignFees
    };
  }, [postedTasks, postedSubs]);

  const myCounts = useMemo(() => ({
    all: mySubs.length,
    on_review: mySubs.filter((item) => item.status === 'on_review').length,
    approved: mySubs.filter((item) => item.status === 'approved').length,
    rejected: mySubs.filter((item) => item.status === 'rejected').length
  }), [mySubs]);

  const visibleSubs = useMemo(() => {
    const term = search.trim().toLowerCase();
    return mySubs.filter((item) => {
      const statusMatch = statusFilter === 'all' || item.status === statusFilter;
      const searchMatch = !term ||
        String(item.tasks?.title || '').toLowerCase().includes(term) ||
        String(item.tasks?.profiles?.username || '').toLowerCase().includes(term);
      return statusMatch && searchMatch;
    });
  }, [mySubs, statusFilter, search]);

  const filters: { value: SubmissionFilter; label: string }[] = [
    { value: 'all', label: t('allStatuses') },
    { value: 'on_review', label: t('onReview') },
    { value: 'approved', label: t('approved') },
    { value: 'rejected', label: t('rejected') }
  ];

  if (loading) return <SkeletonPage />;

  return (
    <div className="al-enter space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="al-page-eyebrow">{isAdvertiser ? t('advertiserWorkspace') : t('myTaskEyebrow')}</p>
          <h1 className="al-page-title mt-1">{isAdvertiser ? t('postedTasks') : t('myTask')}</h1>
          <p className="al-page-description max-w-2xl">{isAdvertiser ? t('managePostedTasksDescription') : t('myTaskIntro')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdvertiser ? (
            <Link href="/post-task" className="al-control al-control-primary min-h-10 rounded-xl px-4 text-xs">
              <span aria-hidden="true">+</span> {t('postJob')}
            </Link>
          ) : (
            <Link href="/find-task" className="al-control al-control-primary min-h-10 rounded-xl px-4 text-xs">
              {t('browseTasks')} <span aria-hidden="true">→</span>
            </Link>
          )}
          <button type="button" onClick={() => void load(false)} disabled={refreshing}
            className="al-control min-h-10 rounded-xl px-3 text-xs disabled:opacity-50">
            <Icon path="M20 7v5h-5M4 17v-5h5m-3.1-3.1A7 7 0 0118.4 7L20 12M4 12l1.6 5a7 7 0 0012.5-1.9" />
            {refreshing ? t('refreshing') : t('refresh')}
          </button>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          <p className="font-bold">{t('taskHistoryLoadError')}</p>
          <p className="mt-1 break-words text-xs">{error}</p>
          <button type="button" onClick={() => void load(false)} className="mt-3 text-xs font-bold underline">{t('retry')}</button>
        </div>
      )}

      {!isAdvertiser && (
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: t('totalSubmissions'), value: myCounts.all, tone: 'blue', icon: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01' },
          { label: t('onReview'), value: myCounts.on_review, tone: 'amber', icon: 'M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z' },
          { label: t('approved'), value: myCounts.approved, tone: 'green', icon: 'm5 12 4 4L19 6' },
          { label: t('rejected'), value: myCounts.rejected, tone: 'rose', icon: 'M6 6l12 12M18 6L6 18' }
        ].map((item) => (
          <article key={item.label} className="al-card flex items-center gap-3 p-3.5 sm:p-4">
            <span className={'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ' + (item.tone === 'blue'
              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
              : item.tone === 'amber'
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                : item.tone === 'green'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300')}>
              <Icon path={item.icon} className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0">
              <span className="block text-[10px] font-semibold text-[var(--al-muted)]">{item.label}</span>
              <span className="mt-0.5 block text-xl font-extrabold tabular-nums">{item.value}</span>
            </span>
          </article>
        ))}
      </section>

      )}

      {isAdvertiser && (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <article className="al-card flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
              <Icon path="M3 4h18v16H3zM7 8h10M7 12h4m-4 4h10" />
            </span>
            <span>
              <span className="block text-[10px] font-semibold text-[var(--al-muted)]">{t('campaignActiveCount')}</span>
              <span className="mt-0.5 block text-xl font-extrabold tabular-nums">{advertiserStats.active}</span>
            </span>
          </article>
          <article className="al-card flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              <Icon path="M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </span>
            <span>
              <span className="block text-[10px] font-semibold text-[var(--al-muted)]">{t('pendingProofsToReview')}</span>
              <span className="mt-0.5 block text-xl font-extrabold tabular-nums">{advertiserStats.pending}</span>
            </span>
          </article>
          <article className="al-card flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              <Icon path="M12 2v20m5-16H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
            </span>
            <span>
              <span className="block text-[10px] font-semibold text-[var(--al-muted)]">{t('totalSpent')}</span>
              <span className="mt-0.5 block text-xl font-extrabold tabular-nums">
                {'$' + advertiserStats.spent.toFixed(2)} <span className="text-[10px]">USDT</span>
              </span>
            </span>
          </article>
        </section>
      )}

      <section className="space-y-4">
        {activeWorkspace === 'mine' && (
          <div className="space-y-4">
            <div className="al-card space-y-3 p-3.5 sm:p-4">
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[var(--al-muted)]">
                  <Icon path="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35" />
                </span>
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('searchTaskOrAdvertiser')} aria-label={t('searchTaskOrAdvertiser')}
                  className="al-field min-h-11 pl-10 text-sm" />
              </div>
              <div className="flex flex-wrap gap-2">
                {filters.map((filter) => (
                  <button key={filter.value} type="button" onClick={() => setStatusFilter(filter.value)} aria-pressed={statusFilter === filter.value}
                    className={'rounded-full border px-3 py-2 text-xs font-bold transition ' + (statusFilter === filter.value
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-[var(--al-border)] bg-[var(--al-surface)] text-[var(--al-muted)] hover:border-blue-300')}>
                    {filter.label} <span className="ml-1 opacity-75">{myCounts[filter.value]}</span>
                  </button>
                ))}
              </div>
            </div>

            {visibleSubs.length === 0 ? (
              <div className="al-card px-5 py-12 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                  <Icon path="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" className="h-6 w-6" />
                </span>
                <h2 className="mt-4 text-base font-extrabold">{mySubs.length === 0 ? t('noSubmissionsYet') : t('noMatchingSubmissions')}</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--al-muted)]">{mySubs.length === 0 ? t('noSubmissionsHelp') : t('adjustSubmissionFilters')}</p>
                {mySubs.length === 0 ? (
                  <Link href="/find-task" className="al-control al-control-primary mt-4">{t('browseTasks')}</Link>
                ) : (
                  <button type="button" onClick={() => { setSearch(''); setStatusFilter('all'); }} className="al-control mt-4">{t('clearFilters')}</button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {visibleSubs.map((sub) => (
                  <article key={sub.id} className="al-card min-w-0 overflow-hidden">
                    <div className="overflow-hidden">
                      <button type="button" aria-expanded={expandedSubmissionId === sub.id}
                        onClick={() => setExpandedSubmissionId((current) => current === sub.id ? '' : sub.id)}
                        className="flex w-full min-w-0 items-center gap-3 px-3 py-3 text-left transition hover:bg-[var(--al-surface-soft)] sm:px-4">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                          <Icon path="M4 6h16M4 12h10M4 18h7" className="h-[18px] w-[18px]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-extrabold leading-5">{sub.tasks?.title ? <AutoTranslate text={sub.tasks.title} /> : t('taskSubmission')}</span>
                          <span className="mt-1 block truncate text-[10px] text-[var(--al-muted)]">{t('postedBy')} @{sub.tasks?.profiles?.username || t('advertiser')}</span>
                        </span>
                        <span className="hidden min-w-[78px] text-right sm:block">
                          <span className="block text-[9px] font-bold text-[var(--al-muted)]">{t('taskReward')}</span>
                          <span className="mt-1 block text-sm font-extrabold text-emerald-700 dark:text-emerald-300">{'$' + Number(sub.tasks?.price || 0).toFixed(2)}</span>
                        </span>
                        <span className="hidden min-w-[105px] text-right sm:block">
                          <span className="block text-[9px] font-bold text-[var(--al-muted)]">{t('submittedOn')}</span>
                          <span className="mt-1 block text-[11px] font-semibold">{new Date(sub.created_at).toLocaleDateString()}</span>
                        </span>
                        <StatusBadge status={sub.status} t={t} />
                        <span className="text-[var(--al-muted)]" aria-hidden="true">{expandedSubmissionId === sub.id ? '−' : '→'}</span>
                      </button>
                      <div className={expandedSubmissionId === sub.id ? 'border-t border-[var(--al-border)] p-4 sm:p-5' : 'hidden'}>
                      {sub.tasks?.details && (
                        <p className="mt-3 whitespace-pre-wrap text-xs leading-5 text-[var(--al-muted)]">
                          <AutoTranslate text={sub.tasks.details} />
                        </p>
                      )}
                      {Array.isArray(sub.tasks?.links) && sub.tasks.links.length > 0 && (
                        <div className="mt-3 space-y-2">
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
                      {!Array.isArray(sub.tasks?.links) && sub.tasks?.link && (
                        <div className="mt-3 rounded-xl border border-[var(--al-border)] p-3">
                          <a href={sub.tasks.link} target="_blank" rel="noopener noreferrer" className="break-all text-xs font-bold text-blue-600 underline dark:text-blue-400">
                            {sub.tasks.link}
                          </a>
                        </div>
                      )}

                      <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[var(--al-surface-soft)] p-3">
                        <div>
                          <p className="text-[9px] font-bold text-[var(--al-muted)]">{t('taskReward')}</p>
                          <p className="mt-1 text-lg font-extrabold text-emerald-700 dark:text-emerald-300">{'$' + Number(sub.tasks?.price || 0).toFixed(2)} <span className="text-[10px]">USDT</span></p>
                        </div>
                        <div className="text-right">
                          <p className="text-[9px] font-bold text-[var(--al-muted)]">{t('submittedOn')}</p>
                          <p className="mt-1 text-xs font-bold">{new Date(sub.created_at).toLocaleDateString()}</p>
                        </div>
                      </div>

                      {sub.status === 'on_review' && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 dark:border-amber-900 dark:bg-amber-950/25">
                          <span className="text-[10px] font-bold text-amber-800 dark:text-amber-200">{t('autoApprovalWindow')}</span>
                          <AutoApproveBadge createdAt={sub.created_at} />
                        </div>
                      )}

                      <div className="mt-4 space-y-3">
                        {(sub.tasks?.proof_screenshot || sub.tasks?.proof_text || sub.tasks?.proof_screenshot_instruction || sub.tasks?.proof_text_instruction) && (
                          <div className="rounded-xl border border-[var(--al-border)] p-3">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{t('taskRequirements')}</p>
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
                            <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{t('yourScreenshotProof')}</p>
                            <AuthorizedProofImage value={sub.screenshot_url} onZoom={setZoom} label={t('screenshotProof')} />
                          </div>
                        )}
                        {sub.text_proof && (
                          <div>
                            <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{t('yourTextProof')}</p>
                            <p className="whitespace-pre-wrap break-words rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3 text-xs leading-5">{sub.text_proof}</p>
                          </div>
                        )}
                        {sub.status === 'rejected' && (
                          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/35">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">{t('rejectionFeedback')}</p>
                            <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-rose-800 dark:text-rose-200">{sub.reject_reason ? <AutoTranslate text={sub.reject_reason} /> : t('noRejectionReason')}</p>
                          </div>
                        )}
                        {sub.tasks?.status === 'cancelled' && sub.status === 'on_review' && (
                          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{t('cancelledPendingReview')}</p>
                        )}
                        {sub.status === 'approved' && (
                          <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200">
                            ✓ {t('submissionApprovedInfo')}
                          </p>
                        )}
                      </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {activeWorkspace === 'posted' && (
          postedTasks.length === 0 ? (
            <div className="al-card px-5 py-12 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                <Icon path="M12 4v16m8-8H4" className="h-6 w-6" />
              </span>
              <h2 className="mt-4 text-base font-extrabold">{t('noPostedTasksYet')}</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--al-muted)]">{t('noPostedTasksHelp')}</p>
              <Link href="/post-task" className="al-control al-control-primary mt-4"><span aria-hidden="true">+</span> {t('postJob')}</Link>
            </div>
          ) : (
            <ProofReview tasks={postedTasks} subs={postedSubs} onChanged={() => load(false)} />
          )
        )}
      </section>

      {zoom && (
        <div role="dialog" aria-modal="true" aria-label={t('proofImagePreview')} className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <button type="button" aria-label={t('close')} onClick={() => setZoom('')} className="absolute inset-0 cursor-zoom-out bg-slate-950/85" />
          <div className="relative z-10 max-h-full max-w-5xl rounded-2xl border border-white/15 bg-slate-900 p-3 shadow-2xl">
            <button type="button" onClick={() => setZoom('')} className="mb-2 ml-auto flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-lg text-white hover:bg-white/20" aria-label={t('close')}>×</button>
            <img src={zoom} alt={t('proofImagePreview')} className="max-h-[78vh] max-w-full rounded-lg object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status, t }: { status: string; t: (key: string) => string }) {
  const classes = status === 'on_review'
    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
    : status === 'approved'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
      : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
  return (
    <span className={'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ' + classes}>
      {t(status === 'on_review' ? 'onReview' : status)}
    </span>
  );
}
