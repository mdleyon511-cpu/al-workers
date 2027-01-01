'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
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
    const savedTaskTimer = window.setTimeout(updateSaved, 0);
    window.addEventListener('al-saved-tasks-changed', updateSaved);
    window.addEventListener('storage', updateSaved);
    return () => {
      window.clearTimeout(savedTaskTimer);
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
    return savedOnly ? tasks.filter((task) => savedIds.includes(task.id)) : tasks;
  }, [tasks, savedOnly, savedIds]);

  function toggleSaved(taskId: string) {
    setSavedIds(toggleSavedTaskId(taskId));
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
        <select aria-label={t('sortBy')} value={sort} onChange={(event) => setSort(event.target.value)}
          className="al-field min-h-10 w-auto min-w-[155px] py-2 text-xs font-semibold">
          <option value="newest">{t('newestFirst')}</option>
          <option value="paying">{t('highestPaying')}</option>
          <option value="slots">{t('mostSlotsLeft')}</option>
        </select>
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

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--al-border)] pt-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--al-muted)]" aria-live="polite">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.12)]" />
            <strong className="text-base font-extrabold tabular-nums text-[var(--al-text)]">{loading ? '—' : tasks.length}</strong>
            <span>{t('tasksAvailable')}</span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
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

      {loadError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          <p className="font-bold">{t('taskLoadError')}</p>
          <p className="mt-1 break-words text-xs">{loadError}</p>
          <button type="button" onClick={() => setRefreshKey((current) => current + 1)} className="mt-3 font-bold underline">{t('retry')}</button>
        </div>
      )}

      {loading ? (
        <div className="space-y-2" aria-label={t('loading')}>
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="al-card h-[76px] animate-pulse bg-[var(--al-surface-soft)]" />
          ))}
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
        <div className="space-y-2">
          {visibleTasks.map((task) => {
            const remaining = Math.max(Number(task.workers || 0) - Number(task.filled || 0), 0);
            const isSaved = savedIds.includes(task.id);

            return (
              <article key={task.id} className="al-card group min-w-0 overflow-hidden transition duration-150 hover:-translate-y-px hover:border-blue-300 hover:shadow-md dark:hover:border-blue-700">
                <div className="flex min-w-0 items-center gap-2 px-3 py-3 sm:gap-4 sm:px-4">
                  <Link href={'/find-task/' + encodeURIComponent(task.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/55 dark:text-blue-300">
                      <Icon path="M4 6h16M4 12h10M4 18h7" className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold leading-5 text-[var(--al-text)] group-hover:text-blue-700 dark:group-hover:text-blue-300">
                        <AutoTranslate text={task.title} />
                      </span>
                    </span>
                    <span className="w-[62px] shrink-0 text-right sm:w-[88px]">
                      <span className="block text-[9px] font-bold uppercase tracking-wide text-[var(--al-muted)]">{t('slotsAvailable')}</span>
                      <span className="mt-0.5 block text-sm font-extrabold tabular-nums text-[var(--al-text)]">
                        {remaining}<span className="text-[10px] font-semibold text-[var(--al-muted)]"> / {task.workers}</span>
                      </span>
                    </span>
                    <span className="w-[74px] shrink-0 text-right sm:w-[112px]">
                      <span className="block text-[9px] font-bold uppercase tracking-wide text-[var(--al-muted)]">{t('rewardPerTask')}</span>
                      <span className="mt-0.5 block whitespace-nowrap text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {'$' + Number(task.price).toFixed(2)} <span className="text-[9px] font-bold">USDT</span>
                      </span>
                    </span>
                    <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--al-muted)] transition group-hover:translate-x-0.5 group-hover:text-blue-600 sm:flex" aria-hidden="true">
                      <Icon path="M5 12h14m-6-6 6 6-6 6" className="h-4 w-4" />
                    </span>
                  </Link>
                  <button type="button" onClick={() => toggleSaved(task.id)} aria-pressed={isSaved}
                    aria-label={t(isSaved ? 'removeSavedTask' : 'saveTask')}
                    className={'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ' + (isSaved ? 'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-900 dark:bg-amber-950/45 dark:text-amber-300' : 'border-[var(--al-border)] text-[var(--al-muted)] hover:border-amber-300 hover:text-amber-600')}>
                    <Icon path="M6 4.75A1.75 1.75 0 017.75 3h8.5A1.75 1.75 0 0118 4.75V21l-6-3.75L6 21V4.75z" className="h-[18px] w-[18px]" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
