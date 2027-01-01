'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';

type Tx = { id: string; type: string; amount: number | string; note?: string | null; created_at: string };
type Filter = 'all' | 'income' | 'outgoing';

const labels: Record<string, string> = {
  task_earning: 'transactionTaskEarning', add_fund: 'transactionAddFund', withdraw: 'transactionWithdraw',
  withdraw_refund: 'transactionWithdrawRefund', task_post: 'transactionTaskPost',
  task_cancel_refund: 'transactionTaskRefund', welcome_bonus: 'transactionWelcomeBonus',
  referral_bonus: 'transactionReferralBonus', admin_adjust: 'transactionAdminAdjust'
};

export default function WalletActivity({ refreshKey = 0 }: { refreshKey?: number }) {
  const [items, setItems] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const { t } = useLang();

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const supabase = createClient();
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!user) {
          if (active) setItems([]);
          return;
        }

        const { data, error: queryError } = await supabase.from('transactions')
          .select('id, type, amount, note, created_at')
          .eq('user', user.id)
          .order('created_at', { ascending: false })
          .limit(12);
        if (queryError) throw queryError;
        if (active) setItems((data || []) as Tx[]);
      } catch (e: any) {
        console.error('[wallet-activity]', e);
        if (active) setError(e?.message || t('walletActivityError'));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshKey, t]);

  const visible = useMemo(() => items.filter((item) => {
    const amount = Number(item.amount);
    return filter === 'all' || (filter === 'income' ? amount > 0 : amount < 0);
  }), [items, filter]);

  return (
    <section className="space-y-3">
      <div className="al-card flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div>
          <p className="al-page-eyebrow">{t('walletActivityEyebrow')}</p>
          <h2 className="mt-1 text-lg font-extrabold">{t('walletActivity')}</h2>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('walletActivityDescription')}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'income', 'outgoing'] as Filter[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-pressed={filter === key}
              className={'rounded-full px-3 py-1.5 text-[10px] font-bold ' + (filter === key
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)]')}
            >
              {t(key === 'all' ? 'allTransactions' : key)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((n) => <div key={n} className="al-card h-14 animate-pulse" />)}
        </div>
      ) : error ? (
        <p role="alert" className="al-card p-5 text-xs text-rose-700">{error}</p>
      ) : visible.length === 0 ? (
        <div className="al-card px-5 py-9 text-center">
          <p className="text-sm font-bold">{items.length ? t('noTransactionsForFilter') : t('noWalletActivity')}</p>
          <p className="mt-1 text-xs text-[var(--al-muted)]">{t('walletActivityEmptyHelp')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map((item) => {
            const amount = Number(item.amount);
            const positive = amount >= 0;
            const label = labels[item.type];

            return (
              <article key={item.id} className="al-card group flex min-w-0 items-center gap-3 px-3 py-3 transition duration-150 hover:-translate-y-px hover:border-blue-300 hover:shadow-md dark:hover:border-blue-700 sm:gap-4 sm:px-4">
                <span className={'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ' + (positive
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300')}
                >
                  {positive ? '↓' : '↑'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-extrabold capitalize text-[var(--al-text)]">
                    {label ? t(label) : item.type.replace(/_/g, ' ')}
                  </span>
                  {item.note && <span className="mt-1 block truncate text-[10px] text-[var(--al-muted)]">{item.note}</span>}
                  <span className="mt-1 block text-[10px] text-[var(--al-muted)]">{new Date(item.created_at).toLocaleString()}</span>
                </span>
                <span className={'shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums ' + (positive
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-rose-600 dark:text-rose-300')}
                >
                  {positive ? '+' : '−'}{'$' + Math.abs(amount).toFixed(2)}
                </span>
              </article>
            );
          })}
        </div>
      )}

      <div className="al-card px-4 py-2.5 text-[10px] text-[var(--al-muted)] sm:px-5">{t('walletActivityLatestNote')}</div>
    </section>
  );
}
