'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang, INTL_LOCALES } from '@/lib/i18n';
import AutoTranslate from '@/components/AutoTranslate';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile } from '@/lib/profile';

export default function Announcements() {
  const [list, setList] = useState<any[]>([]);
  const [votes, setVotes] = useState<any[]>([]);
  const [myId, setMyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState<string | null>(null);
  const [error, setError] = useState('');
  const { t, lang } = useLang();

  async function load() {
    const supabase = createClient();
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (authData.user) {
        const profile = await ensureProfile(supabase, authData.user);
        if (profile) setMyId(profile.id);
      }
      const [{ data: announcements, error: announcementsError }, { data: voteData, error: voteError }] = await Promise.all([
        supabase.from('announcements').select('*').order('created_at', { ascending: false }),
        supabase.rpc('get_announcement_vote_summary')
      ]);
      if (announcementsError) throw announcementsError;
      if (voteError) throw voteError;
      setList(announcements || []);
      setVotes(voteData || []);
      setError('');
    } catch (loadError: any) {
      console.error('[announcements] load:', loadError);
      setError(loadError?.message || t('announcementLoadError'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const loadTask = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(loadTask);
  }, []);

  async function vote(id: string, value: 1 | -1) {
    if (!myId || voting) return;
    setVoting(id);
    setError('');
    const supabase = createClient();
    const existing = votes.find((item) => item.announcement_id === id);
    const nextVote = existing?.my_vote === value ? null : value;
    const { error: voteError } = await supabase.rpc('set_announcement_vote', {
      p_announcement: id,
      p_vote: nextVote
    });
    if (voteError) setError(voteError.message);
    else await load();
    setVoting(null);
  }

  if (loading) return <SkeletonPage />;

  const latestId = list[0]?.id;

  return (
    <div className="mx-auto max-w-6xl space-y-7 pb-8">
      <section className="relative overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 p-6 text-white sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">{t('announcementEyebrow')}</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{t('announcementHeroTitle')}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-blue-100/80 sm:text-base">{t('announcementHeroDescription')}</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 backdrop-blur-sm">
            <p className="text-xs font-medium text-blue-100/70">{t('announcementPublishedUpdates')}</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">{list.length}</p>
          </div>
        </div>
      </section>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{error}</p>}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <main className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">{t('announcementUpdates')}</p>
              <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{t('announcementLatest')}</h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{list.length.toLocaleString(INTL_LOCALES[lang])} {t('announcementPosts')}</span>
          </div>

          {list.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-6 w-6" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M4 5h16v11H8l-4 4V5zm4 4h8m-8 3h5" /></svg>
              </div>
              <h3 className="mt-4 font-bold text-slate-900 dark:text-white">{t('announcementNoPosts')}</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('announcementNoPostsDescription')}</p>
            </div>
          )}

          {list.map((announcement, index) => {
            const summary = votes.find((item) => item.announcement_id === announcement.id);
            const ups = Number(summary?.upvotes || 0);
            const downs = Number(summary?.downvotes || 0);
            const mine = summary;
            const isLatest = announcement.id === latestId;
            return (
              <article key={announcement.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-blue-200 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-900">
                {isLatest && <div className="h-1 bg-gradient-to-r from-blue-600 via-cyan-500 to-blue-400" />}
                <div className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    {isLatest && <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">{t('announcementLatestBadge')}</span>}
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t('announcementPublished')} · {new Date(announcement.created_at).toLocaleString(INTL_LOCALES[lang])}</span>
                    {index > 0 && <span className="ml-auto text-[11px] font-semibold text-slate-400">#{list.length - index}</span>}
                  </div>
                  {announcement.title && <h2 className="mt-4 break-words text-xl font-extrabold text-blue-900 dark:text-cyan-300"><AutoTranslate text={announcement.title} /></h2>}
                  <p className="mt-4 whitespace-pre-wrap text-base leading-7 text-slate-800 dark:text-slate-200"><AutoTranslate text={announcement.message} /></p>
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('announcementFeedback')}</span>
                    <div className="flex gap-2">
                      <button type="button" disabled={!myId || voting === announcement.id} onClick={() => vote(announcement.id, 1)}
                        aria-pressed={mine?.my_vote === 1}
                        className={'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ' + (mine?.my_vote === 1
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-slate-200 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-emerald-950/30')}>
                        <span aria-hidden="true">↑</span> {ups}
                      </button>
                      <button type="button" disabled={!myId || voting === announcement.id} onClick={() => vote(announcement.id, -1)}
                        aria-pressed={mine?.my_vote === -1}
                        className={'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ' + (mine?.my_vote === -1
                          ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
                          : 'border-slate-200 text-slate-600 hover:border-rose-300 hover:bg-rose-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/30')}>
                        <span aria-hidden="true">↓</span> {downs}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </main>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">{t('announcementStayInformed')}</p>
            <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">{t('announcementCheckBack')}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('announcementStayInformedDescription')}</p>
          </section>
          <section className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-900/60 dark:bg-blue-950/30">
            <h3 className="font-bold text-slate-900 dark:text-white">{t('announcementNeedHelp')}</h3>
            <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-300">{t('announcementNeedHelpDescription')}</p>
            <Link href="/support" className="mt-4 inline-flex rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800">{t('contactSupport')}</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
