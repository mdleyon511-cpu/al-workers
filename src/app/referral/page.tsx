'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile } from '@/lib/profile';

export default function Referral() {
  const [profile, setProfile] = useState<any>(null);
  const [referred, setReferred] = useState<any[]>([]);
  const [bonuses, setBonuses] = useState<any[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const { t } = useLang();

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const p = await ensureProfile(supabase, user);
        if (!p) throw new Error('Profile could not be loaded. Run supabase/migration-3-fix.sql in the Supabase SQL Editor, then refresh.');
        setProfile(p);
        const [refs, tx] = await Promise.all([
          supabase.from('profiles').select('username, name, created_at').eq('referred_by', p.id).order('created_at', { ascending: false }),
          supabase.from('transactions').select('amount, created_at').eq('user', p.id).eq('type', 'referral_bonus')
        ]);
        if (refs.error) console.error('[referral] refs:', refs.error.message);
        if (tx.error) console.error('[referral] tx:', tx.error.message);
        setReferred(refs.data || []);
        setBonuses(tx.data || []);
      } catch (e: any) {
        console.error('[referral]', e);
        setError(e?.message || 'Something went wrong');
      }
    })();
  }, []);

  if (error) {
    return (
      <div className="rounded-xl bg-red-50 p-6 dark:bg-red-950">
        <h2 className="text-lg font-bold text-red-700 dark:text-red-300">⚠️ Could not load referral data</h2>
        <p className="mt-2 text-sm text-red-600 dark:text-red-300">{error}</p>
        <button onClick={() => location.reload()} className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white">Retry</button>
      </div>
    );
  }
  if (!profile) return <SkeletonPage />;

  const link = typeof window !== 'undefined' ? window.location.origin + '/signup?ref=' + profile.referral_code : '';
  const totalBonus = bonuses.reduce((a, b) => a + Number(b.amount), 0);

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">🎁 {t('referral')}</h1>

      <div className="rounded-2xl bg-gradient-to-r from-violet-600 to-purple-500 p-6 text-white shadow-lg">
        <p className="text-sm opacity-80">{t('referralCode')}</p>
        <div className="mt-1 flex items-center gap-3">
          <span className="font-mono text-2xl font-extrabold tracking-wider">{profile.referral_code}</span>
          <button onClick={() => copy(profile.referral_code)} className="rounded-lg bg-white/20 px-3 py-1 text-sm font-semibold hover:bg-white/30">
            {copied ? t('copied') : t('copy')}
          </button>
        </div>
        <p className="mt-4 text-sm opacity-80">{t('referralLink')}</p>
        <div className="mt-1 flex gap-2">
          <input readOnly value={link} className="flex-1 rounded-lg bg-white/10 px-3 py-2 font-mono text-xs" />
          <button onClick={() => copy(link)} className="rounded-lg bg-white px-3 py-2 text-sm font-bold text-violet-700">
            {copied ? '✓' : t('copy')}
          </button>
        </div>
        <p className="mt-3 text-xs opacity-80">{t('shareLink')} — 0.1 USDT per signup.</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-500">{t('referredUsers')}</p>
          <p className="text-2xl font-bold">{referred.length}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-500">{t('referral')} Bonus</p>
          <p className="text-2xl font-bold text-green-600">{totalBonus.toFixed(2)} USDT</p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <h2 className="mb-3 font-bold">{t('referredUsers')}</h2>
        {referred.length === 0 && <p className="text-sm text-gray-500">No referrals yet — share your link!</p>}
        <div className="space-y-2">
          {referred.map((r) => (
            <div key={r.username + r.created_at} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm dark:bg-gray-800">
              <span className="font-medium">@{r.username}</span>
              <span className="text-gray-500">{new Date(r.created_at).toLocaleDateString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
