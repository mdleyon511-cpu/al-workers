'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile, triggerAutoApprovals } from '@/lib/profile';
import WorkerQualityBadge from '@/components/WorkerQualityBadge';

export default function Dashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [week, setWeek] = useState<{ day: string; amount: number }[]>([]);
  const [recent, setRecent] = useState<any[]>([]);
  const [error, setError] = useState('');
  const { t } = useLang();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || !active) return;
        triggerAutoApprovals(supabase);
        const p = await ensureProfile(supabase, user);
        if (!active) return;
        if (!p) throw new Error('Profile could not be loaded. The database fix SQL may not have been run yet — see migration-3-fix.sql, then refresh this page.');
        setProfile(p);

        const [subs, wd, tx] = await Promise.all([
          supabase.from('submissions').select('status').eq('worker', user.id),
          supabase.from('withdrawals').select('amount, status').eq('user', user.id),
          supabase.from('transactions').select('amount, type, note, created_at').eq('user', user.id).gte('created_at', new Date(Date.now() - 7 * 86400000).toISOString()).order('created_at', { ascending: false })
        ]);
        if (subs.error) console.error('[dashboard] submissions:', subs.error.message);
        if (wd.error) console.error('[dashboard] withdrawals:', wd.error.message);
        if (tx.error) console.error('[dashboard] transactions:', tx.error.message);

        if (!active) return;
        const subsData = subs.data || [];
        const wdData = wd.data || [];
        const txData = tx.data || [];
        const completedTasks = subsData.filter((s) => s.status === 'approved').length;
        const rejectedTasks = subsData.filter((s) => s.status === 'rejected').length;
        const reviewedTasks = completedTasks + rejectedTasks;
        const approvalRate = reviewedTasks > 0 ? Math.round((completedTasks / reviewedTasks) * 1000) / 10 : 0;
        setStats({
          approved: completedTasks,
          review: subsData.filter((s) => s.status === 'on_review').length,
          rejected: rejectedTasks,
          completedTasks,
          approvalRate,
          verifiedPro: completedTasks >= 5 && approvalRate >= 90,
          withdrawn: wdData.filter((w) => w.status === 'complete').reduce((a, w) => a + Number(w.amount), 0),
          earned: txData.filter((x) => Number(x.amount) > 0).reduce((a, x) => a + Number(x.amount), 0)
        });
        setRecent(txData.slice(0, 6));

        const days: { day: string; amount: number }[] = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date(Date.now() - i * 86400000);
          const key = d.toISOString().slice(0, 10);
          days.push({ day: key.slice(5), amount: txData.filter((x) => x.type === 'task_earning' && x.created_at.slice(0, 10) === key).reduce((a, x) => a + Number(x.amount), 0) });
        }
        setWeek(days);
      } catch (e: any) {
        console.error('[dashboard]', e);
        if (active) setError(e?.message || 'Something went wrong');
      }
    })();
    return () => { active = false; };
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
  if (!profile || !stats) return <SkeletonPage />;

  const max = Math.max(...week.map((w) => w.amount), 0.01);
  const statusBadge: any = {
    active: 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300',
    restricted: 'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300',
    suspended: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'
  };
  const actions = [
    { href: '/find-task', label: t('findTask'), c: 'from-blue-600 to-cyan-500' },
    { href: '/post-task', label: t('postTask'), c: 'from-indigo-600 to-blue-500' },
    { href: '/withdraw', label: t('withdraw'), c: 'from-emerald-600 to-green-500' },
    { href: '/add-fund', label: t('addFund'), c: 'from-cyan-600 to-teal-500' },
    { href: '/referral', label: t('referral'), c: 'from-violet-600 to-purple-500' },
    { href: '/profile', label: t('profile'), c: 'from-slate-600 to-gray-500' },
    { href: '/support', label: t('support'), c: 'from-pink-600 to-rose-500' }
  ];

  return (
    <div className="space-y-6">
      {profile.status !== 'active' && (
        <div className="rounded-xl bg-red-100 p-4 font-semibold text-red-700 dark:bg-red-900 dark:text-red-200">
          ⚠️ {t('accountStatus')}: {profile.status}{profile.status_reason ? ' — ' + profile.status_reason : ''}. {t('support')}: /support
        </div>
      )}

      <div className="rounded-2xl bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm opacity-80">{t('balance')}</p>
            <h1 className="text-4xl font-extrabold">{'$' + Number(profile.balance).toFixed(2)} <span className="text-lg font-semibold opacity-80">USDT</span></h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm opacity-90">
              <span>Hi, {profile.name} (@{profile.username})</span>
              <WorkerQualityBadge verified={!!stats.verifiedPro} />
            </div>
          </div>
          <span className={'rounded-full px-4 py-1.5 text-sm font-bold ' + statusBadge[profile.status]}>{t(profile.status) || profile.status}</span>
        </div>
      </div>

      <div>
        <h2 className="mb-2 font-bold">{t('quickActions')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {actions.map((a) => (
            <Link key={a.href} href={a.href}
              className={'rounded-xl bg-gradient-to-r ' + a.c + ' p-3 text-center text-sm font-bold text-white shadow transition hover:scale-[1.03] hover:shadow-lg'}>
              {a.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { l: t('totalEarned'), v: '$' + stats.earned.toFixed(2) },
          { l: t('approved'), v: stats.approved },
          { l: t('onReview'), v: stats.review },
          { l: t('totalWithdrawn'), v: '        ].map((s) => (
          <div key={s.l} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900">
            <p className="text-sm text-gray-500">{s.l}</p>
            <p className="text-2xl font-bold">{s.v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <h2 className="mb-4 font-bold">📊 {t('weeklyEarnings')}</h2>
          <div className="flex h-36 items-end gap-2">
            {week.map((d) => (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px]">{d.amount.toFixed(2)}</span>
                <div className="w-full rounded-t bg-gradient-to-t from-blue-600 to-cyan-400 transition-all" style={{ height: (d.amount / max) * 100 + '%' }} />
                <span className="text-[10px] text-gray-500">{d.day}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <h2 className="mb-3 font-bold">🕘 {t('recentActivity')}</h2>
          {recent.length === 0 && <p className="text-sm text-gray-500">{t('earnedToday')}</p>}
          <div className="space-y-2">
            {recent.map((x) => (
              <div key={x.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm dark:bg-gray-800">
                <span className="font-medium">{x.type.replace('_', ' ')}</span>
                <span className={Number(x.amount) >= 0 ? 'font-bold text-green-600' : 'font-bold text-red-500'}>
                  {Number(x.amount) >= 0 ? '+' : ''}{Number(x.amount).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
 + stats.withdrawn.toFixed(2) },
          { l: t('approvalRate'), v: stats.approvalRate.toFixed(1) + '%' },
          { l: t('completedTasksCount'), v: stats.completedTasks }
        ].map((s) => (
          <div key={s.l} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900">
            <p className="text-sm text-gray-500">{s.l}</p>
            <p className="text-2xl font-bold">{s.v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <h2 className="mb-4 font-bold">📊 {t('weeklyEarnings')}</h2>
          <div className="flex h-36 items-end gap-2">
            {week.map((d) => (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px]">{d.amount.toFixed(2)}</span>
                <div className="w-full rounded-t bg-gradient-to-t from-blue-600 to-cyan-400 transition-all" style={{ height: (d.amount / max) * 100 + '%' }} />
                <span className="text-[10px] text-gray-500">{d.day}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <h2 className="mb-3 font-bold">🕘 {t('recentActivity')}</h2>
          {recent.length === 0 && <p className="text-sm text-gray-500">{t('earnedToday')}</p>}
          <div className="space-y-2">
            {recent.map((x) => (
              <div key={x.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm dark:bg-gray-800">
                <span className="font-medium">{x.type.replace('_', ' ')}</span>
                <span className={Number(x.amount) >= 0 ? 'font-bold text-green-600' : 'font-bold text-red-500'}>
                  {Number(x.amount) >= 0 ? '+' : ''}{Number(x.amount).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
