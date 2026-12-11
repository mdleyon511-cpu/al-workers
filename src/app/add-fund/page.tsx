'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { ADMIN_WALLET } from '@/lib/constants';

export default function AddFund() {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [sender, setSender] = useState('');
  const [txHash, setTxHash] = useState('');
  const [msg, setMsg] = useState('');
  const [list, setList] = useState<any[]>([]);

  async function load() {
    const supabase = createClient();
    const { data } = await supabase.from('add_fund_requests').select('*').order('created_at', { ascending: false });
    setList(data || []);
  }

  useEffect(() => { load(); }, []);

  async function send(e: any) {
    e.preventDefault();
    setMsg('');
    if (!txHash) { setMsg('❌ ট্রানজেকশন হ্যাশ আবশ্যক!'); return; }
    const supabase = createClient();
    const { error } = await supabase.from('add_fund_requests').insert({
      amount: Number(amount), sender_address: sender, tx_hash: txHash
    });
    if (error) { setMsg('❌ ' + error.message); return; }
    setMsg('✅ রিকোয়েস্ট পাঠানো হয়েছে! অ্যাডমিন ভেরিফাই করলে ব্যালেন্স যোগ হবে।');
    setOpen(false); setAmount(''); setSender(''); setTxHash('');
    load();
  }

  const badge: any = { pending: '⏳ Pending', verified: '✅ Verified', rejected: '❌ Rejected' };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">➕ Add Fund (USDT - BNB Smart Chain)</h1>
        <button onClick={() => setOpen(true)} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">Add Fund করো</button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={send} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 dark:bg-gray-900">
            <h2 className="text-lg font-bold">💰 অ্যাডমিনের ওয়ালেটে USDT পাঠান</h2>
            <div className="rounded-lg bg-gray-100 p-3 dark:bg-gray-800">
              <p className="text-xs text-gray-500">BNB Smart Chain (BEP-20) অ্যাড্রেস:</p>
              <p className="break-all font-mono text-sm font-bold">{ADMIN_WALLET}</p>
            </div>
            <input required type="number" step="0.01" placeholder="কত USDT পাঠালেন?" value={amount} onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
            <input placeholder="কোন অ্যাড্রেস থেকে পাঠালেন? (optional)" value={sender} onChange={(e) => setSender(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-gray-700" />
            <input required placeholder="Transaction Hash / TxID (আবশ্যক)" value={txHash} onChange={(e) => setTxHash(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-gray-700" />
            {msg && <p className="text-sm font-semibold">{msg}</p>}
            <button className="w-full rounded-lg bg-blue-600 py-2.5 font-bold text-white">Sent করেছি — Verify করাও</button>
          </form>
        </div>
      )}

      <h2 className="font-bold">অ্যাড ফান্ড হিস্ট্রি</h2>
      {list.map((f) => (
        <div key={f.id} className="rounded-xl border border-gray-200 p-4 text-sm dark:border-gray-800">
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
