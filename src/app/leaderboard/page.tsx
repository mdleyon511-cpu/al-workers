'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang, INTL_LOCALES } from '@/lib/i18n';

type Pool = {
  id: string; type: 'workers' | 'depositors' | 'referrers'; title: string; description: string; starts_at: string; ends_at: string;
  prizes: number[]; labels: string[]; top: { rank: number; user: string; score: number }[];
};

const MEDALS = ['🥇', '🥈', '🥉'];
const GLASS = 'rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-slate-950 via-[#0b1736] to-slate-900 text-white shadow-xl';
const TYPE_KEYS: Record<Pool['type'], string> = {
  workers: 'leaderboardTopWorkers',
  depositors: 'leaderboardTopDepositors',
  referrers: 'leaderboardTopReferrers'
};
const UNIT_KEYS: Record<Pool['type'], string> = {
  workers: 'leaderboardApprovedTasks',
  depositors: 'leaderboardUsdtDeposited',
  referrers: 'leaderboardValidReferrals'
};
const EMPTY_KEYS: Record<Pool['type'], string> = {
  workers: 'leaderboardEmptyWorkers',
  depositors: 'leaderboardEmptyDepositors',
  referrers: 'leaderboardEmptyReferrers'
};
const ACCENT = [
  'border-amber-400/60 from-amber-400/20',
  'border-slate-300/50 from-slate-300/15',
  'border-orange-500/50 from-orange-500/15',
];

function Countdown({ target, now, t }: { target: string; now: number; t: (key: string) => string }) {
  const seconds = Math.max(0, Math.floor((new Date(target).getTime() - now) / 1000));
  const parts: Array<[string, number]> = [
    [t('leaderboardDays'), Math.floor(seconds / 86400)],
    [t('leaderboardHours'), Math.floor((seconds % 86400) / 3600)],
    [t('leaderboardMins'), Math.floor((seconds % 3600) / 60)],
    [t('leaderboardSecs'), seconds % 60]
  ];

  return (
    <div className="grid max-w-sm grid-cols-4 gap-2" role="timer" aria-label={t('leaderboardCountdown')}>
      {parts.map(([label, value]) => (
        <div key={label} className="rounded-2xl border border-cyan-400/25 bg-cyan-400/10 py-2.5 text-center">
          <p className="font-mono text-2xl font-extrabold tabular-nums text-cyan-300">{String(value).padStart(2, '0')}</p>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
        </div>
      ))}
    </div>
  );
}

const prizeText = (pool: Pool, index: number) =>
  Number(pool.prizes[index]) > 0
    ? '$' + Number(pool.prizes[index]).toFixed(2) + ' USDT'
    : pool.labels[index] || '';

