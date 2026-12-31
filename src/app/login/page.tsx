'use client';

import Link from 'next/link';
import { Suspense, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import AuthLayout from '@/components/AuthLayout';

function getSafeNextPath(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') && !value.startsWith('/auth/')
    ? value
    : '/dashboard';
}

function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = getSafeNextPath(params.get('next'));
  const { t } = useLang();

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);

    try {
      const supabase = createClient();
      const { error: loginError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });

      if (loginError) {
        setError(loginError.message);
        setBusy(false);
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch (loginError) {
      console.error('[login] sign in failed:', loginError);
      setError(t('authUnexpectedError'));
      setBusy(false);
    }
  }

  async function google() {
    setError('');
    setBusy(true);

    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + '/auth/callback?next=' + encodeURIComponent(nextPath) }
      });

      if (oauthError) {
        setError(oauthError.message);
        setBusy(false);
      }
    } catch (oauthError) {
      console.error('[login] Google sign in failed:', oauthError);
      setError(t('authUnexpectedError'));
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      eyebrow={t('login')}
      title={t('loginTitle')}
      description={t('loginDescription')}
      footer={
        <>
          {t('noAccountYet')}{' '}
          <Link href={nextPath === '/dashboard' ? '/signup' : '/signup?next=' + encodeURIComponent(nextPath)} className="font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
            {t('createFreeAccount')}
          </Link>
        </>
      }
    >
      <form onSubmit={login} className="space-y-4">
        <label className="block space-y-1.5 text-sm font-semibold">
          <span>{t('emailAddress')}</span>
          <input
            required
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
            className="al-field"
          />
        </label>

        <label className="block space-y-1.5 text-sm font-semibold">
          <span>{t('password')}</span>
          <div className="relative">
            <input
              required
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              className="al-field pr-20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute inset-y-0 right-0 px-3 text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400"
              aria-label={showPassword ? t('hidePassword') : t('showPassword')}
            >
              {showPassword ? t('hidePassword') : t('showPassword')}
            </button>
          </div>
        </label>

        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
            {t('forgotPassword')}
          </Link>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <button type="submit" disabled={busy} className="al-control al-control-primary min-h-12 w-full rounded-xl text-sm disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? t('signingIn') : t('signIn')}
        </button>

        <div className="flex items-center gap-3 py-1">
          <span className="h-px flex-1 bg-[var(--al-border)]" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--al-muted)]">{t('orContinueWith')}</span>
          <span className="h-px flex-1 bg-[var(--al-border)]" />
        </div>

        <button
          type="button"
          onClick={google}
          disabled={busy}
          className="al-control min-h-12 w-full rounded-xl text-sm disabled:cursor-not-allowed disabled:opacity-60"
        >
          <svg className="h-[18px] w-[18px]" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" transform="translate(0 4)" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.74 7.17l7.66 5.94c4.47-4.13 7.12-10.2 7.12-17.58z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.43-.76-2.96-.76-4.59s.27-3.16.76-4.59l-7.98-6.19A23.9 23.9 0 000 24c0 3.86.92 7.51 2.55 10.78l7.98-6.19z" transform="translate(0 0)" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.87l-7.66-5.94c-2.13 1.43-4.86 2.27-8.24 2.27-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          {t('signInWithGoogle')}
        </button>
      </form>
    </AuthLayout>
  );
}

export default function Login() {
  return <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}><LoginForm /></Suspense>;
}
