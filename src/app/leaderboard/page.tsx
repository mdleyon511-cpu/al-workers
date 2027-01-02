'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Pool = {
  id: string; type: 'workers' | 'depositors' | 'referrers'; title: string; description: string; ends_at: string;
  prizes: number[]; labels: string[]; top: { rank: number; user: string; score: number }[];
};

const UNIT = { workers: 'approved tasks', depositors: 'USDT deposited', referrers: 'valid referrals' };
const MEDALS = ['🥇', '🥈', '🥉'];
const GLASS = 'rounded-3xl border border-cyan-400/20 bg-slate-950/90 text-white shadow-xl backdrop-blur';

function countdown(end: string, now: number) {
  const s = Math.floor((new Date(end).getTime() - now) / 1000);
  if (s <= 0) return 'Round ended — results under review';
  return Math.floor(s / 86400) + 'd ' + Math.floor((s % 86400) / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm ' + (s % 60) + 's';
}

export default function LeaderboardPage() {
  const [data, setData] = useState<{ enabled: boolean; pools: Pool[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    createClient().rpc('get_public_leaderboard').then(({ data: result, error }) => {
      if (!active) return;
      if (error) setFailed(true);
      else setData(result);
    });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  if (failed) return <div className={GLASS + ' p-8 text-center'}>Could not load the leaderboard. Please refresh.</div>;
  if (!data) return <div className={GLASS + ' animate-pulse p-8 text-center'}>Loading leaderboard…</div>;

  const pool = data.pools.find((p) => p.id === selected) || data.pools[0];
  if (!data.enabled || !pool) {
    return (
      <div className={GLASS + ' mx-auto max-w-xl p-10 text-center'}>
        <p className="text-xl font-extrabold">{data.enabled ? '🏆 New contest pools are coming soon!' : '🏆 Weekly Contest is Currently Paused — Coming Back Soon!'}</p>
        <a href="https://t.me/alworkers_official" target="_blank" rel="noreferrer" className="mt-5 inline-block rounded-full bg-cyan-400 px-5 py-2.5 text-sm font-extrabold text-slate-950">Join @alworkers_official</a>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {data.pools.map((p) => (
          <button key={p.id} type="button" onClick={() => setSelected(p.id)} aria-pressed={p.id === pool.id}
            className={'shrink-0 rounded-full border px-4 py-2 text-sm font-bold ' + (p.id === pool.id ? 'border-cyan-400 bg-cyan-400 text-slate-950' : 'border-[var(--al-border)]')}>
            {p.title}
          </button>
        ))}
      </div>
      <section className={GLASS + ' p-5 sm:p-7'}>
        <h1 className="text-2xl font-extrabold">{pool.title}</h1>
        <p className="mt-1 text-sm text-slate-300">{pool.description}</p>
        <p className="mt-3 font-mono text-sm font-bold text-cyan-300">⏳ {countdown(pool.ends_at, now)} <span className="text-slate-400">(UTC round)</span></p>
        <div className="mt-5 grid grid-cols-3 gap-2">
          {MEDALS.map((medal, i) => (
            <div key={medal} className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
              <p className="text-2xl">{medal}</p>
              {Number(pool.prizes[i]) > 0 && <p className="mt-1 text-sm font-extrabold">${Number(pool.prizes[i]).toFixed(2)} USDT</p>}
              {pool.labels[i] && <p className="text-xs text-cyan-200">{pool.labels[i]}</p>}
            </div>
          ))}
        </div>
      </section>
      <section className="space-y-2">
        {pool.top.length === 0 && <div className="al-card p-8 text-center text-sm text-[var(--al-muted)]">No scores yet. Be the first!</div>}
        {pool.top.map((row) => (
          <div key={row.rank} className="al-card flex items-center gap-3 px-4 py-3">
            <span className="w-8 text-center font-extrabold">{MEDALS[row.rank - 1] || row.rank}</span>
            <span className="flex-1 truncate text-sm font-bold">{row.user}</span>
            <span className="text-right text-sm font-extrabold tabular-nums">{Number(row.score)} <span className="text-[10px] text-[var(--al-muted)]">{UNIT[pool.type]}</span></span>
          </div>
        ))}
      </section>
    </div>
  );
}
