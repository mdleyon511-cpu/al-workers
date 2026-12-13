'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile, notifyBalanceChanged } from '@/lib/profile';

export default function MyTask() {
  const [subs, setSubs] = useState<any[]>([]);
  const [tab, setTab] = useState<'mine' | 'posted'>('mine');
  const [myId, setMyId] = useState('');
  const [loading, setLoading] = useState(true);
  const { t } = useLang();

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const p = await ensureProfile(supabase, user);
        if (p) setMyId(p.id);
        const { data } = await supabase
          .from('submissions')
          .select('*, tasks(id, title, price, poster, proof_screenshot_instruction, proof_text_instruction, profiles!tasks_poster_fkey(username))')
          .order('created_at', { ascending: false });
        setSubs(data || []);
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    })();
  }, []);

  async function approve(id: string) {
    const supabase = createClient();
    const { error } = await supabase.rpc('approve_submission', { p_submission: id });
    if (error) return alert(error.message);
    notifyBalanceChanged();
    location.reload();
  }

  async function reject(id: string) {
    const reason = prompt(t('rejectReason') + ':');
    if (!reason) return;
    const supabase = createClient();
    const { error } = await supabase.rpc('reject_submission', { p_submission: id, p_reason: reason });
    if (error) return alert(error.message);
    location.reload();
  }

  async function report(sub: any) {
    const reason = prompt('Why are you reporting this worker?');
    if (!reason) return;
    const supabase = createClient();
    const { error } = await supabase.rpc('report_user', { p_reported: sub.worker, p_task: sub.task_id, p_reason: reason });
    if (error) return alert(error.message);
    alert('Report submitted. Admin will review it.');
  }

  if (loading) return <SkeletonPage />;

  const mine = subs.filter((s) => s.worker === myId);
  const posted = subs.filter((s) => s.worker !== myId && s.tasks?.poster === myId);
  const list = tab === 'mine' ? mine : posted;
  const badge: any = { on_review: '⏳ ' + t('onReview'), approved: '✅ ' + t('approved'), rejected: '❌ ' + t('rejected') };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">📋 {t('myTask')}</h1>
      <div className="flex gap-2">
        <button onClick={() => setTab('mine')}
          className={'rounded-lg px-4 py-2 text-sm font-semibold transition ' + (tab === 'mine' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white' : 'border border-gray-300 dark:border-gray-700')}>
          Completed by me ({mine.length})
        </button>
        <button onClick={() => setTab('posted')}
          className={'rounded-lg px-4 py-2 text-sm font-semibold transition ' + (tab === 'posted' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white' : 'border border-gray-300 dark:border-gray-700')}>
          Submissions on my tasks ({posted.length})
        </button>
      </div>

      {list.length === 0 && <p className="text-gray-500">Nothing here yet.</p>}

      {list.map((s) => (
        <div key={s.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold">{s.tasks?.title}</h3>
            <span className="rounded-full bg-gray-100 px-3 py-0.5 text-sm font-semibold dark:bg-gray-800">{badge[s.status]}</span>
            <span className="text-sm text-gray-500">💰 {s.tasks?.price} USDT</span>
            {tab === 'mine' && <span className="text-sm text-gray-500">by @{s.tasks?.profiles?.username}</span>}
          </div>
          {tab === 'mine' && s.tasks?.proof_screenshot_instruction && <p className="mt-1 text-xs text-gray-500">📸 {s.tasks.proof_screenshot_instruction}</p>}
          {tab === 'mine' && s.tasks?.proof_text_instruction && <p className="mt-1 text-xs text-gray-500">📝 {s.tasks.proof_text_instruction}</p>}
          {s.screenshot_url && <p className="mt-1 break-all text-sm">📸 <a href={s.screenshot_url} target="_blank" className="text-blue-600 dark:text-blue-400">{s.screenshot_url}</a></p>}
          {s.text_proof && <p className="mt-1 text-sm">📝 {s.text_proof}</p>}
          {s.status === 'rejected' && s.reject_reason && <p className="mt-1 text-sm text-red-600">{t('rejectReason')}: {s.reject_reason}</p>}

          {tab === 'posted' && s.status === 'on_review' && (
            <div className="mt-3 flex gap-2">
              <button onClick={() => approve(s.id)} className="rounded-lg bg-gradient-to-r from-emerald-600 to-green-500 px-4 py-1.5 text-sm font-semibold text-white">✅ {t('approve')}</button>
              <button onClick={() => reject(s.id)} className="rounded-lg bg-red-600 px-4 py-1.5 text-sm font-semibold text-white">❌ {t('reject')}</button>
            </div>
          )}
          {tab === 'posted' && s.status === 'rejected' && (
            <button onClick={() => report(s)} className="mt-3 rounded-lg border border-orange-500 px-4 py-1.5 text-sm font-semibold text-orange-600">
              🚩 {t('report')}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
