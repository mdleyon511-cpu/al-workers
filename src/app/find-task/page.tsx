'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import AutoTranslate from '@/components/AutoTranslate';
import { ensureProfile } from '@/lib/profile';
import { readSavedTaskIds, toggleSavedTaskId } from '@/lib/saved-tasks';
import { DEFAULT_TASK_CATEGORY_IDS, loadTaskCategoryIds } from '@/lib/task-categories';

type Task = {
  id: string;
  title: string;
  details: string;
  price: number | string;
  workers: number;
  filled: number;
  category?: string;
  status: string;
  poster: string;
  created_at: string;
  links?: { instruction?: string; url: string }[] | null;
  link?: string | null;
  proof_screenshot?: boolean;
  proof_text?: boolean;
  proof_screenshot_instruction?: string;
  proof_text_instruction?: string;
  profiles?: { username?: string } | null;
};

const ALLOWED_PROOF_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const PROOF_FILE_EXTENSION: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

const categories = [
  { value: 'all', key: 'allCategories' },
  { value: 'youtube', key: 'categoryYoutube' },
  { value: 'facebook', key: 'categoryFacebook' },
  { value: 'telegram', key: 'categoryTelegram' },
  { value: 'website_visit', key: 'categoryWebsiteVisit' },
  { value: 'app_install', key: 'categoryAppInstall' },
  { value: 'social_media', key: 'categorySocialMedia' },
  { value: 'other', key: 'categoryOther' }
];

function categoryKey(category?: string) {
  return categories.find((item) => item.value === category)?.key || 'categoryOther';
}

function parseLinks(task: Task): { instruction?: string; url: string }[] {
  if (Array.isArray(task.links) && task.links.length > 0) return task.links;
  if (task.link) return [{ instruction: '', url: task.link }];
  return [];
}

function Icon({ path, className = 'h-4 w-4' }: { path: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>
  );
}

