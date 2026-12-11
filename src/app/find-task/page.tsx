'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { TASK_FEE_PERCENT } from '@/lib/constants';

type Task = any;

export default function FindTask() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sort, setSort] = useState('new');
  const [open, setOpen] = useState<string | null>(null);
  const [shot, setShot] = useState('');
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [myId, setMyId] = useState('');

  async function load() {
    const supabase = createClient();
    let q = supabase.from('tasks').select('*, profiles!tasks_poster_fkey(username)').eq('status', 'active');
    if (sort === 'price') q = q.order('price', { ascending: false });
    else q = q.order('created_at', { ascending: false });
    const { data } = await q;
    setTasks(data || []);
  }

  useEffect(() => {
    load();
    createClient().from('profiles').select('id').single().then(({ data }) => data && setMyId(data.id));
  }, [sort]);

  async function submit(task: Task) {
    setMsg('');
    const supabase = createClient();
    const { error } = await supabase.rpc('submit_task', { p_task: task.id, p_screenshot: shot, p_text: text });
    if (error) { setMsg('❌ ' + error.message); return; }
    setMsg('✅ প্রমাণ জমা হয়েছে! My Task পেজে স্ট্যাটাস দেখুন।');
    setShot(''); setText('');
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">🔍 Find Task</h1>
        <select value={sort} onChange={(e) => setSort(e.target.value)}
          className="rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-700">
          <option value="new">নতুন আগে</option>
          <option value="price">সবচেয়ে দামি আগে</option>
        </select>
      </div>

      {tasks.length === 0 && <p className="text-gray-500">এখনো কোনো অ্যাক্টিভ টাস্ক নেই।</p>}

      {tasks.map((t) => (
        <div key={t.id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold">{t.title}</h3>
            <span className="rounded-full bg-green-100 px-3 py-0.5 text-sm font-bold text-green-700 dark:bg-green-900 dark:text-green-300">
              💰 {t.price} USDT
            </span>
            <span className="text-sm text-gray-500">স্লট: {t.filled}/{t.workers}</span>
            <span className="text-sm text-gray-500">পোস্ট: @{t.profiles?.username}</span>
            <button onClick={() => setOpen(open === t.id ? null : t.id)}
              className="ml-auto rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-semibold text-white">
              {open === t.id ? 'বন্ধ করো' : 'কাজ দেখো'}
            </button>
          </div>

          {open === t.id && (
            <div className="mt-4 space-y-3 border-t border-gray-200 pt-4 dark:border-gray-800">
              <p><b>বিস্তারিত:</b> {t.details}</p>
              <p><b>লিংক:</b> <a href={t.link} target="_blank" className="break-all text-blue-600 dark:text-blue-400">{t.link}</a></p>
              <p className="text-sm text-gray-500">প্রমাণ লাগবে: {t.proof_screenshot && '📸 Screenshot '}{t.proof_text && '📝 Text'}</p>
              {t.poster === myId ? (
                <p className="text-sm text-orange-500">এটা আপনার নিজের টাস্ক — নিজের টাস্কে সাবমিট করা যাবে না।</p>
              ) : (
                <div className="space-y-2">
                  {t.proof_screenshot && (
                    <input placeholder="Screenshot লিংক দিন (imgur/gyazo ইত্যাদি)" value={shot} onChange={(e) => setShot(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
                  )}
                  {t.proof_text && (
                    <textarea placeholder="টেক্সট প্রমাণ লিখুন" value={text} onChange={(e) => setText(e.target.value)} rows={3}
                      className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
                  )}
                  <button onClick={() => submit(t)} className="rounded-lg bg-green-600 px-5 py-2 font-semibold text-white">প্রমাণ জমা দাও</button>
                  {msg && <p className="text-sm font-semibold">{msg}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