export default function LeaderboardPage() {
  const { t, lang } = useLang();
  const [data, setData] = useState<{ enabled: boolean; pools: Pool[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    const load = async () => {
      const { data: result, error } = await createClient().rpc('get_public_leaderboard');
      if (!active) return;
      setFailed(Boolean(error));
      if (!error) setData(result);
    };
    void load();
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const refresh = window.setInterval(() => { void load(); }, 30000);
    window.addEventListener('focus', load);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearInterval(refresh);
      window.removeEventListener('focus', load);
    };
  }, []);

  if (!data) {
    return (
      <div className={GLASS + ' p-8 text-center ' + (failed ? '' : 'animate-pulse')}>
        {failed ? t('leaderboardLoadError') : t('leaderboardLoading')}
      </div>
    );
  }

  const pool = data.pools.find((item) => item.id === selected) || data.pools[0];
  if (!data.enabled || !pool) {
    return (
      <div className={GLASS + ' mx-auto max-w-xl p-10 text-center'}>
        <p className="text-xl font-extrabold">
          {data.enabled ? t('leaderboardContestPoolsComingSoon') : t('leaderboardWeeklyContestPaused')}
        </p>
        <a href="https://t.me/alworkers_official" target="_blank" rel="noreferrer"
          className="mt-5 inline-block rounded-full bg-cyan-400 px-5 py-2.5 text-sm font-extrabold text-slate-950">
          {t('leaderboardJoinCommunity')}
        </a>
      </div>
    );
  }

  const upcoming = new Date(pool.starts_at).getTime() > now;
  const ended = new Date(pool.ends_at).getTime() <= now;
  const locale = INTL_LOCALES[lang];
  const unitLabel = t(UNIT_KEYS[pool.type]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {data.pools.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {data.pools.map((item) => (
            <button key={item.id} type="button" onClick={() => setSelected(item.id)} aria-pressed={item.id === pool.id}
              className={'shrink-0 rounded-full border px-4 py-2 text-sm font-bold ' + (item.id === pool.id ? 'border-cyan-400 bg-cyan-400 text-slate-950' : 'border-[var(--al-border)]')}>
              {item.title}
            </button>
          ))}
        </div>
      )}

      <header className={GLASS + ' p-5 sm:p-7'}>
        <span className="rounded-full border border-cyan-400/40 bg-cyan-400/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-cyan-300">
          {t(TYPE_KEYS[pool.type])}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">{pool.title}</h1>
        <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-300">{pool.description}</p>
        <p className="mb-2 mt-5 text-xs font-bold text-slate-400">
          {ended ? t('leaderboardRoundEndedReview') : upcoming ? t('leaderboardStartsIn') : t('leaderboardEndsIn')}
        </p>
        {!ended && <Countdown target={upcoming ? pool.starts_at : pool.ends_at} now={now} t={t} />}
        <p className="mt-3 text-[11px] text-slate-400">
          {new Date(pool.starts_at).toLocaleString(locale)} → {new Date(pool.ends_at).toLocaleString(locale)} ({t('leaderboardYourTime')})
        </p>
      </header>

      <div className="grid gap-2 sm:grid-cols-3">
        {MEDALS.map((medal, index) => {
          const leader = pool.top[index];
          return (
            <div key={medal} className={'rounded-3xl border bg-gradient-to-b to-slate-950 bg-slate-950 p-4 text-center text-white ' + ACCENT[index]}>
              <p className="text-3xl">{medal}</p>
              <p className="mt-1 text-lg font-extrabold">{prizeText(pool, index) || '—'}</p>
              {Number(pool.prizes[index]) > 0 && pool.labels[index] && <p className="text-xs text-cyan-200">{pool.labels[index]}</p>}
              <p className="mt-3 border-t border-white/10 pt-2 text-sm font-bold">{leader ? leader.user : t('leaderboardOpenSpot')}</p>
              <p className="text-[11px] text-slate-400">
                {leader ? new Intl.NumberFormat(locale).format(Number(leader.score)) + ' ' + unitLabel : t('leaderboardCouldBeYou')}
              </p>
            </div>
          );
        })}
      </div>

      <section className={GLASS + ' p-3 sm:p-4'}>
        <h2 className="px-1 pb-3 text-base font-extrabold">{t('leaderboardTop10')}</h2>
        {pool.top.length === 0 && (
          <p className="px-4 py-8 text-center text-sm text-slate-300">
            {upcoming ? t('leaderboardRoundNotStarted') : t(EMPTY_KEYS[pool.type])}
          </p>
        )}
        <ol className="space-y-2">
          {pool.top.map((row) => (
            <li key={row.rank} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sm font-extrabold">{MEDALS[row.rank - 1] || row.rank}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-extrabold">{row.user}</span>
                <span className="block text-[11px] tabular-nums text-slate-400">{new Intl.NumberFormat(locale).format(Number(row.score))} {unitLabel}</span>
              </span>
              {row.rank <= 3 && prizeText(pool, row.rank - 1) && (
                <span className="shrink-0 rounded-full bg-cyan-400/15 px-2.5 py-1 text-[11px] font-extrabold text-cyan-300">{prizeText(pool, row.rank - 1)}</span>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
