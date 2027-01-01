'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ADMIN_WALLET } from '@/lib/constants';
import { DEFAULT_PAYMENT_CONFIG, loadPaymentConfig, type PaymentConfig, type PaymentMethod } from '@/lib/payments';
import { ensureProfile } from '@/lib/profile';
import WalletActivity from '@/components/WalletActivity';

type Filter = 'all' | 'pending' | 'verified' | 'rejected';

export default function AddFund() {
  const [amount, setAmount] = useState('');
  const [sender, setSender] = useState('');
  const [txHash, setTxHash] = useState('');
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [requests, setRequests] = useState<any[]>([]);
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>('usdt_bep20');
  const [config, setConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const [filter, setFilter] = useState<Filter>('all');
  const [copied, setCopied] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const requestKeyRef = useRef<{ signature: string; key: string } | null>(null);
  const { t } = useLang();

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) { setRequests([]); setBalance(0); return; }
      const [profile, history, paymentConfig] = await Promise.all([
        ensureProfile(supabase, user),
        supabase.from('add_fund_requests').select('*').eq('user', user.id).order('created_at', { ascending: false }).limit(50),
        loadPaymentConfig(supabase)
      ]);
      if (!profile) throw new Error(t('profileLoadError'));
      if (history.error) throw history.error;
      setBalance(Number(profile.balance || 0));
      setRequests(history.data || []);
      setConfig(paymentConfig);
    } catch (error: any) {
      console.error('[add-fund] load failed:', error);
      setSuccess(false);
      setMessage(error?.message || t('walletLoadError'));
    } finally { setLoading(false); }
  }, [t]);

  useEffect(() => {
    const loadTask = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(loadTask);
  }, [load]);

  const visibleRequests = useMemo(() => requests.filter((item) => filter === 'all' || item.status === filter), [requests, filter]);
  const estimatedBdt = Math.max(0, Number(amount) || 0) * config.usdtBdtRate;

  async function copyValue(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(''), 1800);
    } catch { setSuccess(false); setMessage(t('copyFailed')); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(''); setBusy(true);
    try {
      const value = Number(amount);
      if (!Number.isFinite(value) || value <= 0) throw new Error(t('enterValidAmount'));
      if (!txHash.trim()) throw new Error(t('trxId'));
      if (method !== 'usdt_bep20' && !sender.trim()) throw new Error(t('senderPhone'));

      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error(t('loginRequiredToSubmit'));

      const requestSignature = JSON.stringify({ userId: user.id, amount: value, paymentMethod: method, sender: sender.trim(), transactionReference: txHash.trim() });
      const idempotencyKey = requestKeyRef.current?.signature === requestSignature ? requestKeyRef.current.key : crypto.randomUUID();
      requestKeyRef.current = { signature: requestSignature, key: idempotencyKey };

      if (method === 'usdt_bep20') {
        const { error } = await supabase.rpc('create_usdt_add_fund_request', {
          p_amount: value, p_sender_address: sender.trim(), p_tx_hash: txHash.trim(), p_idempotency_key: idempotencyKey
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc('create_mobile_add_fund_request', {
          p_amount: value, p_payment_method: method, p_sender_phone: sender.trim(), p_tx_hash: txHash.trim(), p_idempotency_key: idempotencyKey
        });
        if (error) throw error;
      }

      requestKeyRef.current = null;
      setSuccess(true); setMessage(t('requestSubmitted'));
      setAmount(''); setSender(''); setTxHash(''); setMethod('usdt_bep20'); setFilter('all');
      setRefreshKey((key) => key + 1);
      await load(false);
    } catch (error: any) {
      console.error('[add-fund] submit failed:', error);
      setSuccess(false); setMessage(error?.message || t('requestFailed'));
    } finally { setBusy(false); }
  }

  if (loading) return <SkeletonPage />;
  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: t('allRequests') }, { value: 'pending', label: t('pending') },
    { value: 'verified', label: t('verified') }, { value: 'rejected', label: t('rejected') }
  ];

  return (
    <div className="al-enter space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="al-page-eyebrow">{t('walletCenter')}</p><h1 className="al-page-title mt-1">{t('addFund')}</h1><p className="al-page-description max-w-2xl">{t('addFundIntro')}</p></div>
        <Link href="/withdraw" className="al-control min-h-10 rounded-xl px-4 text-xs">{t('goToWithdraw')} →</Link>
      </section>

      <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#143b7d] via-blue-700 to-cyan-700 p-5 text-white shadow-lg sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div><p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-100/80">{t('availableWalletBalance')}</p><p className="al-wallet-balance-value mt-2 text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">{'$' + balance.toFixed(2)} <span className="text-base text-blue-100">USDT</span></p><p className="mt-2 text-xs text-blue-100/80">{t('fundsAddedAfterVerification')}</p></div>
          <div className="flex flex-wrap gap-2 text-xs font-bold"><span className="rounded-xl border border-white/20 bg-white/10 px-3 py-2">{requests.filter((item) => item.status === 'pending').length} {t('pendingRequests')}</span><span className="rounded-xl border border-white/20 bg-white/10 px-3 py-2">{requests.filter((item) => item.status === 'verified').length} {t('verifiedRequests')}</span></div>
        </div>
      </section>

      {message && <div role="status" className={'rounded-xl border p-3 text-sm font-semibold ' + (success ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200')}>{message}</div>}

      <section className="grid items-start gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <form onSubmit={submit} className="al-card space-y-5 p-4 sm:p-6">
          <div><p className="al-page-eyebrow">{t('depositDetails')}</p><h2 className="mt-1 text-lg font-extrabold">{t('createFundRequest')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('fundRequestDescription')}</p></div>
          <div className="space-y-2">
            <div><p className="text-xs font-extrabold">{t('paymentMethod')}</p><p className="mt-1 text-[10px] text-[var(--al-muted)]">{t('choosePaymentMethod')}</p></div>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { value: 'usdt_bep20' as PaymentMethod, label: t('usdtBep20'), meta: 'BNB Smart Chain · BEP-20', icon: '₮', enabled: true },
                { value: 'bkash' as PaymentMethod, label: t('bkash'), meta: t('mobilePayment'), icon: 'b', enabled: config.bkashEnabled && !!config.bkashNumber },
                { value: 'nagad' as PaymentMethod, label: t('nagad'), meta: t('mobilePayment'), icon: 'N', enabled: config.nagadEnabled && !!config.nagadNumber }
              ].filter((option) => option.enabled).map((option) => (
                <button key={option.value} type="button" disabled={busy}
                  onClick={() => { setMethod(option.value); setSender(''); setMessage(''); }}
                  aria-pressed={method === option.value}
                  className={'min-h-[88px] rounded-2xl border p-3 text-left transition disabled:opacity-50 ' + (method === option.value
                    ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/15 dark:border-blue-400 dark:bg-blue-950/40'
                    : 'border-[var(--al-border)] bg-[var(--al-surface)] hover:border-blue-300 dark:hover:border-blue-800')}>
                  <span className="flex items-center gap-2">
                    <span className={'flex h-8 w-8 items-center justify-center rounded-xl text-sm font-extrabold ' + (method === option.value ? 'bg-blue-600 text-white' : 'bg-[var(--al-surface-soft)] text-[var(--al-text)]')}>{option.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold text-[var(--al-text)]">{option.label}</span>
                      <span className="mt-0.5 block text-[9px] font-medium text-[var(--al-muted)]">{option.meta}</span>
                    </span>
                  </span>
                  <span className={'mt-3 block text-[9px] font-extrabold ' + (method === option.value ? 'text-blue-700 dark:text-blue-300' : 'text-[var(--al-muted)]')}>{method === option.value ? t('selected') : t('selectMethod')}</span>
                </button>
              ))}
            </div>
          </div>
          {method === 'usdt_bep20' ? (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900 dark:bg-blue-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-300">{t('sendUsdtToAddress')}</p><span className="rounded-full bg-white/70 px-2.5 py-1 text-[9px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-200">BEP-20</span></div>
              <p className="mt-2 break-all font-mono text-xs font-bold leading-6 text-[var(--al-text)]">{ADMIN_WALLET}</p>
              <button type="button" onClick={() => void copyValue(ADMIN_WALLET, 'wallet')} className="mt-3 al-control min-h-9 rounded-lg px-3 text-xs">{copied === 'wallet' ? t('copied') : t('copyAddress')}</button>
              <p className="mt-3 text-[10px] leading-5 text-blue-800 dark:text-blue-200">{t('networkWarning')}</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-pink-200 bg-pink-50/70 p-4 dark:border-pink-900 dark:bg-pink-950/25">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-pink-700 dark:text-pink-300">{t('sendToAdminNumber')}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="font-mono text-lg font-extrabold">{method === 'bkash' ? config.bkashNumber : config.nagadNumber}</p><button type="button" onClick={() => void copyValue(method === 'bkash' ? config.bkashNumber : config.nagadNumber, 'mobile')} className="al-control min-h-8 rounded-lg px-2.5 text-[10px]">{copied === 'mobile' ? t('copied') : t('copyNumber')}</button></div>
              <p className="mt-3 text-xs text-[var(--al-muted)]">{t('exchangeRate')}: <strong className="text-[var(--al-text)]">1 USDT = ৳{config.usdtBdtRate.toFixed(2)}</strong></p>
              <p className="mt-1 text-xs text-[var(--al-muted)]">{t('estimatedBdt')}: <strong className="text-[var(--al-text)]">৳{estimatedBdt.toFixed(2)}</strong></p>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-xs font-bold"><span>{t('amount')}</span><div className="relative">
              <input required type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} className="al-field min-h-12 pr-16 text-lg font-extrabold tabular-nums" />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-bold text-[var(--al-muted)]">USDT</span>
            </div></label>
            <label className="block space-y-1.5 text-xs font-bold"><span>{method === 'usdt_bep20' ? t('senderWalletAddressOptional') : method === 'bkash' ? t('senderBkashNumber') : t('senderNagadNumber')}</span>
              <input required={method !== 'usdt_bep20'} value={sender} onChange={(event) => setSender(event.target.value)} placeholder={method === 'usdt_bep20' ? t('senderAddressOptional') : method === 'bkash' ? t('senderBkashNumberPlaceholder') : t('senderNagadNumberPlaceholder')} className="al-field min-h-12 text-sm" />
            </label>
          </div>
          <label className="block space-y-1.5 text-xs font-bold"><span>{t('trxId')}</span>
            <input required value={txHash} onChange={(event) => setTxHash(event.target.value)} placeholder={t('enterTransactionId')} className="al-field min-h-12 font-mono text-xs" />
            <span className="block text-[10px] font-normal leading-5 text-[var(--al-muted)]">{t('transactionIdHelp')}</span>
          </label>
          <button type="submit" disabled={busy || !amount || Number(amount) <= 0 || !txHash.trim() || (method !== 'usdt_bep20' && !sender.trim())} className="al-control al-control-primary min-h-12 w-full rounded-xl text-sm disabled:cursor-not-allowed disabled:opacity-50">{busy ? t('submittingRequest') : t('submitFundRequest')} →</button>
        </form>

        <aside className="space-y-4">
          <div className="al-card p-4 sm:p-5"><div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">✓</span><h3 className="text-sm font-extrabold">{t('howDepositWorks')}</h3></div>
            <ol className="mt-4 space-y-3">{[t('depositStepOne'), t('depositStepTwo'), t('depositStepThree')].map((step, index) => <li key={index} className="flex gap-3 text-xs leading-5 text-[var(--al-muted)]"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--al-surface-soft)] text-[10px] font-extrabold text-[var(--al-text)]">{index + 1}</span><span className="pt-0.5">{step}</span></li>)}</ol>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900 dark:bg-amber-950/30"><p className="text-xs font-extrabold text-amber-900 dark:text-amber-200">{t('depositSafetyTitle')}</p><p className="mt-2 text-xs leading-5 text-amber-800 dark:text-amber-300">{t('depositSafetyDescription')}</p></div>
          <div className="al-card p-4"><p className="text-xs font-extrabold">{t('needHelpWithPayment')}</p><p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{t('paymentSupportDescription')}</p><Link href="/support" className="mt-3 inline-flex text-xs font-bold text-blue-600 hover:underline dark:text-blue-400">{t('contactSupport')} →</Link></div>
        </aside>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="al-page-eyebrow">{t('depositHistoryEyebrow')}</p><h2 className="mt-1 text-lg font-extrabold">{t('depositRequests')}</h2></div><span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface)] px-3 py-2 text-xs font-bold text-[var(--al-muted)]">{visibleRequests.length} {t('requests')}</span></div>
        <div className="al-card flex flex-wrap gap-2 p-3">{filters.map((option) => <button key={option.value} type="button" onClick={() => setFilter(option.value)} aria-pressed={filter === option.value} className={'rounded-full px-3 py-2 text-xs font-bold ' + (filter === option.value ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)]')}>{option.label} <span className="ml-1 opacity-70">{option.value === 'all' ? requests.length : requests.filter((item) => item.status === option.value).length}</span></button>)}</div>
        {visibleRequests.length === 0 ? <div className="al-card px-5 py-10 text-center"><h3 className="text-sm font-extrabold">{requests.length === 0 ? t('noDepositRequests') : t('noRequestsForFilter')}</h3><p className="mt-1 text-xs text-[var(--al-muted)]">{t('depositHistoryEmptyHelp')}</p></div>
        : <div className="space-y-2">{visibleRequests.map((item) => {
          const paymentLabel = item.payment_method === 'bkash' ? t('bkash') : item.payment_method === 'nagad' ? t('nagad') : t('usdtBep20');
          return (
            <article key={item.id} className="al-card group min-w-0 overflow-hidden transition duration-150 hover:-translate-y-px hover:border-blue-300 hover:shadow-md dark:hover:border-blue-700">
              <div className="flex min-w-0 flex-wrap items-center gap-2 px-3 py-3 sm:gap-4 sm:px-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">＋</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold text-[var(--al-text)]">{t('addFund')}</span>
                  <span className="mt-1 block truncate text-[10px] font-semibold text-[var(--al-muted)]">{paymentLabel} · {new Date(item.created_at).toLocaleString()}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block whitespace-nowrap text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">{'+$' + Number(item.amount).toFixed(2)} <span className="text-[9px] font-bold text-[var(--al-muted)]">USDT</span></span>
                  {Number(item.bdt_amount) > 0 && <span className="mt-0.5 block text-[10px] font-semibold text-[var(--al-muted)]">{'৳' + Number(item.bdt_amount).toFixed(2)} BDT</span>}
                </span>
                <RequestStatus status={item.status} t={t} />
              </div>
              <div className="ml-12 grid min-w-0 gap-x-4 gap-y-1 border-t border-[var(--al-border)] px-3 py-2 text-[10px] sm:grid-cols-2 sm:px-4">
                <div className="min-w-0"><span className="font-bold text-[var(--al-muted)]">{t('trxId')}: </span><span className="break-all font-mono text-[var(--al-text)]">{item.tx_hash}</span></div>
                {(item.sender_phone || item.sender_address) && <div className="min-w-0"><span className="font-bold text-[var(--al-muted)]">{t('senderDetails')}: </span><span className="break-all font-mono text-[var(--al-text)]">{item.sender_phone || item.sender_address}</span></div>}
              </div>
            </article>
          );
        })}</div>}
      </section>
      <WalletActivity refreshKey={refreshKey} />
    </div>
  );
}

function RequestStatus({ status, t }: { status: string; t: (key: string) => string }) {
  const style = status === 'verified' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
  return <span className={'rounded-full px-2.5 py-1 text-[10px] font-extrabold ' + style}>{t(status === 'verified' ? 'verified' : status === 'rejected' ? 'rejected' : 'pending')}</span>;
}
