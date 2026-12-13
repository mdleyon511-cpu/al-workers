'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ADMIN_WALLET } from '@/lib/constants';

export default function AddFund() {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [sender, setSender] = useState('');
  const [txHash, setTxHash] = useState('');
  const [msg, setMsg] = useState('');
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { t } = useLang();

  async function load() {
    try {
      const supabase = createClient();
      const { data } = await supabase.from('add_fund_requests').select('*').order('created_at', { ascending: false });
      setList(data || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function send(e: any) {
    e.preventDefault();
    setMsg('');
    if (!txHash) { setMsg('❌ Transaction hash is required!'); return; }
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setMsg('❌ Please log in first.'); return; }
      const { error } = await supabase.from('add_fund_requests').insert({
        user: user.id,
        amount: Number(amount),
        sender_address: sender,
        tx_hash: txHash
      });
      if (error) { setMsg('❌ ' + error.message); return; }
      setMsg('✅ Request sent! Admin will verify and add your balance.');
      setOpen(false); setAmount(''); setSender(''); setTxHash('');
      load();
    } catch (e: any) { setMsg('❌ ' + (e?.message || 'Error')); }
  }

  if (loading) return <SkeletonPage />;
  const badge: any = { pending: '⏳ ' + t('pending'), verified: '✅ Verified', rejected: '❌ ' + t('rejected') };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">➕ {t('addFund')} (USDT — BNB Smart Chain)</h1>
        <button onClick={() => setOpen(true)} className="rounded-lg bg-gradient-to-r from-cyan-600 to-teal-500 px-4 py-2 font-semibold text-white shadow">+ {t('addFund')}</button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={send} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-2xl dark:bg-gray-900">
            <h2 className="text-lg font-bold">💰 {t('walletNote')}</h2>
            <div className="rounded-lg bg-gray-100 p-3 dark:bg-gray-800">
              <p className="text-xs text-gray-500">BNB Smart Chain (BEP-20):</p>
              <p className="break-all font-mono text-sm font-bold">{ADMIN_WALLET}</p>
            </div>
            <input required type="number" step="0.01" placeholder={t('amount')} value={amount} onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
            <input placeholder={t('senderAddress')} value={sender} onChange={(e) => setSender(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-gray-700" />
            <input required placeholder={t('txHash')} value={txHash} onChange={(e) => setTxHash(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-gray-700" />
            {msg && <p className="text-sm font-semibold">{msg}</p>}
            <button className="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-teal-500 py-2.5 font-bold text-white">I have sent — Verify</button>
          </form>
        </div>
      )}

      <h2 className="font-bold">{t('history')}</h2>
      {list.map((f) => (
        <div key={f.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-2">
            <b>{f.amount} USDT</b>
            <span className="rounded-full bg-gray-100 px-3 py-0.5 font-semibold dark:bg-gray-800">{badge[f.status]}</span>
            <span className="break-all font-mono text-xs text-gray-500">{f.tx_hash}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
