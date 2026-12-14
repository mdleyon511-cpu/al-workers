'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import AuthLayout from '@/components/AuthLayout';

export default function ResetPassword() {
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [updated, setUpdated] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { t } = useLang();

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    (async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) console.error('[reset-password] session:', sessionError.message);
        if (!active) return;
        setHasSession(!!data.session);
      } catch (sessionError) {
        console.error('[reset-password] session check failed:', sessionError);
      } finally {
        if (active) setReady(true);
      }
    })();

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active && session) setHasSession(true);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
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
    if (!hasSession) {
      setError(t('resetSessionMissing'));
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });

      if (updateError) {
        setError(updateError.message);
        setBusy(false);
        return;
      }

      setUpdated(true);
      setBusy(false);
    } catch (updateError) {
      console.error('[reset-password] update failed:', updateError);
      setError(t('authUnexpectedError'));
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      eyebrow={t('accountSecurity')}
      title={updated ? t('passwordUpdatedTitle') : t('resetPasswordTitle')}
      description={updated ? t('passwordUpdatedDescription') : t('resetPasswordDescription')}
      footer={
        updated ? (
          <button type="button" onClick={() => router.replace('/dashboard')} className="font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
            {t('continueToDashboard')} →
          </button>
        ) : (
          <Link href="/login" className="font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
            ← {t('backToLogin')}
          </Link>
        )
      }
    >
      {!ready ? (
        <div className="space-y-3" aria-label={t('loading')}>
          <div className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      ) : updated ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/35">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-xl text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300">
            ✓
          </div>
          <p className="mt-3 text-sm leading-6 text-emerald-800 dark:text-emerald-300">{t('passwordUpdatedTip')}</p>
        </div>
      ) : !hasSession ? (
        <div className="space-y-4">
          <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800 dark:border-amber-900 dark:bg-amber-950/35 dark:text-amber-200">
            {t('resetSessionMissing')}
          </div>
          <Link href="/forgot-password" className="al-control al-control-primary min-h-12 w-full rounded-xl">
            {t('requestNewResetLink')}
          </Link>
        </div>
      ) : (
        <form onSubmit={updatePassword} className="space-y-4">
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>{t('newPassword')}</span>
            <input required minLength={6} type={showPassword ? 'text' : 'password'} autoComplete="new-password"
              value={password} onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••" className="al-field" />
          </label>
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>{t('confirmNewPassword')}</span>
            <input required minLength={6} type={showPassword ? 'text' : 'password'} autoComplete="new-password"
              value={confirm} onChange={(event) => setConfirm(event.target.value)}
              placeholder="••••••••" className="al-field" />
          </label>
          <div className="flex justify-end">
            <button type="button" onClick={() => setShowPassword((visible) => !visible)}
              className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
              {showPassword ? t('hidePassword') : t('showPassword')}
            </button>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
              {error}
            </div>
          )}

          <button type="submit" disabled={busy} className="al-control al-control-primary min-h-12 w-full rounded-xl disabled:cursor-not-allowed disabled:opacity-60">
            {busy ? t('updatingPassword') : t('updatePassword')}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
