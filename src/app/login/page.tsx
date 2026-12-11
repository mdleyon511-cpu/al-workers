'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function login(e: any) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const supabase = createClient();
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (err) { setError(err.message); return; }
    router.push('/dashboard');
    router.refresh();
  }

  function google() {
    const supabase = createClient();
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/auth/callback' }
    });
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">Login 🔐</h1>
      <form onSubmit={login} className="space-y-3 rounded-xl border border-gray-200 p-5 dark:border-gray-800">
        <input required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <input required type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-blue-600 py-2.5 font-bold text-white disabled:opacity-50">
          {busy ? 'অপেক্ষা করুন...' : 'Login'}
        </button>
        <button type="button" onClick={google} className="w-full rounded-lg border border-gray-300 py-2.5 font-semibold dark:border-gray-700">
          🔵 Google দিয়ে লগইন
        </button>
        <p className="text-center text-sm text-gray-500">
          অ্যাকাউন্ট নেই? <a href="/signup" className="text-blue-600 dark:text-blue-400">Create Account</a>
        </p>
      </form>
    </div>
  );
}
