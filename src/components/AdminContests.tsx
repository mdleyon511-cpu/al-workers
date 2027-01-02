'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Pool = any;
const toInput = (iso: string) => new Date(iso).toISOString().slice(0, 16);
const blank = () => ({
  id: '', pool_type: 'workers', title: '', description: '', is_active: false, prizes: ['0.50', '0.30', '0.20'], labels: ['', '', ''],
  starts_at: toInput(new Date().toISOString()), ends_at: toInput(new Date(Date.now() + 7 * 86400000).toISOString()),
});

export default function AdminContests() {
  const [data, setData] = useState<{ enabled: boolean; pools: Pool[] } | null>(null);
  const [form, setForm] = useState<any>(blank);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: result, error } = await createClient().rpc('admin_contests');
    if (error) setMessage(error.message);
    else setData(result);
  }, []);
  useEffect(() => { const timer = window.setTimeout(load, 0); return () => window.clearTimeout(timer); }, [load]);

  async function run(action: () => PromiseLike<{ error: { message: string } | null }>, done: string) {
    setBusy(true);
    const { error } = await action();
    setMessage(error ? error.message : done);
    await load();
    setBusy(false);
    return !error;
  }

  const save = (pool: any) => run(async () => {
    const response = await fetch('/api/admin/save-contest', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pool: { ...pool, prizes: pool.prizes.map((v: any) => Number(v) || 0) } }),
    });
    const result = await response.json().catch(() => null);
    return { error: response.ok ? null : { message: result?.error || 'Could not save the pool.' } };
  }, 'Saved.');

  async function award(pool: Pool) {
    const top = pool.top.slice(0, 3);
    const summary = top.map((w: any, i: number) => '#' + (i + 1) + ' ' + w.masked + ' — $' + pool.prizes[i] + ' ' + pool.labels[i]).join('\n');
    if (!window.confirm('Pay these prizes and announce on Telegram? This cannot be undone.\n\n' + summary)) return;
    await run(async () => {
      const response = await fetch('/api/admin/award-contest', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pool.id, winners: top.map((w: any) => w.user_id) }),
      });
      const result = await response.json().catch(() => null);
      return { error: response.ok ? null : { message: result?.error || 'Award failed.' } };
    }, 'Prizes awarded and announced.');
  }

  const local = (value: string) => {
    const date = new Date(value.slice(0, 16) + 'Z');
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  };
  const status = (pool: Pool) => pool.awarded_at ? 'AWARDED' : new Date(pool.ends_at).getTime() <= Date.now() ? 'ENDED'
    : !pool.is_active ? 'PAUSED' : new Date(pool.starts_at).getTime() > Date.now() ? 'UPCOMING' : 'LIVE';
  const BADGE: Record<string, string> = {
    LIVE: 'bg-emerald-500/15 text-emerald-500', UPCOMING: 'bg-cyan-500/15 text-cyan-500', PAUSED: 'bg-amber-500/15 text-amber-500',
    ENDED: 'bg-rose-500/15 text-rose-500', AWARDED: 'bg-violet-500/15 text-violet-500', OFF: 'bg-slate-500/15 text-slate-500',
  };
  const badge = (name: string) => <span className={'rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wider ' + BADGE[name]}>{name}</span>;
  const utc = (value: string) => new Date(value).toISOString().slice(0, 16).replace('T', ' ');

  const field = (key: string, value: any) => setForm((old: any) => ({ ...old, [key]: value }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-slate-950 via-[#0b1736] to-slate-900 p-5 text-white">
        <div>
          <p className="flex items-center gap-3 text-lg font-extrabold">Public Leaderboard {data && badge(data.enabled ? 'LIVE' : 'OFF')}</p>
          <a href="/leaderboard" target="_blank" className="text-xs font-bold text-cyan-300 underline">Open public page</a>
        </div>
        <button type="button" role="switch" aria-checked={Boolean(data?.enabled)} aria-label="Public leaderboard" disabled={!data || busy}
          onClick={() => run(() => createClient().rpc('admin_set_leaderboard', { p_on: !data?.enabled }), 'Updated.')}
          className={'relative h-8 w-14 shrink-0 rounded-full transition ' + (data?.enabled ? 'bg-cyan-400' : 'bg-slate-600')}>
          <span className={'absolute top-1 h-6 w-6 rounded-full bg-white transition-all ' + (data?.enabled ? 'left-7' : 'left-1')} />
        </button>
      </div>
      {message && <p aria-live="polite" className="al-card px-4 py-3 text-sm font-bold">{message}</p>}

      <div className="al-card space-y-4 p-4 sm:p-6">
        <h3 className="text-lg font-extrabold">{form.id ? 'Edit pool' : 'Create pool'}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-bold">Pool type
            <select className="al-field mt-1 min-h-11" value={form.pool_type} onChange={(e) => field('pool_type', e.target.value)}>
              <option value="workers">Top Workers</option><option value="depositors">Top Depositors</option><option value="referrers">Top Referrers</option>
            </select>
          </label>
          <label className="text-xs font-bold">Title
            <input placeholder="Weekly Top Referrers Contest" maxLength={80} className="al-field mt-1 min-h-11" value={form.title} onChange={(e) => field('title', e.target.value)} />
          </label>
        </div>
        <label className="block text-xs font-bold">Description
          <textarea rows={5} maxLength={300} placeholder="Tell users how to win: what counts, and what the prizes are." className="al-field mt-1 text-sm leading-6" value={form.description} onChange={(e) => field('description', e.target.value)} />
          <span className="block text-right font-normal text-[var(--al-muted)]">{form.description.length}/300</span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {(['starts_at', 'ends_at'] as const).map((key) => (
            <label key={key} className="text-xs font-bold">{key === 'starts_at' ? 'Start (UTC)' : 'End (UTC)'}
              <input type="datetime-local" className="al-field mt-1 min-h-11" value={form[key].slice(0, 16)} onChange={(e) => field(key, e.target.value + 'Z')} />
              <span className="mt-1 block font-normal text-[var(--al-muted)]">Your local time: {local(form[key])}</span>
            </label>
          ))}
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-bold">Prizes</legend>
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-[3rem_6.5rem_1fr] items-center gap-2">
              <span className="rounded-xl bg-cyan-500/15 py-2.5 text-center text-sm font-extrabold">#{i + 1}</span>
              <input type="number" min="0" max="1000" step="0.01" aria-label={'USDT prize ' + (i + 1)} className="al-field min-h-11" value={form.prizes[i]}
                onChange={(e) => field('prizes', form.prizes.map((v: any, n: number) => (n === i ? e.target.value : v)))} />
              <input aria-label={'Label ' + (i + 1)} placeholder="Optional label" maxLength={60} className="al-field min-h-11 min-w-0" value={form.labels[i]}
                onChange={(e) => field('labels', form.labels.map((v: string, n: number) => (n === i ? e.target.value : v)))} />
            </div>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--al-border)] pt-4">
          <label className="flex cursor-pointer items-center gap-3 text-sm font-bold">
            <input type="checkbox" role="switch" className="peer sr-only" checked={form.is_active} onChange={(e) => field('is_active', e.target.checked)} />
            <span className="relative h-7 w-12 rounded-full bg-slate-500 transition after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:bg-cyan-500 peer-checked:after:left-6 peer-focus-visible:ring-2" />
            Active
          </label>
          <div className="flex gap-2">
            <button type="button" className="al-control" onClick={() => setForm(blank())}>Clear</button>
            <button type="button" disabled={busy} className="al-control al-control-primary"
              onClick={async () => { if (await save({ ...form, starts_at: form.starts_at.slice(0, 16) + 'Z', ends_at: form.ends_at.slice(0, 16) + 'Z' })) setForm(blank()); }}>Save pool</button>
          </div>
        </div>
      </div>

      {data?.pools.map((pool) => {
        const state = status(pool);
        const rows = pool.awarded_at ? pool.winners : pool.top;
        return (
          <article key={pool.id} className="al-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-extrabold">{pool.title}</h4>{badge(state)}
            </div>
            <p className="text-xs text-[var(--al-muted)]">Top {pool.pool_type} · {utc(pool.starts_at)} → {utc(pool.ends_at)} UTC{pool.awarded_at ? '' : ' · ' + pool.participants + ' eligible'}</p>
            <p className="text-xs font-bold">{[0, 1, 2].map((i) => '#' + (i + 1) + ' $' + Number(pool.prizes[i]).toFixed(2)).join('  ·  ')}</p>
            {rows.length > 0 && (
              <ol className="space-y-1 text-sm">
                {rows.map((w: any) => <li key={w.rank} className="flex justify-between"><span>#{w.rank} {w.masked}</span><span className="font-bold">{pool.awarded_at ? '$' + w.amount : w.score}</span></li>)}
              </ol>
            )}
            {!pool.awarded_at && (
              <div className="flex flex-wrap gap-2 border-t border-[var(--al-border)] pt-3">
                <button type="button" className="al-control" onClick={() => { setForm({ ...pool, starts_at: new Date(pool.starts_at).toISOString(), ends_at: new Date(pool.ends_at).toISOString(), prizes: pool.prizes.map(String) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</button>
                <button type="button" disabled={busy} className="al-control" onClick={() => save({ ...pool, is_active: !pool.is_active })}>{pool.is_active ? 'Pause' : 'Resume'}</button>
                {(state === 'LIVE' || state === 'PAUSED') && <button type="button" disabled={busy} className="al-control" onClick={() => window.confirm('End this round now?') && save({ ...pool, ends_at: new Date().toISOString() })}>End now</button>}
                {state === 'ENDED' && <button type="button" disabled={busy || rows.length === 0} className="al-control al-control-primary" onClick={() => award(pool)}>Award Prizes &amp; Announce</button>}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
