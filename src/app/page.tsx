import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { WELCOME_BONUS, REFERRAL_BONUS, TASK_FEE_PERCENT, MIN_WITHDRAW, ADMIN_WALLET } from '@/lib/constants';

export default async function Home() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect('/dashboard');

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 p-8 text-white">
        <h1 className="text-4xl font-extrabold">AL Workers এ স্বাগতম! 🎉</h1>
        <p className="mt-3 max-w-2xl text-lg">
          মাইক্রোটাস্ক করে USDT আয় করুন — ভিডিও দেখা, লিংক ভিজিট, সার্ভে, অ্যাপ ইনস্টল।
          অথবা নিজের টাস্ক পোস্ট করে অন্যদের দিয়ে কাজ করান। পেমেন্ট ১০০% নিরাপদ, BNB Smart Chain এ USDT দিয়ে।
        </p>
        <div className="mt-6 flex gap-3">
          <Link href="/signup" className="rounded-xl bg-white px-6 py-3 font-bold text-blue-700">Create Account</Link>
          <Link href="/login" className="rounded-xl border border-white px-6 py-3 font-bold">Login</Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {[
          { t: '🎁 ওয়েলকাম বোনাস', d: 'অ্যাকাউন্ট খুললেই সাথে সাথে ' + WELCOME_BONUS + ' USDT বোনাস!' },
          { t: '👥 রেফারেল বোনাস', d: 'বন্ধুর রেফারেল কোড দিলে সে ' + REFERRAL_BONUS + ' USDT পাবে (সাইনআপে)' },
          { t: '💵 মিনিমাম উইথড্র', d: 'মাত্র ' + MIN_WITHDRAW + ' USDT থেকেই উইথড্র করা যায়, কোনো ফি নেই' },
          { t: '📋 টাস্ক পোস্ট ও করা', d: 'এক অ্যাকাউন্টেই টাস্ক পোস্ট করুন আর করুন — যেভাবে খুশি' },
          { t: '🛡️ নিরাপদ পেমেন্ট', d: 'BNB Smart Chain USDT দিয়ে নিরাপদ লেনদেন' },
          { t: '🔔 সাপোর্ট ২৪/৭', d: 'সমস্যা হলে Support Ticket করুন, অ্যাডমিন উত্তর দেবে' }
        ].map((f) => (
          <div key={f.t} className="rounded-xl border border-gray-200 p-5 dark:border-gray-800">
            <h3 className="text-lg font-bold">{f.t}</h3>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{f.d}</p>
          </div>
        ))}
      </section>

      <section className="rounded-xl bg-gray-100 p-5 text-sm dark:bg-gray-900">
        <p className="font-semibold">কীভাবে শুরু করবেন?</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-gray-700 dark:text-gray-300">
          <li>Create Account ক্লিক করে ইমেইল, নাম, ইউনিক ইউজারনেম ও পাসওয়ার্ড দিন (সহজ ক্যাপচা সলভ করতে হবে)</li>
          <li>ইমেইলে যাওয়া ভেরিফাই লিংকে ক্লিক করুন — সাথে সাথে {'>'} {WELCOME_BONUS} USDT বোনাস পাবেন</li>
          <li>Find Task এ গিয়ে টাস্ক করুন বা Post Task এ গিয়ে টাস্ক দিন</li>
          <li>Withdraw এ গিয়ে আপনার BNB Smart Chain অ্যাড্রেসে USDT তুলুন</li>
        </ol>
      </section>
    </div>
  );
}
