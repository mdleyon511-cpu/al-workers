'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import AutoTranslate from '@/components/AutoTranslate';
import { ensureProfile } from '@/lib/profile';
import { readSavedTaskIds, toggleSavedTaskId } from '@/lib/saved-tasks';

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

const categoryKeys: Record<string, string> = {
  youtube: 'categoryYoutube',
  facebook: 'categoryFacebook',
  telegram: 'categoryTelegram',
  website_visit: 'categoryWebsiteVisit',
  app_install: 'categoryAppInstall',
  social_media: 'categorySocialMedia',
  other: 'categoryOther'
};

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

export default function TaskDetailsPage() {
  const params = useParams<{ taskId: string }>();
  const taskId = params.taskId;
  const { t } = useLang();

  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [myProfileId, setMyProfileId] = useState('');
  const [submissionStatus, setSubmissionStatus] = useState('');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [shotFile, setShotFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [textProof, setTextProof] = useState('');
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadTask() {
      setLoading(true);
      setLoadError('');
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        let profileId = '';

        if (user) {
          setAuthenticated(true);
          const profile = await ensureProfile(supabase, user);
          profileId = profile?.id || user.id;
          const { data: mine, error: mineError } = await supabase
            .from('submissions')
            .select('status')
            .eq('worker', user.id)
            .eq('task_id', taskId)
            .in('status', ['on_review', 'pending', 'approved'])
            .maybeSingle();

          if (mineError) throw mineError;
          if (active) setSubmissionStatus(mine?.status || '');
        } else {
          setAuthenticated(false);
          setSubmissionStatus('');
        }

        const { data, error } = await supabase
          .from('tasks')
          .select('*, profiles:public_profiles!tasks_poster_fkey(username)')
          .eq('id', taskId)
          .eq('status', 'active')
          .maybeSingle();

        if (error) throw error;
        if (active) {
          setMyProfileId(profileId);
          setTask((data || null) as Task | null);
        }
      } catch (error: any) {
        console.error('[task-details] load failed:', error);
        if (active) setLoadError(error?.message || t('taskLoadError'));
      } finally {
        if (active) setLoading(false);
      }
    }

    const loadTimer = window.setTimeout(() => { void loadTask(); }, 0);
    return () => {
      active = false;
      window.clearTimeout(loadTimer);
    };
  }, [taskId, t]);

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
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const links = useMemo(() => task ? parseLinks(task) : [], [task]);
  const remaining = task ? Math.max(Number(task.workers || 0) - Number(task.filled || 0), 0) : 0;
  const fillPercent = task && Number(task.workers) > 0
    ? Math.min(100, (Number(task.filled || 0) / Number(task.workers)) * 100)
    : 0;
  const isOwnTask = !!task && !!myProfileId && task.poster === myProfileId;
  const isSaved = !!task && savedIds.includes(task.id);

  function toggleSaved() {
    if (!task) return;
    setSavedIds(toggleSavedTaskId(task.id));
  }

  function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_PROOF_MIME_TYPES.has(file.type)) {
      setMessage('❌ ' + t('invalidFile'));
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage('❌ ' + t('fileTooLarge'));
      event.target.value = '';
      return;
    }

    setMessage('');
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
        setMessage(t('loginRequiredToSubmit'));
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
        setMessage('❌ ' + error.message);
        return '';
      }

      return path;
    } finally {
      setUploading(false);
    }
  }

  async function submitTask() {
    if (!task) return;
    setMessage('');

    if (!authenticated) {
      setMessage(t('loginRequiredToSubmit'));
      return;
    }
    if (isOwnTask) {
      setMessage(t('cannotSubmitOwnTask'));
      return;
    }
    if (submissionStatus) {
      setMessage(t('alreadySubmitted'));
      return;
    }
    if (remaining <= 0) {
      setMessage(t('taskSlotsFull'));
      return;
    }
    if (task.proof_screenshot && !shotFile) {
      setMessage('❌ ' + t('screenshotProofRequired'));
      return;
    }
    if (task.proof_text && !textProof.trim()) {
      setMessage('❌ ' + t('textProofRequired'));
      return;
    }

    setSubmitting(true);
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
        setMessage('❌ ' + error.message);
        return;
      }

      setSubmissionStatus('on_review');
      setMessage('✅ ' + t('proofSubmitted'));
      setShotFile(null);
      setPreview('');
      setTextProof('');
      setFileInputKey((current) => current + 1);
    } catch (error: any) {
      setMessage('❌ ' + (error?.message || t('taskSubmitError')));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="al-enter space-y-5">
        <div className="al-card h-10 w-40 animate-pulse bg-[var(--al-surface-soft)]" />
        <div className="al-card h-64 animate-pulse bg-[var(--al-surface-soft)]" />
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="al-card h-56 animate-pulse bg-[var(--al-surface-soft)]" />
          <div className="al-card h-56 animate-pulse bg-[var(--al-surface-soft)]" />
        </div>
      </div>
    );
  }

  if (loadError || !task) {
    return (
      <div className="al-enter space-y-4">
        <Link href="/find-task" className="inline-flex items-center gap-2 text-sm font-bold text-blue-600 hover:text-cyan-600 dark:text-blue-400">
          <Icon path="M19 12H5m6 6-6-6 6-6" />{t('findTask')}
        </Link>
        <div className="al-card px-5 py-12 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Icon path="M12 8v4m0 4h.01M10.3 3.86 1.82 18.14A2 2 0 003.54 21h16.92a2 2 0 001.72-2.86L13.72 3.86a2 2 0 00-3.42 0z" className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-lg font-extrabold">{t('taskLoadError')}</h1>
          <p className="mx-auto mt-2 max-w-lg break-words text-sm text-[var(--al-muted)]">
            {loadError || t('noTasksFound')}
          </p>
          <Link href="/find-task" className="al-control al-control-primary mt-5">{t('browseAllTasks')}</Link>
        </div>
      </div>
    );
  }

  const categoryKey = categoryKeys[task.category || 'other'] || 'categoryOther';

  return (
    <div className="al-enter space-y-5">
      <Link href="/find-task" className="inline-flex items-center gap-2 text-xs font-extrabold text-blue-600 transition hover:gap-3 hover:text-cyan-600 dark:text-blue-400">
        <Icon path="M19 12H5m6 6-6-6 6-6" />{t('findTask')}
      </Link>

      <section className="al-card overflow-hidden">
        <div className="border-b border-[var(--al-border)] bg-gradient-to-r from-blue-600/10 via-cyan-500/5 to-transparent px-4 py-5 sm:px-6 sm:py-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-blue-500/15 bg-blue-500/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                  {t(categoryKey)}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[var(--al-muted)]">
                  <Icon path="M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z" />
                  {new Date(task.created_at).toLocaleDateString()}
                </span>
              </div>
              <h1 className="break-words text-xl font-extrabold leading-tight tracking-tight text-[var(--al-text)] sm:text-2xl">
                <AutoTranslate text={task.title} />
              </h1>
              <p className="mt-2 text-xs text-[var(--al-muted)]">
                {t('postedBy')} <strong className="text-[var(--al-text)]">@{task.profiles?.username || t('advertiser')}</strong>
              </p>
            </div>
            <button type="button" onClick={toggleSaved} aria-pressed={isSaved}
              aria-label={t(isSaved ? 'removeSavedTask' : 'saveTask')}
              className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ' + (isSaved ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300' : 'border-[var(--al-border)] bg-[var(--al-surface)] text-[var(--al-muted)] hover:border-amber-300 hover:text-amber-600')}>
              <Icon path="M6 4.75A1.75 1.75 0 017.75 3h8.5A1.75 1.75 0 0118 4.75V21l-6-3.75L6 21V4.75z" className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
          <div className="rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.06] p-4">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">
              <Icon path="M12 2v20m5-15H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
              {t('rewardPerTask')}
            </div>
            <p className="mt-2 text-2xl font-extrabold tracking-tight text-emerald-700 dark:text-emerald-300">
              {'$' + Number(task.price).toFixed(2)} <span className="text-xs font-bold">USDT</span>
            </p>
          </div>
          <div className="rounded-2xl border border-blue-500/15 bg-blue-500/[0.06] p-4">
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">
              <span className="inline-flex items-center gap-2"><Icon path="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2m16-13a4 4 0 010 8m4 5v-2a4 4 0 00-3-3.87M9 11a4 4 0 100-8 4 4 0 000 8z" />{t('slotsAvailable')}</span>
              <strong className="text-xs text-[var(--al-text)]">{remaining} / {task.workers}</strong>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div className="h-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-500 to-violet-500 transition-all" style={{ width: fillPercent + '%' }} />
            </div>
            <p className="mt-2 text-[10px] text-[var(--al-muted)]">{remaining} {t('tasksAvailable')}</p>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <section className="al-card p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-300">
                <Icon path="M4 6h16M4 12h16M4 18h10" />
              </span>
              <h2 className="text-sm font-extrabold">{t('taskInstructions')}</h2>
            </div>
            <p className="whitespace-pre-wrap break-words text-sm leading-7 text-[var(--al-text)]">
              {task.details ? <AutoTranslate text={task.details} /> : t('noAdditionalDetails')}
            </p>
          </section>

          {links.length > 0 && (
            <section className="al-card p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-700 dark:text-cyan-300">
                  <Icon path="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71m2.25 5.82a5 5 0 01-7.54-.54l-3-3a5 5 0 017.07-7.07l1.72 1.71" />
                </span>
                <h2 className="text-sm font-extrabold">{t('taskLinks')}</h2>
              </div>
              <div className="space-y-3">
                {links.map((link, index) => (
                  <div key={index} className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3.5">
                    {link.instruction && <p className="mb-2 whitespace-pre-wrap break-words text-xs font-semibold leading-5"><AutoTranslate text={link.instruction} /></p>}
                    <a href={link.url} target="_blank" rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-2 break-all text-xs font-extrabold text-blue-600 underline underline-offset-4 dark:text-blue-400">
                      <span className="break-all">{link.url}</span>
                      <Icon path="M14 3h7v7m-1-6L10 14M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="al-card p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-700 dark:text-violet-300">
                <Icon path="M9 12l2 2 4-4m5.5-4.5A11.5 11.5 0 0112 2a11.5 11.5 0 01-8.5 3.5A11.5 11.5 0 0012 22a11.5 11.5 0 008.5-16.5z" />
              </span>
              <h2 className="text-sm font-extrabold">{t('proofRequirements')}</h2>
            </div>
            <div className="space-y-3 text-xs leading-6 text-[var(--al-muted)]">
              {task.proof_screenshot && (
                <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3">
                  <p className="font-extrabold text-[var(--al-text)]">{t('screenshot')}</p>
                  <p className="mt-1 whitespace-pre-wrap">{task.proof_screenshot_instruction ? <AutoTranslate text={task.proof_screenshot_instruction} /> : t('screenshotRequired')}</p>
                </div>
              )}
              {task.proof_text && (
                <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3">
                  <p className="font-extrabold text-[var(--al-text)]">{t('text')}</p>
                  <p className="mt-1 whitespace-pre-wrap">{task.proof_text_instruction ? <AutoTranslate text={task.proof_text_instruction} /> : t('textRequired')}</p>
                </div>
              )}
              {!task.proof_screenshot && !task.proof_text && <p>{t('noProofType')}</p>}
            </div>
          </section>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <section className="al-card overflow-hidden">
            <div className="border-b border-[var(--al-border)] bg-[var(--al-surface-soft)] px-4 py-3">
              <h2 className="text-sm font-extrabold">{t('submitYourProof')}</h2>
              <p className="mt-1 text-[10px] text-[var(--al-muted)]">{t('proofRequirements')}</p>
            </div>
            <div className="space-y-4 p-4">
              {isOwnTask ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold leading-5 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{t('cannotSubmitOwnTask')}</p>
              ) : submissionStatus ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold leading-5 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  {t('alreadySubmitted')}
                  <p className="mt-1 font-normal">{submissionStatus === 'approved' ? t('alreadyApproved') : t('alreadyInReview')}</p>
                  <Link href="/my-task" className="mt-2 inline-flex font-extrabold underline underline-offset-2">{t('myTask')} →</Link>
                </div>
              ) : remaining <= 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-100 p-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{t('taskSlotsFull')}</p>
              ) : (
                <>
                  {task.proof_screenshot && (
                    <div className="space-y-2">
                      <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--al-border)] bg-[var(--al-surface)] px-3 py-3 text-xs font-bold text-[var(--al-muted)] transition hover:border-blue-400 hover:text-blue-600">
                        <Icon path="M4 16.5V19a2 2 0 002 2h12a2 2 0 002-2v-2.5M12 15V3m-5 5 5-5 5 5" />
                        <span className="max-w-[220px] truncate">{shotFile ? shotFile.name : t('chooseScreenshot')}</span>
                        <input key={fileInputKey} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={pickFile} />
                      </label>
                      <p className="text-[10px] text-[var(--al-muted)]">{t('imageFileLimit')}</p>
                      {preview && <img src={preview} alt={t('screenshotPreview')} className="h-28 w-28 rounded-xl border border-[var(--al-border)] object-cover" />}
                    </div>
                  )}

                  {task.proof_text && (
                    <label className="block space-y-1.5 text-xs font-bold">
                      <span>{t('textProof')}</span>
                      <textarea value={textProof} onChange={(event) => setTextProof(event.target.value)} rows={4}
                        placeholder={t('enterTextProof')} className="al-field resize-y text-sm font-normal" />
                    </label>
                  )}
                </>
              )}

              {message && (
                <p role="status" aria-live="polite"
                  className={'rounded-xl p-3 text-xs font-semibold leading-5 ' + (message.startsWith('✅') ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/45 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/45 dark:text-rose-300')}>
                  {message}
                </p>
              )}

              {!isOwnTask && !submissionStatus && remaining > 0 && (
                <button type="button" onClick={submitTask}
                  disabled={uploading || submitting || (task.proof_screenshot && !shotFile) || (task.proof_text && !textProof.trim())}
                  className="al-control al-control-primary min-h-11 w-full rounded-xl disabled:cursor-not-allowed disabled:opacity-50">
                  {uploading || submitting ? t('uploading') : t('submitProof')}
                </button>
              )}
            </div>
          </section>

          <p className="px-2 text-center text-[10px] leading-5 text-[var(--al-muted)]">
            {t('postedBy')} @{task.profiles?.username || t('advertiser')} · {new Date(task.created_at).toLocaleDateString()}
          </p>
        </aside>
      </div>
    </div>
  );
}
