'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { useLang } from '@/lib/i18n';
import { WELCOME_BONUS, REFERRAL_BONUS, MIN_WITHDRAW } from '@/lib/constants';

export default function Home() {
  const [checked, setChecked] = useState(false);
  const { t } = useLang();
  const router = useRouter();

  useEffect(() => {
    (async () => {
      try {
        const { data } = await createClient().auth.getUser();
        if (data.user) { router.replace('/dashboard'); return; }
      } catch (e) { console.error(e); }
      setChecked(true);
    })();
  }, [router]);

  if (!checked) return null;

  const features = [
    { icon: '🎁', title: 'Welcome Bonus', desc: 'Get ' + WELCOME_BONUS + ' USDT instantly when you create your account!' },
    { icon: '👥', title: 'Referral Bonus', desc: 'Friends who join with your code earn you ' + REFERRAL_BONUS + ' USDT each.' },
    { icon: '💵', title: 'Low Minimum Withdraw', desc: 'Withdraw from just ' + MIN_WITHDRAW + ' USDT — zero fees.' },
    { icon: '📋', title: 'Post & Do Tasks', desc: 'One account to post your own tasks and complete others.' },
    { icon: '🛡️', title: 'Secure Payments', desc: 'All transactions via USDT on BNB Smart Chain.' },
    { icon: '🔔', title: '24/7 Support', desc: 'Create a support ticket anytime — admins reply fast.' }
  ];

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-gradient-to-br from-blue-600 via-blue-500 to-cyan-500 p-8 text-white shadow-xl md:p-12">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="AL Workers" className="h-16 w-16 rounded-2xl shadow-lg" />
          <h1 className="text-4xl font-extrabold md:text-5xl">AL Workers</h1>
        </div>
        <p className="mt-4 max-w-2xl text-lg opacity-90">
          Earn USDT with microtasks — watch videos, visit links, complete surveys, install apps.
          Or launch your own tasks and let workers do the job. Secure crypto payments, zero fees on withdrawal.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/signup" className="rounded-xl bg-white px-6 py-3 font-bold text-blue-700 shadow transition hover:scale-105">Create Account</Link>
          <Link href="/login" className="rounded-xl border border-white/70 px-6 py-3 font-bold transition hover:bg-white/10">Login</Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg dark:border-gray-800 dark:bg-gray-900">
            <div className="text-3xl">{f.icon}</div>
            <h3 className="mt-2 text-lg font-bold">{f.title}</h3>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{f.desc}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl bg-gray-100 p-6 dark:bg-gray-900">
        <h2 className="text-lg font-bold">How to get started</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-gray-700 dark:text-gray-300">
          <li>Click Create Account — enter email, name, a unique username and password (solve the simple captcha).</li>
          <li>Verify your email — your welcome bonus of {WELCOME_BONUS} USDT lands instantly.</li>
          <li>Go to Find Task to earn, or Post Task to hire workers.</li>
          <li>Withdraw your USDT to your BNB Smart Chain wallet anytime.</li>
        </ol>
      </section>
    </div>
  );
}
