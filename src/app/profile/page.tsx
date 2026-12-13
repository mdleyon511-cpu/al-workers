'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile } from '@/lib/profile';
import WorkerQualityBadge from '@/components/WorkerQualityBadge';

export default function Profile() {
  const [p, setP] = useState<any>(null);
  const [quality, setQuality] = useState({ completedTasks: 0, approvalRate: 0, verifiedPro: false });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const { t } = useLang();

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const profile = await ensureProfile(supabase, user);
        if (!profile) throw new Error('Profile could not be loaded. Run supabase/migration-3-fix.sql in the Supabase SQL Editor, then refresh.');
        setP(profile);
        const { data: submissions, error: submissionsError } = await supabase.from('submissions').select('status').eq('worker', user.id);
        if (submissionsError) console.error('[profile] submission stats:', submissionsError.message);
        else {
          const approved = (submissions || []).filter((item) => item.status === 'approved').length;
          const rejected = (submissions || []).filter((item) => item.status === 'rejected').length;
          const reviewed = approved + rejected;
          const approvalRate = reviewed > 0 ? Math.round((approved / reviewed) * 1000) / 10 : 0;
          setQuality({ completedTasks: approved, approvalRate, verifiedPro: approved >= 5 && approvalRate >= 90 });
        }
      } catch (e: any) {
        console.error('[profile]', e);
        setError(e?.message || 'Something went wrong');
      }
    })();
  }, []);

  if (error) {
    return (
      <div className="rounded-xl bg-red-50 p-6 dark:bg-red-950">
        <h2 className="text-lg font-bold text-red-700 dark:text-red-300">⚠️ Could not load your profile</h2>
        <p className="mt-2 text-sm text-red-600 dark:text-red-300">{error}</p>
        <button onClick={() => location.reload()} className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white">Retry</button>
      </div>
    );
  }
  if (!p) return <SkeletonPage />;

  async function save(e: any) {
    e.preventDefault();
    setMsg('');
    try {
      const supabase = createClient();
      const { error: upError } = await supabase.from('profiles').update({
        name: p.name, username: p.username, country: p.country, city: p.city,
        occupation: p.occupation, main_device: p.main_device, language: p.language
      }).eq('id', p.id);
      if (upError) { setMsg('❌ ' + upError.message); return; }
      setMsg('✅ Profile saved!');
    } catch (e: any) { setMsg('❌ ' + (e?.message || 'Error')); }
  }

  const input = 'w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700';

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 flex flex-wrap items-center gap-2 text-2xl font-bold">👤 {t('profile')} <WorkerQualityBadge verified={quality.verifiedPro} /></h1>
      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-500">{t('approvalRate')}</p><p className="text-2xl font-bold">{quality.approvalRate.toFixed(1)}%</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-500">{t('completedTasksCount')}</p><p className="text-2xl font-bold">{quality.completedTasks}</p>
        </div>
      </div>
      <form onSubmit={save} className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div>
          <label className="text-sm text-gray-500">Email</label>
          <input disabled value={p.email || ''} className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2 text-gray-500 dark:border-gray-800 dark:bg-gray-800" />
        </div>
        <input placeholder="Full name" value={p.name || ''} onChange={(e) => setP({ ...p, name: e.target.value })} className={input} />
        <input placeholder="Username (unique)" value={p.username || ''} onChange={(e) => setP({ ...p, username: e.target.value })} className={input} />
        <div className="grid grid-cols-2 gap-3">
          <input placeholder="Country" value={p.country || ''} onChange={(e) => setP({ ...p, country: e.target.value })} className={input} />
          <input placeholder="City" value={p.city || ''} onChange={(e) => setP({ ...p, city: e.target.value })} className={input} />
        </div>
        <input placeholder="Occupation" value={p.occupation || ''} onChange={(e) => setP({ ...p, occupation: e.target.value })} className={input} />
        <select value={p.main_device || ''} onChange={(e) => setP({ ...p, main_device: e.target.value })} className={input}>
          <option value="">Select main device</option>
          <option value="Android">Android</option>
          <option value="iPhone">iPhone</option>
          <option value="Laptop">Laptop</option>
          <option value="Desktop">Desktop</option>
        </select>
        <input placeholder="Language (e.g. Bangla, English)" value={p.language || ''} onChange={(e) => setP({ ...p, language: e.target.value })} className={input} />
        <div className="rounded-lg bg-gray-100 p-3 text-sm dark:bg-gray-800">
          🎁 {t('referralCode')}: <b className="font-mono">{p.referral_code}</b>
        </div>
        {msg && <p className="text-sm font-semibold">{msg}</p>}
        <button className="w-full rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 py-2.5 font-bold text-white">{t('save')}</button>
      </form>
    </div>
  );
}
