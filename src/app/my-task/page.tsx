'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function MyTask() {
  const [subs, setSubs] = useState<any[]>([]);
  const [tab, setTab] = useState<'mine' | 'posted'>('mine');
  const [myId, setMyId] = useState('');

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setMyId(user.id);

      const { data } = await supabase
        .from('submissions')
        .select('*, tasks(id, title, price, poster, profiles!tasks_poster_fkey(username))')
        .order('created_at', { ascending: false });
      setSubs(data || []);
    })();
  }, []);

  async function approve(id: string) {
    const supabase = createClient();
    const { error } = await supabase.rpc('approve_submission', { p_submission: id });
    if (error) return alert(error.message);
    location.reload();
  }

  async function reject(id: string) {
    const reason = prompt('কেন রিজেক্ট করছেন? কারণ লিখুন:');
    if (!reason) return;
    const supabase = createClient();
    const { error } = await supabase.rpc('reject_submission', { p_submission: id, p_reason: reason });
    if (error) return alert(error.message);
    location.reload();
  }

  async function report(sub: any) {
    const reason = prompt('এই ইউজারকে কেন রিপোর্ট করছেন?');
    if (!reason) return;
    const supabase = createClient();
    const { error } = await supabase.rpc('report_user', {
      p_reported: sub.worker, p_task: sub.task_id, p_reason: reason
    });
    if (error) return alert(error.message);
    alert('রিপোর্ট জমা হয়েছে। অ্যাডমিন দেখে অ্যাকশন নেবে।');
  }

  const mine = subs.filter((s) => s.worker === myId);
  const posted = subs.filter((s) => s.worker !== myId && s.tasks?.poster === myId);
  const list = tab === 'mine' ? mine : posted;

  const badge: any = {
    on_review: '⏳ On Review', approved: '✅ Approved', rejected: '❌ Rejected'
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">📋 My Task</h1>
      <div className="flex gap-2">
        <button onClick={() => setTab('mine')}
          className={'rounded-lg px-4 py-2 text-sm font-semibold ' + (tab === 'mine' ? 'bg-blue-600 text-white' : 'border border-gray-300 dark:border-gray-700')}>
          আমি যেগুলো করেছি ({mine.length})
        </button>
        <button onClick={() => setTab('posted')}
          className={'rounded-lg px-4 py-2 text-sm font-semibold ' + (tab === 'posted' ? 'bg-blue-600 text-white' : 'border border-gray-300 dark:border-gray-700')}>
          আমার দেওয়া টাস্কের সাবমিশন ({posted.length})
        </button>
      </div>

      {list.length === 0 && <p className="text-gray-500">কিছু নেই।</p>}

      {list.map((s) => (
        <div key={s.id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold">{s.tasks?.title}</h3>
            <span className="rounded-full bg-gray-100 px-3 py-0.5 text-sm font-semibold dark:bg-gray-800">{badge[s.status]}</span>
            <span className="text-sm text-gray-500">💰 {s.tasks?.price} USDT</span>
            {tab === 'mine' && <span className="text-sm text-gray-500">পোস্টকারী: @{s.tasks?.profiles?.username}</span>}
          </div>
          {s.screenshot_url && <p className="mt-1 break-all text-sm">📸 <a href={s.screenshot_url} target="_blank" className="text-blue-600 dark:text-blue-400">{s.screenshot_url}</a></p>}
          {s.text_proof && <p className="mt-1 text-sm">📝 {s.text_proof}</p>}
          {s.status === 'rejected' && s.reject_reason && <p className="mt-1 text-sm text-red-600">কারণ: {s.reject_reason}</p>}

          {tab === 'posted' && s.status === 'on_review' && (
            <div className="mt-3 flex gap-2">
              <button onClick={() => approve(s.id)} className="rounded-lg bg-green-600 px-4 py-1.5 text-sm font-semibold text-white">✅ Approve</button>
              <button onClick={() => reject(s.id)} className="rounded-lg bg-red-600 px-4 py-1.5 text-sm font-semibold text-white">❌ Reject</button>
            </div>
          )}
          {tab === 'posted' && s.status === 'rejected' && (
            <button onClick={() => report(s)} className="mt-3 rounded-lg border border-orange-500 px-4 py-1.5 text-sm font-semibold text-orange-600">
              🚩 Report করুন (ভুল কাজ)
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
