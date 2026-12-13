'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile } from '@/lib/profile';

type Task = any;

function parseLinks(task: Task): { instruction: string; url: string }[] {
  try {
    if (Array.isArray(task.links) && task.links.length > 0) return task.links;
  } catch {}
  if (task.link) return [{ instruction: '', url: task.link }];
  return [];
}

export default function FindTask() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sort, setSort] = useState('newest');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [submittedTasks, setSubmittedTasks] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [shotFile, setShotFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [myId, setMyId] = useState('');
  const [loading, setLoading] = useState(true);
  const { t } = useLang();

  async function load() {
    try {
      const supabase = createClient();
      let q = supabase.from('tasks').select('*, profiles!tasks_poster_fkey(username)').eq('status', 'active');
      if (selectedCategory !== 'all') q = q.eq('category', selectedCategory);
      if (searchTerm.trim()) q = q.ilike('title', '%' + searchTerm.trim() + '%');
      if (sort === 'paying') q = q.order('price', { ascending: false }).order('created_at', { ascending: false });
      else q = q.order('created_at', { ascending: false });
      const { data, error } = await q;
      if (error) throw error;
      const rows = data || [];
      if (sort === 'slots') {
        rows.sort((a, b) => (Number(b.workers || 0) - Number(b.filled || 0)) - (Number(a.workers || 0) - Number(a.filled || 0)));
      }
      setTasks(rows);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setMyId(user.id);
        const { data: mine, error: mineError } = await supabase.from('submissions')
          .select('task_id, status').eq('worker', user.id).in('status', ['on_review', 'approved']);
        if (mineError) console.error('[find-task] submission check:', mineError.message);
        else {
          const current: Record<string, string> = {};
          (mine || []).forEach((item) => { current[item.task_id] = item.status; });
          setSubmittedTasks(current);
        }
      } else {
        setMyId('');
        setSubmittedTasks({});
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const p = await ensureProfile(supabase, user);
          if (p) setMyId(p.id);
        }
      } catch (e) { console.error(e); }
      load();
    })();
  }, [sort, selectedCategory, searchTerm]);

  function pickFile(e: any) {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) { setMsg('❌ ' + t('invalidFile')); return; }
    if (f.size > 5 * 1024 * 1024) { setMsg('❌ ' + t('fileTooLarge')); return; }
    setMsg('');
    setShotFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function uploadScreenshot(): Promise<string> {
    if (!shotFile) return '';
    setUploading(true);
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const safeName = shotFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = 'proofs/' + (user ? user.id : 'anon') + '/' + Date.now() + '-' + safeName;
      const { error } = await supabase.storage.from('proofs').upload(path, shotFile, { cacheControl: '3600', upsert: false });
      if (error) { setMsg('❌ ' + error.message); return ''; }
      const { data } = supabase.storage.from('proofs').getPublicUrl(path);
      return data.publicUrl;
    } finally { setUploading(false); }
  }

  async function submit(task: Task) {
    setMsg('');
    if (submittedTasks[task.id]) { setMsg('❌ ' + t('alreadySubmitted')); return; }
    try {
      let url = '';
      if (shotFile) {
        url = await uploadScreenshot();
        if (!url) return;
      }
      const supabase = createClient();
      const { error } = await supabase.rpc('submit_task', { p_task: task.id, p_screenshot: url, p_text: text });
      if (error) { setMsg('❌ ' + error.message); return; }
      setMsg('✅ ' + t('proofSubmitted'));
      setSubmittedTasks((current) => ({ ...current, [task.id]: 'on_review' }));
      if (preview) URL.revokeObjectURL(preview);
      setShotFile(null); setPreview(''); setText('');
      load();
    } catch (e: any) { setMsg('❌ ' + (e?.message || 'Error')); }
  }

  if (loading) return <SkeletonPage />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">🔍 {t('findTask')}</h1>
        <select aria-label={t('sortBy')} value={sort} onChange={(e) => setSort(e.target.value)}
          className="rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-700">
          <option value="newest">{t('newestFirst')}</option>
          <option value="paying">{t('highestPaying')}</option>
          <option value="slots">{t('mostSlotsLeft')}</option>
        </select>
      </div>
      <input type="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
        placeholder={t('searchByTitle')} aria-label={t('searchByTitle')}
        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-900" />
      <div className="flex flex-wrap gap-2">
        {[
          { value: 'all', label: t('allCategories') },
          { value: 'youtube', label: t('categoryYoutube') },
          { value: 'facebook', label: t('categoryFacebook') },
          { value: 'telegram', label: t('categoryTelegram') },
          { value: 'website_visit', label: t('categoryWebsiteVisit') },
          { value: 'app_install', label: t('categoryAppInstall') },
          { value: 'social_media', label: t('categorySocialMedia') },
          { value: 'other', label: t('categoryOther') }
        ].map((item) => (
          <button key={item.value} type="button" onClick={() => setSelectedCategory(item.value)}
            className={'rounded-full border px-3 py-1.5 text-xs font-semibold transition ' + (selectedCategory === item.value ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300 bg-white text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300')}>
            {item.label}
          </button>
        ))}
      </div>

      {tasks.length === 0 && <p className="text-gray-500">No active tasks right now.</p>}

      {tasks.map((task) => {
        const links = parseLinks(task);
        return (
          <div key={task.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold">{task.title}</h3>
              <span className="rounded-full bg-green-100 px-3 py-0.5 text-sm font-bold text-green-700 dark:bg-green-900 dark:text-green-300">
                💰 {task.price} USDT
              </span>
              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-600 dark:bg-gray-800 dark:text-gray-300">{t(({ youtube: 'categoryYoutube', facebook: 'categoryFacebook', telegram: 'categoryTelegram', website_visit: 'categoryWebsiteVisit', app_install: 'categoryAppInstall', social_media: 'categorySocialMedia' } as Record<string, string>)[task.category] || 'categoryOther')}</span>
              <span className="text-sm text-gray-500">Slots: {task.filled}/{task.workers}</span>
              <span className="text-sm text-gray-500">by @{task.profiles?.username}</span>
              <button onClick={() => setOpen(open === task.id ? null : task.id)}
                className="ml-auto rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-1.5 text-sm font-semibold text-white">
                {open === task.id ? 'Close' : 'View & Work'}
              </button>
            </div>

            {open === task.id && (
              <div className="mt-4 space-y-3 border-t border-gray-200 pt-4 dark:border-gray-800">
                <p><b>{t('details')}:</b> {task.details}</p>
                <div>
                  <p className="mb-1 font-semibold">🔗 {t('links')}:</p>
                  <div className="space-y-2">
                    {links.map((l, i) => (
                      <div key={i} className="rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-800">
                        {l.instruction && <p className="font-medium">📌 {l.instruction}</p>}
                        <a href={l.url} target="_blank" className="break-all text-blue-600 dark:text-blue-400">{l.url}</a>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="text-sm">
                  {task.proof_screenshot && <p>📸 {t('screenshot')}: <b>{task.proof_screenshot_instruction || 'Screenshot required'}</b></p>}
                  {task.proof_text && <p>📝 {t('text')}: <b>{task.proof_text_instruction || 'Text proof required'}</b></p>}
                </div>
                {task.poster === myId ? (
                  <p className="text-sm text-orange-500">This is your own task — you cannot submit to it.</p>
                ) : submittedTasks[task.id] ? (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">{t('alreadySubmitted')}</p>
                ) : (
                  <div className="space-y-2">
                    {task.proof_screenshot && (
                      <div className="space-y-2">
                        <label className="block cursor-pointer rounded-lg border-2 border-dashed border-gray-300 p-3 text-center text-sm font-semibold text-gray-500 transition hover:border-blue-500 hover:text-blue-600 dark:border-gray-700">
                          <input type="file" accept="image/*" className="hidden" onChange={pickFile} />
                          📸 {shotFile ? shotFile.name : t('uploadScreenshot')}
                        </label>
                        {preview && <img src={preview} alt="preview" className="h-24 w-24 rounded-lg border border-gray-200 object-cover dark:border-gray-700" />}
                        {uploading && <p className="text-sm font-semibold text-blue-600">⏳ {t('uploading')}</p>}
                      </div>
                    )}
                    {task.proof_text && (
                      <textarea placeholder="Write your text proof" value={text} onChange={(e) => setText(e.target.value)} rows={3}
                        className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
                    )}
                    <button onClick={() => submit(task)} disabled={uploading || !!submittedTasks[task.id]}
                      className="rounded-lg bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-2 font-semibold text-white disabled:opacity-50">
                      {t('submitProof')}
                    </button>
                    {msg && <p className="text-sm font-semibold">{msg}</p>}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
