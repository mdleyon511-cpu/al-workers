'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { MIN_WITHDRAW } from '@/lib/constants';
import { ensureProfile } from '@/lib/profile';

export default function Withdraw() {
  const [amount, setAmount] = useState('');
  const [address, setAddress] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const { t } = useLang();

  async function load() {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const p = await ensureProfile(supabase, user);
      if (p) setBalance(Number(p.balance));
      const { data: w } = await supabase.from('withdrawals').select('*').order('created_at', { ascending: false });
      setList(w || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function request(e: any) {
    e.preventDefault();
    setMsg('');
    if (Number(amount) < MIN_WITHDRAW) { setMsg('❌ Minimum withdraw is ' + MIN_WITHDRAW + ' USDT'); return; }
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('request_withdrawal', { p_amount: Number(amount), p_address: address });
      if (error) { setMsg('❌ ' + error.message); return; }
      setMsg('✅ Request sent! Admin will review and pay you.');
      setAmount(''); setAddress('');
      load();
    } catch (e: any) { setMsg('❌ ' + (e?.message || 'Error')); }
    finally { setBusy(false); }
  }

  if (loading) return <SkeletonPage />;
  const badge: any = { pending: '⏳ ' + t('pending'), complete: '✅ ' + t('complete'), rejected: '❌ ' + t('rejected') };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">💸 {t('withdraw')} (USDT — BNB Smart Chain)</h1>
      <div className="rounded-xl bg-blue-50 p-4 text-sm dark:bg-blue-950">
        {t('balance')}: <b>{balance.toFixed(2)} USDT</b> — {t('minWithdraw')}
      </div>
      <form onSubmit={request} className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <input required type="number" step="0.01" placeholder={t('amount')} value={amount} onChange={(e) => setAmount(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <input required placeholder={t('address')} value={address} onChange={(e) => setAddress(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-gray-700" />
        {msg && <p className="text-sm font-semibold">{msg}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-gradient-to-r from-emerald-600 to-green-500 py-2.5 font-bold text-white disabled:opacity-50">
          {t('sendRequest')}
        </button>
      </form>

      <h2 className="font-bold">{t('history')}</h2>
      {list.map((w) => (
        <div key={w.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-2">
            <b>{w.amount} USDT</b>
            <span className="rounded-full bg-gray-100 px-3 py-0.5 font-semibold dark:bg-gray-800">{badge[w.status]}</span>
            <span className="break-all font-mono text-xs text-gray-500">{w.address}</span>
          </div>
          {w.status === 'rejected' && w.reason && <p className="mt-1 text-red-600">{t('rejectReason')}: {w.reason}</p>}
        </div>
      ))}
    </div>
  );
}
