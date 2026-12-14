'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ensureProfile } from '@/lib/profile';
import WalletActivity from '@/components/WalletActivity';

type WalletStats = {
  balance: number;
  pendingDeposits: number;
  pendingDepositAmount: number;
  pendingWithdrawals: number;
  pendingWithdrawalAmount: number;
  incoming: number;
  outgoing: number;
};

function Icon({ path }: { path: string }) {
  return <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={path} /></svg>;
}

export default function WalletPage() {
  const [stats, setStats] = useState<WalletStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { t } = useLang();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) throw new Error(t('loginRequiredToSubmit'));

        const profile = await ensureProfile(supabase, user);
        if (!profile) throw new Error(t('profileLoadError'));

        const since = new Date(Date.now() - 30 * 86400000).toISOString();
        const [deposits, withdrawals, transactions] = await Promise.all([
          supabase.from('add_fund_requests').select('amount, status').eq('user', user.id),
          supabase.from('withdrawals').select('amount, status').eq('user', user.id),
          supabase.from('transactions').select('amount').eq('user', user.id).gte('created_at', since)
        ]);

        if (deposits.error) throw deposits.error;
        if (withdrawals.error) throw withdrawals.error;
        if (transactions.error) throw transactions.error;
        if (!active) return;

        const depositRows = deposits.data || [];
        const withdrawalRows = withdrawals.data || [];
        const ledgerRows = transactions.data || [];
        const pendingDeposits = depositRows.filter((row) => row.status === 'pending');
        const pendingWithdrawals = withdrawalRows.filter((row) => row.status === 'pending');
        setStats({
          balance: Number(profile.balance || 0),
          pendingDeposits: pendingDeposits.length,
          pendingDepositAmount: pendingDeposits.reduce((sum, row) => sum + Number(row.amount || 0), 0),
          pendingWithdrawals: pendingWithdrawals.length,
          pendingWithdrawalAmount: pendingWithdrawals.reduce((sum, row) => sum + Number(row.amount || 0), 0),
          incoming: ledgerRows.filter((row) => Number(row.amount) > 0).reduce((sum, row) => sum + Number(row.amount), 0),
          outgoing: ledgerRows.filter((row) => Number(row.amount) < 0).reduce((sum, row) => sum + Math.abs(Number(row.amount)), 0)
        });
      } catch (loadError: any) {
        console.error('[wallet] load failed:', loadError);
        if (active) setError(loadError?.message || t('walletOverviewError'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  if (loading) return <SkeletonPage />;
  if (error || !stats) {
    return <div role="alert" className="al-card mx-auto max-w-2xl p-6"><h1 className="text-lg font-extrabold">{t('walletOverview')}</h1><p className="mt-2 text-sm text-rose-700 dark:text-rose-300">{error || t('walletOverviewError')}</p><button type="button" onClick={() => location.reload()} className="al-control al-control-primary mt-4">{t('retry')}</button></div>;
  }

  const metricCards = [
    { label: t('pendingDeposits'), count: stats.pendingDeposits, amount: stats.pendingDepositAmount, tone: 'blue', icon: 'M12 5v14m-7-7h14' },
    { label: t('pendingWithdrawals'), count: stats.pendingWithdrawals, amount: stats.pendingWithdrawalAmount, tone: 'amber', icon: 'M5 12h14m-7-7 7 7-7 7' },
    { label: t('moneyIn'), count: null, amount: stats.incoming, tone: 'green', icon: 'M12 19V5m-7 7 7-7 7 7' },
    { label: t('moneyOut'), count: null, amount: stats.outgoing, tone: 'rose', icon: 'M12 5v14m-7-7 7 7 7-7' }
  ];

  return (
    <div className="al-enter space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="al-page-eyebrow">{t('walletCenter')}</p><h1 className="al-page-title mt-1">{t('walletOverview')}</h1><p className="al-page-description max-w-2xl">{t('walletOverviewIntro')}</p></div>
        <div className="flex flex-wrap gap-2">
          <Link href="/add-fund" className="al-control al-control-primary min-h-10 rounded-xl px-4 text-xs">＋ {t('addFund')}</Link>
          <Link href="/withdraw" className="al-control min-h-10 rounded-xl px-4 text-xs">↗ {t('withdraw')}</Link>
        </div>
      </section>

      <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#133c7a] via-blue-700 to-cyan-700 p-5 text-white shadow-lg sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-2 -top-8 h-44 w-44 rounded-full border border-white/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div><p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-100/80">{t('availableWalletBalance')}</p><p className="al-wallet-balance-value mt-2 text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">{'$' + stats.balance.toFixed(2)} <span className="text-base text-blue-100">USDT</span></p><p className="mt-2 text-xs text-blue-100/80">{t('walletOverviewBalanceNote')}</p></div>
          <span className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold">{t('walletOverviewUpdated')}</span>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metricCards.map((item) => (
          <article key={item.label} className="al-card flex items-start gap-3 p-4 transition duration-150 hover:-translate-y-0.5 hover:shadow-md">
            <span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' + (item.tone === 'blue' ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : item.tone === 'amber' ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' : item.tone === 'green' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300')}><Icon path={item.icon} /></span>
            <div className="min-w-0"><p className="text-xs font-semibold text-[var(--al-muted)]">{item.label}</p><p className="mt-1 text-xl font-extrabold tabular-nums">{'$' + item.amount.toFixed(2)}</p>{item.count !== null && <p className="mt-1 text-[10px] text-[var(--al-muted)]">{item.count} {t('requests')}</p>}{item.count === null && <p className="mt-1 text-[10px] text-[var(--al-muted)]">{t('lastThirtyDays')}</p>}</div>
          </article>
        ))}
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <Link href="/add-fund" className="group al-card flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><Icon path="M12 5v14m-7-7h14" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold">{t('addFund')}</span><span className="mt-1 block text-xs text-[var(--al-muted)]">{t('walletAddFundShortcut')}</span></span><span className="text-[var(--al-muted)] transition group-hover:translate-x-1">→</span>
        </Link>
        <Link href="/withdraw" className="group al-card flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"><Icon path="M12 19V5m-7 7 7-7 7 7" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold">{t('withdraw')}</span><span className="mt-1 block text-xs text-[var(--al-muted)]">{t('walletWithdrawShortcut')}</span></span><span className="text-[var(--al-muted)] transition group-hover:translate-x-1">→</span>
        </Link>
      </section>

      <WalletActivity />
      <p className="text-[10px] leading-5 text-[var(--al-muted)]">{t('walletOverviewLedgerNote')}</p>
    </div>
  );
}
