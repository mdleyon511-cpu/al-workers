'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { MIN_WITHDRAW } from '@/lib/constants';

export default function Withdraw() {
  const [amount, setAmount] = useState('');
  const [address, setAddress] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [balance, setBalance] = useState(0);

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: p } = await supabase.from('profiles').select('balance').eq('id', user.id).single();
    setBalance(Number(p?.balance || 0));
    const { data: w } = await supabase.from('withdrawals').select('*').order('created_at', { ascending: false });
    setList(w || []);
  }

  useEffect(() => { load(); }, []);

  async function request(e: any) {
    e.preventDefault();
    setMsg('');
    if (Number(amount) < MIN_WITHDRAW) { setMsg('❌ মিনিমাম ' + MIN_WITHDRAW + ' USDT'); return; }
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.rpc('request_withdrawal', { p_amount: Number(amount), p_address: address });
    setBusy(false);
    if (error) { setMsg('❌ ' + error.message); return; }
    setMsg('✅ রিকোয়েস্ট পাঠানো হয়েছে! অ্যাডমিন দেখে টাকা পাঠাবে।');
    setAmount(''); setAddress('');
    load();
  }

  const badge: any = { pending: '⏳ Pending', complete: '✅ Complete', rejected: '❌ Rejected' };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">💸 Withdraw (USDT - BNB Smart Chain)</h1>
      <div className="rounded-xl bg-blue-50 p-4 text-sm dark:bg-blue-950">
        বর্তমান ব্যালেন্স: <b>{balance.toFixed(2)} USDT</b> — মিনিমাম উইথড্র <b>{MIN_WITHDRAW} USDT</b>, কোনো ফি নেই।
      </div>
      <form onSubmit={request} className="space-y-3 rounded-xl border border-gray-200 p-5 dark:border-gray-800">
        <input required type="number" step="0.01" placeholder="কত USDT তুলবেন?" value={amount} onChange={(e) => setAmount(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <input required placeholder="আপনার BNB Smart Chain অ্যাড্রেস (0x...)" value={address} onChange={(e) => setAddress(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-gray-700" />
        {msg && <p className="text-sm font-semibold">{msg}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-blue-600 py-2.5 font-bold text-white disabled:opacity-50">
          {busy ? 'পাঠানো হচ্ছে...' : 'Withdraw Request পাঠাও'}
        </button>
      </form>

      <h2 className="font-bold">উইথড্র হিস্ট্রি</h2>
      {list.map((w) => (
        <div key={w.id} className="rounded-xl border border-gray-200 p-4 text-sm dark:border-gray-800">
          <div className="flex flex-wrap items-center gap-2">
            <b>{w.amount} USDT</b>
            <span className="rounded-full bg-gray-100 px-3 py-0.5 font-semibold dark:bg-gray-800">{badge[w.status]}</span>
            <span className="break-all font-mono text-xs text-gray-500">{w.address}</span>
          </div>
          {w.status === 'rejected' && w.reason && <p className="mt-1 text-red-600">কারণ: {w.reason}</p>}
        </div>
      ))}
    </div>
  );
}