export default function FindTask() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activeCategoryIds, setActiveCategoryIds] = useState<string[]>([...DEFAULT_TASK_CATEGORY_IDS]);
  const [sort, setSort] = useState('newest');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [submittedTasks, setSubmittedTasks] = useState<Record<string, string>>({});
  const [submissionNotice, setSubmissionNotice] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [shotFile, setShotFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [textProof, setTextProof] = useState('');
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [myId, setMyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [fileInputKey, setFileInputKey] = useState(0);
  const requestVersion = useRef(0);
  const { t } = useLang();

  useEffect(() => {
    let active = true;
    void loadTaskCategoryIds(createClient()).then((ids) => {
      if (active) setActiveCategoryIds(ids);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const categoryTask = window.setTimeout(() => {
      if (selectedCategory !== 'all' && !activeCategoryIds.includes(selectedCategory)) {
        setSelectedCategory('all');
      }
    }, 0);
    return () => window.clearTimeout(categoryTask);
  }, [activeCategoryIds, selectedCategory]);

  useEffect(() => {
    const updateSaved = () => setSavedIds(readSavedTaskIds());
    updateSaved();
    window.addEventListener('al-saved-tasks-changed', updateSaved);
    window.addEventListener('storage', updateSaved);
    return () => {
      window.removeEventListener('al-saved-tasks-changed', updateSaved);
      window.removeEventListener('storage', updateSaved);
    };
  }, []);

  useEffect(() => {
    const queryTask = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'saved') {
        setSavedOnly(true);
        setSelectedCategory('all');
        setSearchTerm('');
      }
    }, 0);
    return () => window.clearTimeout(queryTask);
  }, []);

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setLoadError('');

    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (version !== requestVersion.current) return;

      let currentUserId = '';
      if (user) {
        const p = await ensureProfile(supabase, user);
        currentUserId = p?.id || user.id;
      }
      if (version !== requestVersion.current) return;
      setMyId(currentUserId);

      let query = supabase
        .from('tasks')
        .select('*, profiles:public_profiles!tasks_poster_fkey(username)')
        .eq('status', 'active');

      if (selectedCategory !== 'all') query = query.eq('category', selectedCategory);
      if (searchTerm.trim()) query = query.ilike('title', '%' + searchTerm.trim() + '%');

      if (sort === 'paying') query = query.order('price', { ascending: false }).order('created_at', { ascending: false });
      else query = query.order('created_at', { ascending: false });

      const { data, error } = await query;
      if (error) throw error;
      if (version !== requestVersion.current) return;

      const rows = (data || []) as Task[];
      if (sort === 'slots') {
        rows.sort((a, b) =>
          (Number(b.workers || 0) - Number(b.filled || 0)) -
          (Number(a.workers || 0) - Number(a.filled || 0))
        );
      }
      const current: Record<string, string> = {};
      if (user) {
        const { data: mine, error: mineError } = await supabase
          .from('submissions')
          .select('task_id, status')
          .eq('worker', user.id)
          .in('status', ['on_review', 'pending', 'approved']);

        if (mineError) throw mineError;
        (mine || []).forEach((item) => { current[item.task_id] = item.status; });
      }

      if (version !== requestVersion.current) return;
      setSubmittedTasks(current);
      setTasks(rows.filter((task) => task.poster !== currentUserId && !current[task.id]));
    } catch (error: any) {
      console.error('[find-task] load failed:', error);
      if (version === requestVersion.current) {
        setTasks([]);
        setLoadError(error?.message || t('taskLoadError'));
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [sort, selectedCategory, searchTerm, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 220);
    return () => {
      window.clearTimeout(timer);
      requestVersion.current += 1;
    };
  }, [load, refreshKey]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const visibleTasks = useMemo(() => {
    const available = tasks.filter((task) => task.poster !== myId && !submittedTasks[task.id]);
    return savedOnly ? available.filter((task) => savedIds.includes(task.id)) : available;
  }, [tasks, myId, submittedTasks, savedOnly, savedIds]);

  function toggleSaved(taskId: string) {
    setSavedIds(toggleSavedTaskId(taskId));
  }

  function openTask(taskId: string) {
    setMessages({});
    setOpen((current) => current === taskId ? null : taskId);
    setShotFile(null);
    setPreview('');
    setTextProof('');
    setFileInputKey((current) => current + 1);
  }

  function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_PROOF_MIME_TYPES.has(file.type)) {
      setMessages((current) => ({ ...current, [open || 'form']: '❌ ' + t('invalidFile') }));
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessages((current) => ({ ...current, [open || 'form']: '❌ ' + t('fileTooLarge') }));
      event.target.value = '';
      return;
    }

    setMessages((current) => ({ ...current, [open || 'form']: '' }));
    setShotFile(file);
    setPreview(URL.createObjectURL(file));
  }

  async function uploadScreenshot(): Promise<string> {
    if (!shotFile) return '';
    setUploading(true);

    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setMessages((current) => ({ ...current, [open || 'form']: t('loginRequiredToSubmit') }));
        return '';
      }

      const safeBaseName = shotFile.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'screenshot';
      const extension = PROOF_FILE_EXTENSION[shotFile.type];
      const path = user.id + '/' + Date.now() + '-' + crypto.randomUUID() + '-' + safeBaseName + '.' + extension;
      const { error } = await supabase.storage.from('proofs').upload(path, shotFile, {
        cacheControl: '3600',
        contentType: shotFile.type,
        upsert: false
      });

      if (error) {
        setMessages((current) => ({ ...current, [open || 'form']: '❌ ' + error.message }));
        return '';
      }

      // Store only the Storage object path. The preview/review UI creates short-lived signed URLs.
      return path;
    } finally {
      setUploading(false);
    }
  }

  async function submit(task: Task) {
    const taskMessage = (value: string) => setMessages((current) => ({ ...current, [task.id]: value }));
    taskMessage('');

    if (!myId) {
      taskMessage(t('loginRequiredToSubmit'));
      return;
    }
    if (submittedTasks[task.id]) {
      taskMessage('❌ ' + t('alreadySubmitted'));
      return;
    }
    if (task.proof_screenshot && !shotFile) {
      taskMessage('❌ ' + t('screenshotProofRequired'));
      return;
    }
    if (task.proof_text && !textProof.trim()) {
      taskMessage('❌ ' + t('textProofRequired'));
      return;
    }

    try {
      let screenshotPath = '';
      if (task.proof_screenshot) {
        screenshotPath = await uploadScreenshot();
        if (!screenshotPath) return;
      }

      const supabase = createClient();
      const { error } = await supabase.rpc('submit_task', {
        p_task: task.id,
        p_screenshot: screenshotPath,
        p_text: textProof
      });

      if (error) {
        taskMessage('❌ ' + error.message);
        return;
      }

      setSubmittedTasks((current) => ({ ...current, [task.id]: 'on_review' }));
      setTasks((current) => current.filter((item) => item.id !== task.id));
      setSubmissionNotice(true);
      setOpen(null);
      setMessages({});
      setShotFile(null);
      setPreview('');
      setTextProof('');
      setFileInputKey((current) => current + 1);
      setRefreshKey((current) => current + 1);
    } catch (error: any) {
      taskMessage('❌ ' + (error?.message || t('taskSubmitError')));
    }
  }

  const savedCount = savedIds.length;

  return (
    <div className="al-enter space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="al-page-eyebrow">{t('workerMarketplace')}</p>
          <h1 className="al-page-title mt-1">{t('findTask')}</h1>
          <p className="al-page-description max-w-2xl">{t('findTaskIntro')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface)] px-3 py-2 text-xs font-semibold text-[var(--al-muted)]">
            <strong className="text-[var(--al-text)]">{visibleTasks.length}</strong> {t('tasksAvailable')}
          </span>
          <select aria-label={t('sortBy')} value={sort} onChange={(event) => setSort(event.target.value)}
            className="al-field min-h-10 w-auto min-w-[155px] py-2 text-xs font-semibold">
            <option value="newest">{t('newestFirst')}</option>
            <option value="paying">{t('highestPaying')}</option>
            <option value="slots">{t('mostSlotsLeft')}</option>
          </select>
        </div>
      </section>

      <section className="al-card p-4 sm:p-5">
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[var(--al-muted)]">
            <Icon path="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35" className="h-5 w-5" />
          </span>
          <input type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)}
            placeholder={t('searchByTitle')} aria-label={t('searchByTitle')}
            className="al-field min-h-12 pl-11 pr-10 text-sm" />
          {searchTerm && (
            <button type="button" onClick={() => setSearchTerm('')} aria-label={t('clearSearch')}
              className="absolute inset-y-0 right-2 flex w-9 items-center justify-center text-lg text-[var(--al-muted)] hover:text-[var(--al-text)]">×</button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {categories.filter((category) => category.value === 'all' || activeCategoryIds.includes(category.value)).map((category) => (
            <button key={category.value} type="button" onClick={() => setSelectedCategory(category.value)}
              aria-pressed={selectedCategory === category.value}
              className={'rounded-full border px-3 py-2 text-xs font-bold transition ' + (selectedCategory === category.value
                ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                : 'border-[var(--al-border)] bg-[var(--al-surface)] text-[var(--al-muted)] hover:border-blue-300 hover:text-blue-700 dark:hover:text-blue-300')}>
              {t(category.key)}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--al-border)] pt-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setSavedOnly(false)} aria-pressed={!savedOnly}
              className={'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ' + (!savedOnly ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-[var(--al-muted)] hover:bg-[var(--al-surface-soft)]')}>
              {t('allTasks')}
            </button>
            <button type="button" onClick={() => { setSavedOnly(true); setSelectedCategory('all'); setSearchTerm(''); }} aria-pressed={savedOnly}
              className={'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ' + (savedOnly ? 'bg-amber-500 text-white' : 'text-[var(--al-muted)] hover:bg-[var(--al-surface-soft)]')}>
              <Icon path="M6 4.75A1.75 1.75 0 017.75 3h8.5A1.75 1.75 0 0118 4.75V21l-6-3.75L6 21V4.75z" />
              {t('savedTasks')} <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px]">{savedCount}</span>
            </button>
          </div>
          <button type="button" onClick={() => { setSearchTerm(''); setSelectedCategory('all'); setSort('newest'); setSavedOnly(false); }}
            className="text-xs font-bold text-[var(--al-muted)] transition hover:text-blue-600 dark:hover:text-blue-400">
            {t('clearFilters')}
          </button>
        </div>
      </section>

      {submissionNotice && (
        <div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200">
          <span className="font-semibold">{t('proofSubmitted')}</span>
          <Link href="/my-task" className="shrink-0 font-extrabold underline underline-offset-2">{t('myTask')} →</Link>
        </div>
      )}

      {loadError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          <p className="font-bold">{t('taskLoadError')}</p>
          <p className="mt-1 break-words text-xs">{loadError}</p>
          <button type="button" onClick={() => setRefreshKey((current) => current + 1)} className="mt-3 font-bold underline">{t('retry')}</button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="al-card h-52 animate-pulse bg-[var(--al-surface-soft)]" />
          <div className="al-card h-52 animate-pulse bg-[var(--al-surface-soft)]" />
          <div className="al-card h-52 animate-pulse bg-[var(--al-surface-soft)]" />
          <div className="al-card h-52 animate-pulse bg-[var(--al-surface-soft)]" />
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="al-card px-5 py-12 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
            <Icon path={savedOnly ? 'M6 4.75A1.75 1.75 0 017.75 3h8.5A1.75 1.75 0 0118 4.75V21l-6-3.75L6 21V4.75z' : 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35'} className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-base font-extrabold">{t(savedOnly ? 'noSavedTasks' : 'noTasksFound')}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--al-muted)]">{t(savedOnly ? 'saveTasksForLater' : 'tryDifferentFilters')}</p>
          {savedOnly ? (
            <button type="button" onClick={() => setSavedOnly(false)} className="al-control al-control-primary mt-4">{t('browseAllTasks')}</button>
          ) : (
            <button type="button" onClick={() => { setSearchTerm(''); setSelectedCategory('all'); }} className="al-control al-control-primary mt-4">{t('clearFilters')}</button>
          )}
        </div>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {visibleTasks.map((task) => {
            const links = parseLinks(task);
            const remaining = Math.max(Number(task.workers || 0) - Number(task.filled || 0), 0);
            const fillPercent = Number(task.workers) > 0 ? Math.min(100, (Number(task.filled || 0) / Number(task.workers)) * 100) : 0;
            const isSaved = savedIds.includes(task.id);
            const isOwnTask = task.poster === myId;
            const isSubmitted = !!submittedTasks[task.id];
            const canSubmit = !isOwnTask && !isSubmitted && remaining > 0;

            return (
              <article key={task.id} className="al-card min-w-0 overflow-hidden transition duration-150 hover:-translate-y-0.5 hover:shadow-md">
                <div className="p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                      <Icon path="M4 6h16M4 12h10M4 18h7" className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words text-sm font-extrabold leading-5"><AutoTranslate text={task.title} /></h2>
                      <p className="mt-1.5 text-[11px] text-[var(--al-muted)]">{t('postedBy')} @{task.profiles?.username || t('advertiser')}</p>
                    </div>
                    <button type="button" onClick={() => toggleSaved(task.id)} aria-pressed={isSaved}
                      aria-label={t(isSaved ? 'removeSavedTask' : 'saveTask')}
                      className={'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ' + (isSaved ? 'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-900 dark:bg-amber-950/45 dark:text-amber-300' : 'border-[var(--al-border)] text-[var(--al-muted)] hover:border-amber-300 hover:text-amber-600')}>
                      <Icon path="M6 4.75A1.75 1.75 0 017.75 3h8.5A1.75 1.75 0 0118 4.75V21l-6-3.75L6 21V4.75z" className="h-[18px] w-[18px]" />
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">{t(categoryKey(task.category))}</span>
                    {isSubmitted && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">{t(submittedTasks[task.id] === 'approved' ? 'alreadyApproved' : 'alreadyInReview')}</span>}
                    {isOwnTask && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t('yourTask')}</span>}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[var(--al-surface-soft)] p-3">
                    <div>
                      <p className="text-[10px] font-semibold text-[var(--al-muted)]">{t('rewardPerTask')}</p>
                      <p className="mt-1 text-xl font-extrabold tracking-tight text-emerald-700 dark:text-emerald-300">{'$' + Number(task.price).toFixed(2)} <span className="text-[10px] font-bold">USDT</span></p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-semibold text-[var(--al-muted)]">{t('slotsAvailable')}</p>
                      <p className="mt-1 text-xl font-extrabold tracking-tight">{remaining} <span className="text-[10px] font-bold text-[var(--al-muted)]">/ {task.workers}</span></p>
                    </div>
                    <div className="col-span-2">
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div className="al-progress-fill h-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-500 to-violet-500 transition-all" style={{ width: fillPercent + '%' }} />
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-3 text-[10px] font-medium text-[var(--al-muted)]">
                      <span className="inline-flex items-center gap-1.5"><Icon path="M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z" />{new Date(task.created_at).toLocaleDateString()}</span>
                      <span className="inline-flex items-center gap-1.5"><Icon path="M4 6h16M4 12h10M4 18h7" />{task.proof_screenshot ? t('screenshot') : ''}{task.proof_screenshot && task.proof_text ? ' + ' : ''}{task.proof_text ? t('text') : ''}{!task.proof_screenshot && !task.proof_text ? t('noProofType') : ''}</span>
                    </div>
                    <button type="button" onClick={() => openTask(task.id)} className="al-control al-control-primary min-h-9 rounded-lg px-3 text-xs">
                      {open === task.id ? t('hideDetails') : t('viewDetails')}
                      <span aria-hidden="true">{open === task.id ? '−' : '→'}</span>
                    </button>
                  </div>
                </div>

                {open === task.id && (
                  <div className="border-t border-[var(--al-border)] bg-[var(--al-surface-soft)] p-4 sm:p-5">
                    <div className="space-y-4">
                      <div>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{t('taskInstructions')}</h3>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{task.details ? <AutoTranslate text={task.details} /> : t('noAdditionalDetails')}</p>
                      </div>

                      {links.length > 0 && (
                        <div>
                          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{t('taskLinks')}</h3>
                          <div className="mt-2 space-y-2">
                            {links.map((link, index) => (
                              <div key={index} className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface)] p-3">
                                {link.instruction && <p className="mb-2 whitespace-pre-wrap text-xs font-semibold"><AutoTranslate text={link.instruction} /></p>}
                                <a href={link.url} target="_blank" rel="noopener noreferrer" className="break-all text-xs font-bold text-blue-600 underline underline-offset-2 dark:text-blue-400">{link.url}</a>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface)] p-3.5">
                        <h3 className="text-xs font-extrabold">{t('proofRequirements')}</h3>
                        <div className="mt-2 space-y-2 text-xs leading-5 text-[var(--al-muted)]">
                          {task.proof_screenshot && <p className="whitespace-pre-wrap"><strong className="text-[var(--al-text)]">{t('screenshot')}:</strong> {task.proof_screenshot_instruction ? <AutoTranslate text={task.proof_screenshot_instruction} /> : t('screenshotRequired')}</p>}
                          {task.proof_text && <p className="whitespace-pre-wrap"><strong className="text-[var(--al-text)]">{t('text')}:</strong> {task.proof_text_instruction ? <AutoTranslate text={task.proof_text_instruction} /> : t('textRequired')}</p>}
                          {!task.proof_screenshot && !task.proof_text && <p>{t('noProofType')}</p>}
                        </div>
                      </div>

                      {isOwnTask ? (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{t('cannotSubmitOwnTask')}</p>
                      ) : isSubmitted ? (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{t('alreadySubmitted')}</p>
                      ) : remaining <= 0 ? (
                        <p className="rounded-xl border border-slate-200 bg-slate-100 p-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{t('taskSlotsFull')}</p>
                      ) : (
                        <div className="space-y-3">
                          <h3 className="text-xs font-extrabold">{t('submitYourProof')}</h3>

                          {task.proof_screenshot && (
                            <div className="space-y-2">
                              <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--al-border)] bg-[var(--al-surface)] px-3 py-3 text-xs font-bold text-[var(--al-muted)] transition hover:border-blue-400 hover:text-blue-600">
                                <Icon path="M4 16.5V19a2 2 0 002 2h12a2 2 0 002-2v-2.5M12 15V3m-5 5 5-5 5 5" />
                                {shotFile ? shotFile.name : t('chooseScreenshot')}
                                <input key={fileInputKey} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={pickFile} />
                              </label>
                              <p className="text-[10px] text-[var(--al-muted)]">{t('imageFileLimit')}</p>
                              {preview && <img src={preview} alt={t('screenshotPreview')} className="h-28 w-28 rounded-xl border border-[var(--al-border)] object-cover" />}
                            </div>
                          )}

                          {task.proof_text && (
                            <label className="block space-y-1.5 text-xs font-bold">
                              <span>{t('textProof')}</span>
                              <textarea value={textProof} onChange={(event) => setTextProof(event.target.value)} rows={3}
                                placeholder={t('enterTextProof')} className="al-field resize-y text-sm font-normal" />
                            </label>
                          )}

                          {messages[task.id] && (
                            <p role="status" className={'rounded-xl p-3 text-xs font-semibold ' + (messages[task.id].startsWith('✅') ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/45 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/45 dark:text-rose-300')}>
                              {messages[task.id]}
                            </p>
                          )}

                          <button type="button" onClick={() => submit(task)} disabled={uploading || !canSubmit || (task.proof_screenshot && !shotFile) || (task.proof_text && !textProof.trim())}
                            className="al-control al-control-primary min-h-11 w-full rounded-xl disabled:cursor-not-allowed disabled:opacity-50">
                            {uploading ? t('uploading') : t('submitProof')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
