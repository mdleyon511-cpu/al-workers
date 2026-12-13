'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Captcha from '@/components/Captcha';
import { getOrCreateDeviceId } from '@/lib/device';

function SignupForm() {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [referral, setReferral] = useState('');
  const [captchaOk, setCaptchaOk] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const ref = params.get('ref');
    if (ref) setReferral(ref);
  }, [params]);

  async function signup(e: any) {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError('দুটো পাসওয়ার্ড মিলছে না'); return; }
    if (password.length < 6) { setError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে'); return; }
    if (!captchaOk) { setError('ক্যাপচার ভুল উত্তর দিয়েছেন!'); return; }
    setBusy(true);
    const supabase = createClient();
    const { error: err } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name, username, referral_code: referral, device_id: getOrCreateDeviceId() },
        emailRedirectTo: window.location.origin + '/auth/callback'
      }
    });
    setBusy(false);
    if (err) { setError(err.message); return; }
    setSent(true);
  }

  function google() {
    const supabase = createClient();
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/auth/callback' }
    });
  }

  if (sent) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-gray-200 p-6 text-center dark:border-gray-800">
        <h1 className="text-2xl font-bold">✅ ইমেইল পাঠানো হয়েছে!</h1>
        <p className="mt-3 text-gray-600 dark:text-gray-400">
          আপনার ইমেইলে ({email}) একটি ভেরিফাই লিংক পাঠানো হয়েছে। লিংকে ক্লিক করলেই অ্যাকাউন্ট চালু হবে এবং 0.2 USDT ওয়েলকাম বোনাস পাবেন।
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">Create Account 📝</h1>
      <form onSubmit={signup} className="space-y-3 rounded-xl border border-gray-200 p-5 dark:border-gray-800">
        <input required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <input required placeholder="পুরো নাম (Name)" value={name} onChange={(e) => setName(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <input required placeholder="Username (ইউনিক হতে হবে)" value={username} onChange={(e) => setUsername(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <input required type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <input required type="password" placeholder="Confirm Password" value={confirm} onChange={(e) => setConfirm(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <input placeholder="রেফারেল কোড (থাকলে)" value={referral} onChange={(e) => setReferral(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <Captcha onValid={setCaptchaOk} />
        {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-blue-600 py-2.5 font-bold text-white disabled:opacity-50">
          {busy ? 'অপেক্ষা করুন...' : 'Sign Up'}
        </button>
        <button type="button" onClick={google} className="w-full rounded-lg border border-gray-300 py-2.5 font-semibold dark:border-gray-700">
          🔵 Google দিয়ে সাইনআপ
        </button>
        <p className="text-center text-sm text-gray-500">
          অ্যাকাউন্ট আছে? <a href="/login" className="text-blue-600 dark:text-blue-400">Login</a>
        </p>
      </form>
    </div>
  );
}

export default function Signup() {
  return <Suspense><SignupForm /></Suspense>;
}
