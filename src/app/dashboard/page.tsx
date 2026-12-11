'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function Dashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState({ approved: 0, review: 0, rejected: 0, withdrawn: 0, earned: 0 });
  const [week, setWeek] = useState<{ day: string; amount: number }[]>([]);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      setProfile(p);

      const { data: subs } = await supabase.from('submissions').select('status').eq('worker', user.id);
      const { data: wd } = await supabase.from('withdrawals').select('amount, status').eq('user', user.id);
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const { data: tx } = await supabase.from('transactions').select('amount, type, created_at').eq('user', user.id).gte('created_at', since);

      const approved = subs?.filter((s) => s.status === 'approved').length || 0;
      const review = subs?.filter((s) => s.status === 'on_review').length || 0;
      const rejected = subs?.filter((s) => s.status === 'rejected').length || 0;
      const withdrawn = wd?.filter((w) => w.status === 'complete').reduce((a, w) => a + Number(w.amount), 0) || 0;
      const earned = tx?.filter((t) => t.amount > 0).reduce((a, t) => a + Number(t.amount), 0) || 0;
      setStats({ approved, review, rejected, withdrawn, earned });

      const days: { day: string; amount: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const key = d.toISOString().slice(0, 10);
        const amount = tx?.filter((t) => t.type === 'task_earning' && t.created_at.slice(0, 10) === key)
          .reduce((a, t) => a + Number(t.amount), 0) || 0;
        days.push({ day: key.slice(5), amount });
      }
      setWeek(days);
    })();
  }, []);

  if (!profile) return <p>লোড হচ্ছে...</p>;

  const max = Math.max(...week.map((w) => w.amount), 0.01);

  return (
    <div className="space-y-6">
      {profile.status !== 'active' && (
        <div className="rounded-xl bg-red-100 p-4 font-semibold text-red-700 dark:bg-red-900 dark:text-red-200">
          ⚠️ আপনার অ্যাকাউন্ট {profile.status === 'restricted' ? 'Restricted' : 'Suspended'} করা হয়েছে। Support Ticket করুন।
        </div>
      )}

      <div className="rounded-2xl bg-gradient-to-r from-green-600 to-emerald-600 p-6 text-white">
        <p className="text-sm opacity-80">আপনার ব্যালেন্স</p>
        <h1 className="text-4xl font-extrabold">{Number(profile.balance).toFixed(2)} USDT</h1>
        <p className="mt-1 text-sm opacity-80">নমস্কার, {profile.name} (@{profile.username})</p>
        <p className="mt-1 text-xs opacity-70">রেফারেল কোড: <span className="font-mono font-bold">{profile.referral_code}</span> — বন্ধু সাইনআপের সময় এই কোড দিলে আপনি 0.1 USDT পাবেন</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { l: '✅ Approved Task', v: stats.approved },
          { l: '⏳ On Review', v: stats.review },
          { l: '❌ Rejected', v: stats.rejected },
          { l: '💸 মোট উইথড্র', v: stats.withdrawn.toFixed(2) + ' USDT' },
          { l: '📈 মোট আয়', v: stats.earned.toFixed(2) + ' USDT' },
          { l: '🔗 মোট রেফার', v: profile.referred_by ? 'হ্যাঁ' : 'এখনো নেই' }
        ].map((s) => (
          <div key={s.l} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
            <p className="text-sm text-gray-500">{s.l}</p>
            <p className="text-2xl font-bold">{s.v}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-gray-200 p-5 dark:border-gray-800">
        <h2 className="mb-4 font-bold">📊 উইকলি আয় (শেষ ৭ দিন)</h2>
        <div className="flex h-40 items-end gap-2">
          {week.map((d) => (
            <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs">{d.amount.toFixed(2)}</span>
              <div className="w-full rounded-t bg-blue-500" style={{ height: (d.amount / max) * 100 + '%' }} />
              <span className="text-xs text-gray-500">{d.day}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
