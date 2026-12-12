'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile } from '@/lib/profile';

export default function Announcements() {
  const [list, setList] = useState<any[]>([]);
  const [votes, setVotes] = useState<any[]>([]);
  const [myId, setMyId] = useState('');
  const [loading, setLoading] = useState(true);
  const { t } = useLang();

  async function load() {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const p = await ensureProfile(supabase, user);
        if (p) setMyId(p.id);
      }
      const [{ data: a }, { data: v }] = await Promise.all([
        supabase.from('announcements').select('*').order('created_at', { ascending: false }),
        supabase.from('announcement_votes').select('*')
      ]);
      setList(a || []);
      setVotes(v || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function vote(id: string, v: 1 | -1) {
    const supabase = createClient();
    const existing = votes.find((x) => x.announcement_id === id && x.user === myId);
    if (existing) {
      if (existing.vote === v) await supabase.from('announcement_votes').delete().eq('id', existing.id);
      else await supabase.from('announcement_votes').update({ vote: v }).eq('id', existing.id);
    } else {
      await supabase.from('announcement_votes').insert({ announcement_id: id, user: myId, vote: v });
    }
    load();
  }

  if (loading) return <SkeletonPage />;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">📢 {t('announcement')}</h1>
      <p className="text-sm text-gray-500">Read admin announcements and vote 👍 / 👎.</p>
      {list.length === 0 && <p className="text-gray-500">No announcements yet.</p>}
      {list.map((a) => {
        const ups = votes.filter((v) => v.announcement_id === a.id && v.vote === 1).length;
        const downs = votes.filter((v) => v.announcement_id === a.id && v.vote === -1).length;
        const mine = votes.find((v) => v.announcement_id === a.id && v.user === myId);
        return (
          <div key={a.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <p className="font-semibold">{a.message}</p>
            <p className="mt-1 text-xs text-gray-500">{new Date(a.created_at).toLocaleString()}</p>
            <div className="mt-3 flex items-center gap-3 text-sm">
              <button onClick={() => vote(a.id, 1)}
                className={'rounded-lg px-3 py-1 font-semibold transition ' + (mine?.vote === 1 ? 'bg-green-600 text-white' : 'border border-gray-300 dark:border-gray-700')}>
                👍 {t('upvote')} ({ups})
              </button>
              <button onClick={() => vote(a.id, -1)}
                className={'rounded-lg px-3 py-1 font-semibold transition ' + (mine?.vote === -1 ? 'bg-red-600 text-white' : 'border border-gray-300 dark:border-gray-700')}>
                👎 {t('downvote')} ({downs})
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
