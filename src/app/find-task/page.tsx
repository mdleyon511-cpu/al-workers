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
  const [sort, setSort] = useState('new');
  const [open, setOpen] = useState<string | null>(null);
  const [shot, setShot] = useState('');
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [myId, setMyId] = useState('');
  const [loading, setLoading] = useState(true);
  const { t } = useLang();

  async function load() {
    try {
      const supabase = createClient();
      let q = supabase.from('tasks').select('*, profiles!tasks_poster_fkey(username)').eq('status', 'active');
      if (sort === 'price') q = q.order('price', { ascending: false });
      else q = q.order('created_at', { ascending: false });
      const { data } = await q;
      setTasks(data || []);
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
  }, [sort]);

  async function submit(task: Task) {
    setMsg('');
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('submit_task', { p_task: task.id, p_screenshot: shot, p_text: text });
      if (error) { setMsg('❌ ' + error.message); return; }
      setMsg('✅ ' + t('proofSubmitted'));
      setShot(''); setText('');
      load();
    } catch (e: any) { setMsg('❌ ' + (e?.message || 'Error')); }
  }

  if (loading) return <SkeletonPage />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">🔍 {t('findTask')}</h1>
        <select value={sort} onChange={(e) => setSort(e.target.value)}
          className="rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-700">
          <option value="new">Newest first</option>
          <option value="price">Highest paying first</option>
        </select>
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
                ) : (
                  <div className="space-y-2">
                    {task.proof_screenshot && (
                      <input placeholder="Screenshot link (imgur/gyazo etc.)" value={shot} onChange={(e) => setShot(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
                    )}
                    {task.proof_text && (
                      <textarea placeholder="Write your text proof" value={text} onChange={(e) => setText(e.target.value)} rows={3}
                        className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
                    )}
                    <button onClick={() => submit(task)} className="rounded-lg bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-2 font-semibold text-white">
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
