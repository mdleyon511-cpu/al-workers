'use client';

import Link from 'next/link';
import { Suspense, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Captcha from '@/components/Captcha';
import { getOrCreateDeviceId } from '@/lib/device';
import { useLang } from '@/lib/i18n';
import AuthLayout from '@/components/AuthLayout';

function getSafeNextPath(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') && !value.startsWith('/auth/')
    ? value
    : '/dashboard';
}

function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [referral, setReferral] = useState(() => params.get('ref') || '');
  const nextPath = getSafeNextPath(params.get('next'));
  const [captchaOk, setCaptchaOk] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const { t } = useLang();

  async function signup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (password !== confirm) {
      setError(t('passwordsDoNotMatch'));
      return;
    }
    if (password.length < 6) {
      setError(t('passwordTooShort'));
      return;
    }
    if (!captchaOk) {
      setError(t('captchaIncorrect'));
      return;
    }

    setBusy(true);

    try {
      const supabase = createClient();
      const { error: signupError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { name: name.trim(), username: username.trim(), referral_code: referral.trim(), device_id: getOrCreateDeviceId() },
          emailRedirectTo: window.location.origin + '/auth/callback?next=' + encodeURIComponent(nextPath)
        }
      });

      if (signupError) {
        setError(signupError.message);
        setBusy(false);
        return;
      }

      setSent(true);
    } catch (signupError) {
      console.error('[signup] account creation failed:', signupError);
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
      console.error('[signup] Google sign up failed:', oauthError);
      setError(t('authUnexpectedError'));
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AuthLayout
        eyebrow={t('signup')}
        title={t('checkYourEmail')}
        description={t('verificationEmailSentDescription')}
        footer={
          <Link href={nextPath === '/dashboard' ? '/login' : '/login?next=' + encodeURIComponent(nextPath)} className="font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
            {t('backToLogin')}
          </Link>
        }
      >
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/35">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-2xl text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300">
            ✓
          </div>
          <p className="mt-4 text-sm font-bold text-emerald-900 dark:text-emerald-200">{email}</p>
          <p className="mt-2 text-sm leading-6 text-emerald-800 dark:text-emerald-300">{t('verificationEmailSentTip')}</p>
        </div>
        <button type="button" onClick={() => router.push(nextPath === '/dashboard' ? '/login' : '/login?next=' + encodeURIComponent(nextPath))} className="al-control al-control-primary mt-5 min-h-12 w-full rounded-xl">
          {t('backToLogin')}
        </button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      eyebrow={t('signup')}
      title={t('signupTitle')}
      description={t('signupDescription')}
      footer={
        <>
          {t('haveAccountAlready')}{' '}
          <Link href="/login" className="font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
            {t('signIn')}
          </Link>
        </>
      }
    >
      <form onSubmit={signup} className="space-y-3.5">
        <label className="block space-y-1.5 text-sm font-semibold">
          <span>{t('emailAddress')}</span>
          <input required type="email" autoComplete="email" inputMode="email" value={email}
            onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" className="al-field" />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>{t('fullName')}</span>
            <input required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)}
              placeholder={t('fullNamePlaceholder')} className="al-field" />
          </label>
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>{t('username')}</span>
            <input required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)}
              placeholder={t('usernamePlaceholder')} className="al-field" />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>{t('password')}</span>
            <input required type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={6}
              value={password} onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••" className="al-field" />
          </label>
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>{t('confirmPassword')}</span>
            <input required type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={6}
              value={confirm} onChange={(event) => setConfirm(event.target.value)}
              placeholder="••••••••" className="al-field" />
          </label>
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={() => setShowPassword((visible) => !visible)}
            className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
            {showPassword ? t('hidePassword') : t('showPassword')}
          </button>
        </div>

        <label className="block space-y-1.5 text-sm font-semibold">
          <span>{t('referralCodeOptional')}</span>
          <input value={referral} onChange={(event) => setReferral(event.target.value)}
            placeholder={t('referralCodePlaceholder')} className="al-field" />
        </label>

        <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3.5">
          <div className="mb-2 text-xs font-bold">{t('mathVerification')}</div>
          <Captcha onValid={setCaptchaOk} />
          <p className="mt-2 text-[10px] leading-5 text-[var(--al-muted)]">{t('captchaHelp')}</p>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <button type="submit" disabled={busy || !captchaOk} className="al-control al-control-primary min-h-12 w-full rounded-xl text-sm disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? t('creatingAccount') : t('createFreeAccount')}
        </button>

        <div className="flex items-center gap-3 py-1">
          <span className="h-px flex-1 bg-[var(--al-border)]" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--al-muted)]">{t('orContinueWith')}</span>
          <span className="h-px flex-1 bg-[var(--al-border)]" />
        </div>

        <button type="button" onClick={google} disabled={busy}
          className="al-control min-h-12 w-full rounded-xl text-sm disabled:cursor-not-allowed disabled:opacity-60">
          <span className="font-extrabold text-blue-600" aria-hidden="true">G</span>
          {t('signUpWithGoogle')}
        </button>
      </form>
    </AuthLayout>
  );
}

export default function Signup() {
  return (
    <Suspense fallback={<div className="mx-auto my-12 h-[560px] max-w-xl animate-pulse rounded-3xl bg-slate-200/70 dark:bg-slate-800/70" />}>
      <SignupForm />
    </Suspense>
  );
}
