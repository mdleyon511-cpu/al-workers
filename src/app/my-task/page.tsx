'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile, triggerAutoApprovals } from '@/lib/profile';
import ProofReview from '@/components/ProofReview';
import AutoApproveBadge from '@/components/AutoApproveBadge';

export default function MyTask() {
  const [mySubs, setMySubs] = useState<any[]>([]);
  const [postedSubs, setPostedSubs] = useState<any[]>([]);
  const [postedTasks, setPostedTasks] = useState<any[]>([]);
  const [tab, setTab] = useState<'mine' | 'posted'>('mine');
  const [myId, setMyId] = useState('');
  const [loading, setLoading] = useState(true);
  const { t } = useLang();

  async function load() {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      triggerAutoApprovals(supabase);
      const p = await ensureProfile(supabase, user);
      if (!p) return;
      setMyId(p.id);
      const { data: mine } = await supabase
        .from('submissions')
        .select('*, tasks(id, title, price, poster, status, proof_screenshot_instruction, proof_text_instruction, profiles!tasks_poster_fkey(username))')
        .order('created_at', { ascending: false });
      setMySubs(mine || []);
      const { data: myTasks } = await supabase.from('tasks')
        .select('id, title, price, workers, filled, status, created_at')
        .eq('poster', p.id)
        .order('created_at', { ascending: false });
      const taskList = myTasks || [];
      setPostedTasks(taskList);
      const ids = taskList.map((x) => x.id);
      if (ids.length > 0) {
        const { data: posted } = await supabase
          .from('submissions')
          .select('*, tasks(title, price, status), profiles!submissions_worker_fkey(username)')
          .in('task_id', ids)
          .order('created_at', { ascending: false });
        setPostedSubs(posted || []);
      } else {
        setPostedSubs([]);
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  if (loading) return <SkeletonPage />;

  const mine = mySubs.filter((s) => s.worker === myId);
  const badge: any = { on_review: '⏳ ' + t('onReview'), approved: '✅ ' + t('approved'), rejected: '❌ ' + t('rejected') };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">📋 {t('myTask')}</h1>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setTab('mine')}
          className={'rounded-lg px-4 py-2 text-sm font-semibold transition ' + (tab === 'mine' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white' : 'border border-gray-300 dark:border-gray-700')}>
          Completed by me ({mine.length})
        </button>
        <button onClick={() => setTab('posted')}
          className={'rounded-lg px-4 py-2 text-sm font-semibold transition ' + (tab === 'posted' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white' : 'border border-gray-300 dark:border-gray-700')}>
          {t('postedTasks')} ({postedSubs.length})
        </button>
      </div>

      {tab === 'posted' && <ProofReview tasks={postedTasks} subs={postedSubs} onChanged={load} />}

      {tab === 'mine' && mine.length === 0 && <p className="text-gray-500">Nothing here yet.</p>}
      {tab === 'mine' && mine.map((s) => (
        <div key={s.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold">{s.tasks?.title}</h3>
            <span className="rounded-full bg-gray-100 px-3 py-0.5 text-sm font-semibold dark:bg-gray-800">{badge[s.status]}</span>
            {s.status === 'on_review' && <AutoApproveBadge createdAt={s.created_at} />}
            <span className="text-sm text-gray-500">💰 {s.tasks?.price} USDT</span>
            <span className="text-sm text-gray-500">by @{s.tasks?.profiles?.username}</span>
          </div>
          {s.tasks?.proof_screenshot_instruction && <p className="mt-1 text-xs text-gray-500">📸 {s.tasks.proof_screenshot_instruction}</p>}
          {s.tasks?.proof_text_instruction && <p className="mt-1 text-xs text-gray-500">📝 {s.tasks.proof_text_instruction}</p>}
          {s.screenshot_url && (
            <div className="mt-2">
              <img src={s.screenshot_url} alt="my proof"
                className="h-24 w-24 rounded-lg border border-gray-200 object-cover dark:border-gray-700"
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
            </div>
          )}
          {s.text_proof && <p className="mt-1 text-sm">📝 {s.text_proof}</p>}
          {s.status === 'rejected' && s.reject_reason && <p className="mt-1 text-sm text-red-600">{t('rejectReason')}: {s.reject_reason}</p>}
          {s.tasks?.status === 'cancelled' && s.status === 'on_review' && <p className="mt-1 text-xs text-amber-600">{t('cancelledPendingReview')}</p>}
        </div>
      ))}
    </div>
  );
}
