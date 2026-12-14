'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import AuthLayout from '@/components/AuthLayout';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const { t } = useLang();

  async function sendResetLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);

    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + '/auth/callback?next=%2Freset-password'
      });

      if (resetError) {
        setError(resetError.message);
        setBusy(false);
        return;
      }

      setSent(true);
    } catch (resetError) {
      console.error('[forgot-password] request failed:', resetError);
      setError(t('authUnexpectedError'));
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      eyebrow={t('accountSecurity')}
      title={sent ? t('resetEmailSentTitle') : t('forgotPasswordTitle')}
      description={sent ? t('resetEmailSentDescription') : t('forgotPasswordDescription')}
      footer={
        <Link href="/login" className="font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
          ← {t('backToLogin')}
        </Link>
      }
    >
      {sent ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/35">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-xl text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300">
            ✓
          </div>
          <p className="mt-4 break-all text-sm font-bold text-emerald-900 dark:text-emerald-200">{email}</p>
          <p className="mt-2 text-sm leading-6 text-emerald-800 dark:text-emerald-300">{t('resetEmailSentTip')}</p>
        </div>
      ) : (
        <form onSubmit={sendResetLink} className="space-y-4">
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>{t('emailAddress')}</span>
            <input required type="email" autoComplete="email" inputMode="email" value={email}
              onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" className="al-field" />
          </label>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
              {error}
            </div>
          )}

          <button type="submit" disabled={busy} className="al-control al-control-primary min-h-12 w-full rounded-xl disabled:cursor-not-allowed disabled:opacity-60">
            {busy ? t('sendingResetLink') : t('sendResetLink')}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
