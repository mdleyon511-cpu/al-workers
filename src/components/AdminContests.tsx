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

  const save = (pool: any) => run(() => createClient().rpc('admin_save_contest', {
    p: { ...pool, prizes: pool.prizes.map((v: any) => Number(v) || 0), starts_at: pool.starts_at, ends_at: pool.ends_at },
  }), 'Saved.');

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

  const field = (key: string, value: any) => setForm((old: any) => ({ ...old, [key]: value }));

  return (
    <div className="space-y-4">
      <div className="al-card flex flex-wrap items-center gap-3 p-4">
        <strong>Public leaderboard: {data?.enabled ? 'ON' : 'OFF'}</strong>
        <button type="button" disabled={!data || busy} className="al-control al-control-primary"
          onClick={() => run(() => createClient().rpc('admin_set_leaderboard', { p_on: !data?.enabled }), 'Updated.')}>
          Turn {data?.enabled ? 'OFF' : 'ON'}
        </button>
        <p aria-live="polite" className="text-sm text-[var(--al-muted)]">{message}</p>
      </div>

      <div className="al-card grid gap-3 p-4 sm:grid-cols-2">
        <h3 className="font-extrabold sm:col-span-2">{form.id ? 'Edit pool' : 'Create pool'}</h3>
        <select aria-label="Pool type" className="al-field" value={form.pool_type} onChange={(e) => field('pool_type', e.target.value)}>
          <option value="workers">Top Workers</option><option value="depositors">Top Depositors</option><option value="referrers">Top Referrers</option>
        </select>
        <input aria-label="Title" placeholder="Title" maxLength={80} className="al-field" value={form.title} onChange={(e) => field('title', e.target.value)} />
        <input aria-label="Description" placeholder="Description" maxLength={300} className="al-field sm:col-span-2" value={form.description} onChange={(e) => field('description', e.target.value)} />
        {(['starts_at', 'ends_at'] as const).map((key) => (
          <label key={key} className="text-xs font-bold">{key === 'starts_at' ? 'Start (UTC)' : 'End (UTC)'}
            <input type="datetime-local" className="al-field mt-1" value={form[key].slice(0, 16)} onChange={(e) => field(key, e.target.value + 'Z')} />
          </label>
        ))}
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-2 sm:col-span-2">
            <input type="number" min="0" max="1000" step="0.01" aria-label={'Prize ' + (i + 1)} className="al-field !w-28" value={form.prizes[i]}
              onChange={(e) => field('prizes', form.prizes.map((v: any, n: number) => (n === i ? e.target.value : v)))} />
            <input aria-label={'Label ' + (i + 1)} placeholder={'#' + (i + 1) + ' USDT prize; optional extra label'} maxLength={60} className="al-field" value={form.labels[i]}
              onChange={(e) => field('labels', form.labels.map((v: string, n: number) => (n === i ? e.target.value : v)))} />
          </div>
        ))}
        <label className="text-sm font-bold"><input type="checkbox" checked={form.is_active} onChange={(e) => field('is_active', e.target.checked)} /> Active</label>
        <div className="flex justify-end gap-2">
          <button type="button" className="al-control" onClick={() => setForm(blank())}>Clear</button>
          <button type="button" disabled={busy} className="al-control al-control-primary"
            onClick={async () => { if (await save({ ...form, starts_at: form.starts_at.slice(0, 16) + 'Z', ends_at: form.ends_at.slice(0, 16) + 'Z' })) setForm(blank()); }}>Save pool</button>
        </div>
      </div>

      {data?.pools.map((pool) => {
        const ended = new Date(pool.ends_at).getTime() <= Date.now();
        const rows = pool.awarded_at ? pool.winners : pool.top;
        return (
          <div key={pool.id} className="al-card p-4">
            <p className="font-extrabold">{pool.title} <span className="text-xs text-[var(--al-muted)]">{pool.pool_type} · {pool.awarded_at ? 'AWARDED (locked)' : ended ? 'Ended' : pool.is_active ? 'Active' : 'Paused'} · ends {toInput(pool.ends_at).replace('T', ' ')} UTC</span></p>
            <ol className="mt-2 text-sm">
              {rows.map((w: any) => <li key={w.rank}>#{w.rank} {w.masked} — {pool.awarded_at ? '$' + w.amount : 'score ' + w.score}</li>)}
              {rows.length === 0 && <li className="text-[var(--al-muted)]">No eligible users yet.</li>}
            </ol>
            {!pool.awarded_at && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="al-control" onClick={() => setForm({ ...pool, starts_at: new Date(pool.starts_at).toISOString(), ends_at: new Date(pool.ends_at).toISOString(), prizes: pool.prizes.map(String) })}>Edit</button>
                <button type="button" disabled={busy} className="al-control" onClick={() => save({ ...pool, is_active: !pool.is_active })}>{pool.is_active ? 'Pause' : 'Activate'}</button>
                {!ended && <button type="button" disabled={busy} className="al-control" onClick={() => window.confirm('End this round now?') && save({ ...pool, ends_at: new Date().toISOString() })}>End now</button>}
                {ended && <button type="button" disabled={busy || rows.length === 0} className="al-control al-control-primary" onClick={() => award(pool)}>Award Prizes &amp; Announce</button>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
