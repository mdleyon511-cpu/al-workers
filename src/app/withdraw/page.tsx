'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { MIN_WITHDRAW } from '@/lib/constants';
import { ensureProfile, notifyBalanceChanged } from '@/lib/profile';
import { DEFAULT_PAYMENT_CONFIG, loadPaymentConfig, type PaymentConfig, type PaymentMethod } from '@/lib/payments';
import WalletActivity from '@/components/WalletActivity';

type Filter = 'all' | 'pending' | 'complete' | 'rejected';

export default function Withdraw() {
  const [amount, setAmount] = useState('');
  const [address, setAddress] = useState('');
  const [savedAddress, setSavedAddress] = useState('');
  const [addressMode, setAddressMode] = useState<'saved' | 'another'>('another');
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requests, setRequests] = useState<any[]>([]);
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState<PaymentMethod>('usdt_bep20');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [config, setConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const [filter, setFilter] = useState<Filter>('all');
  const [refreshKey, setRefreshKey] = useState(0);
  const requestKeyRef = useRef<{ signature: string; key: string } | null>(null);
  const { t } = useLang();
  const tRef = useRef(t);
  tRef.current = t;

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) {
        setRequests([]); setBalance(0); setSavedAddress(''); setAddressMode('another');
        return;
      }
      const [profile, history, paymentConfig, savedWallet] = await Promise.all([
        ensureProfile(supabase, user),
        supabase.from('withdrawals').select('*').eq('user', user.id).order('created_at', { ascending: false }).limit(50),
        loadPaymentConfig(supabase),
        supabase.from('saved_withdrawal_wallets').select('wallet_address').eq('user_id', user.id).maybeSingle()
      ]);
      if (!profile) throw new Error(tRef.current('profileLoadError'));
      if (history.error) throw history.error;
      if (savedWallet.error) throw savedWallet.error;
      const defaultAddress = String(savedWallet.data?.wallet_address || '');
      setBalance(Number(profile.balance || 0));
      setRequests(history.data || []);
      setConfig(paymentConfig);
      setSavedAddress(defaultAddress);
      setAddressMode(defaultAddress ? 'saved' : 'another');
    } catch (error: any) {
      console.error('[withdraw] load failed:', error);
      setSuccess(false);
      setMessage(error?.message || tRef.current('walletLoadError'));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const loadTask = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(loadTask);
  }, [load]);

  const visibleRequests = useMemo(() => requests.filter((item) => filter === 'all' || item.status === filter), [requests, filter]);
  const estimatedBdt = Math.max(0, Number(amount) || 0) * config.usdtBdtRate;
  const destinationAddress = method === 'usdt_bep20'
    ? (addressMode === 'saved' && savedAddress ? savedAddress : address.trim())
    : '';
  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: t('allRequests') }, { value: 'pending', label: t('pending') },
    { value: 'complete', label: t('complete') }, { value: 'rejected', label: t('rejected') }
  ];

  async function saveDefaultAddress() {
    const candidate = address.trim();
    setMessage('');
    if (!isBep20Address(candidate)) { setSuccess(false); setMessage(t('invalidBep20Address')); return; }
    if (savedAddress && savedAddress.toLowerCase() !== candidate.toLowerCase() && !window.confirm(t('confirmReplaceSavedAddress'))) return;
    setWalletBusy(true);
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error(t('loginRequiredToSubmit'));
      const { error } = await supabase.from('saved_withdrawal_wallets').upsert(
        { user_id: user.id, wallet_address: candidate }, { onConflict: 'user_id' }
      );
      if (error) throw error;
      setSavedAddress(candidate);
      setAddress(candidate);
      setAddressMode('saved');
      setSaveAsDefault(false);
      setSuccess(true);
      setMessage(savedAddress ? t('savedAddressUpdated') : t('savedAddressSaved'));
    } catch (error: any) {
      console.error('[withdraw] save default wallet failed:', error);
      setSuccess(false); setMessage(error?.message || t('walletSaveError'));
    } finally { setWalletBusy(false); }
  }

  async function deleteSavedAddress() {
    if (!savedAddress || !window.confirm(t('confirmDeleteSavedAddress'))) return;
    setWalletBusy(true); setMessage('');
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error(t('loginRequiredToSubmit'));
      const { error } = await supabase.from('saved_withdrawal_wallets').delete().eq('user_id', user.id);
      if (error) throw error;
      setSavedAddress(''); setAddress(''); setAddressMode('another'); setSaveAsDefault(false);
      setSuccess(true); setMessage(t('savedAddressDeleted'));
    } catch (error: any) {
      console.error('[withdraw] delete saved wallet failed:', error);
      setSuccess(false); setMessage(error?.message || t('walletDeleteError'));
    } finally { setWalletBusy(false); }
  }

  async function copySavedAddress() {
    try {
      await navigator.clipboard.writeText(savedAddress);
      setSuccess(true); setMessage(t('addressCopied'));
    } catch {
      setSuccess(false); setMessage(t('addressCopyError'));
    }
  }

  async function pasteWalletAddress() {
    setMessage('');
    try {
      if (!navigator.clipboard?.readText) throw new Error('Clipboard API unavailable');
      const clipboardText = (await navigator.clipboard.readText()).trim();
      if (!clipboardText) {
        setSuccess(false);
        setMessage(t('clipboardEmpty'));
        return;
      }

      setAddress(clipboardText);
      setAddressMode('another');
      setSaveAsDefault(false);
      if (!isBep20Address(clipboardText)) {
        setSuccess(false);
        setMessage(t('invalidBep20Address'));
        return;
      }

      setSuccess(true);
      setMessage(t('addressPasted'));
    } catch (error) {
      console.error('[withdraw] paste wallet address failed:', error);
      setSuccess(false);
      setMessage(t('addressPasteError'));
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    const value = Number(amount);
    if (!Number.isFinite(value) || value < MIN_WITHDRAW) {
      setSuccess(false); setMessage(t('minWithdraw')); return;
    }
    if (value > balance) { setSuccess(false); setMessage(t('insufficientBalance')); return; }
    if (method === 'usdt_bep20' && !isBep20Address(destinationAddress)) { setSuccess(false); setMessage(t('invalidBep20Address')); return; }
    if (method === 'usdt_bep20' && !window.confirm(t('confirmNetworkBeforeWithdraw'))) return;
    const shouldSaveDefault = method === 'usdt_bep20' && addressMode === 'another' && saveAsDefault;
    if (shouldSaveDefault && savedAddress && savedAddress.toLowerCase() !== destinationAddress.toLowerCase() && !window.confirm(t('confirmReplaceSavedAddress'))) return;
    if (method !== 'usdt_bep20' && !receiverPhone.trim()) { setSuccess(false); setMessage(t('receiverPhone')); return; }

    setBusy(true);
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error(t('loginRequiredToSubmit'));
      const requestSignature = JSON.stringify({ userId: user.id, amount: value, paymentMethod: method, address: destinationAddress, receiverPhone: receiverPhone.trim() });
      const idempotencyKey = requestKeyRef.current?.signature === requestSignature ? requestKeyRef.current.key : crypto.randomUUID();
      requestKeyRef.current = { signature: requestSignature, key: idempotencyKey };
      if (method === 'usdt_bep20') {
        // Submit the withdrawal first. A failed/declined request must never
        // silently replace the worker's saved default destination.
        const { error } = await supabase.rpc('request_withdrawal', {
          p_amount: value,
          p_address: destinationAddress,
          p_idempotency_key: idempotencyKey
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc('request_mobile_withdrawal', {
          p_amount: value, p_payment_method: method, p_receiver_phone: receiverPhone.trim(), p_idempotency_key: idempotencyKey
        });
        if (error) throw error;
      }

      requestKeyRef.current = null;

      let defaultSaveFailed = false;
      if (shouldSaveDefault) {
        const { error: saveError } = await supabase.from('saved_withdrawal_wallets').upsert(
          { user_id: user.id, wallet_address: destinationAddress },
          { onConflict: 'user_id' }
        );
        if (saveError) {
          console.error('[withdraw] request succeeded but default wallet save failed:', saveError);
          defaultSaveFailed = true;
        } else {
          setSavedAddress(destinationAddress);
          setAddressMode('saved');
          setSaveAsDefault(false);
        }
      }

      notifyBalanceChanged();
      setSuccess(true);
      setMessage(defaultSaveFailed
        ? t('requestSubmitted') + ' ' + t('walletSaveError')
        : t('requestSubmitted'));
      setAmount(''); setAddress(''); setReceiverPhone(''); setMethod('usdt_bep20'); setFilter('all');
      setRefreshKey((key) => key + 1);
      await load(false);
    } catch (error: any) {
      console.error('[withdraw] submit failed:', error);
      setSuccess(false); setMessage(error?.message || t('requestFailed'));
    } finally { setBusy(false); }
  }

  if (loading) return <SkeletonPage />;

  return (
    <div className="al-enter space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="al-page-eyebrow">{t('walletCenter')}</p><h1 className="al-page-title mt-1">{t('withdraw')}</h1><p className="al-page-description max-w-2xl">{t('withdrawIntro')}</p></div>
        <Link href="/add-fund" className="al-control al-control-primary min-h-10 rounded-xl px-4 text-xs">{t('goToAddFund')} →</Link>
      </section>

      <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#123d70] via-emerald-700 to-teal-600 p-5 text-white shadow-lg sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div><p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-100/80">{t('availableWalletBalance')}</p><p className="al-wallet-balance-value mt-2 text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">{'$' + balance.toFixed(2)} <span className="text-base text-emerald-100">USDT</span></p><p className="mt-2 text-xs text-emerald-100/80">{t('withdrawMinimumNote')} {'$' + MIN_WITHDRAW.toFixed(2)} USDT</p></div>
          <div className="rounded-xl border border-white/20 bg-white/10 px-4 py-3"><p className="text-[9px] font-bold uppercase tracking-wider text-emerald-100/80">{t('minimumWithdraw')}</p><p className="mt-1 text-lg font-extrabold">{'$' + MIN_WITHDRAW.toFixed(2)} USDT</p></div>
        </div>
      </section>

      {message && <div role="status" className={'rounded-xl border p-3 text-sm font-semibold ' + (success ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200')}>{message}</div>}

      <section className="grid items-start gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <form onSubmit={submit} className="al-card space-y-5 p-4 sm:p-6">
          <div><p className="al-page-eyebrow">{t('withdrawalDetails')}</p><h2 className="mt-1 text-lg font-extrabold">{t('createWithdrawRequest')}</h2><p className="mt-1 text-xs text-[var(--al-muted)]">{t('withdrawRequestDescription')}</p></div>
          <label className="block space-y-1.5 text-xs font-bold"><span>{t('paymentMethod')}</span>
            <select value={method} onChange={(event) => { setMethod(event.target.value as PaymentMethod); setAddress(''); setReceiverPhone(''); setSaveAsDefault(false); setAddressMode(savedAddress ? 'saved' : 'another'); setMessage(''); }} className="al-field min-h-11 text-sm">
              <option value="usdt_bep20">{t('usdtBep20')}</option>
              {config.bkashEnabled && config.bkashNumber && <option value="bkash">{t('bkash')}</option>}
              {config.nagadEnabled && config.nagadNumber && <option value="nagad">{t('nagad')}</option>}
            </select>
          </label>
          {method === 'usdt_bep20' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900 dark:bg-blue-950/30">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-blue-800 dark:text-blue-300">{t('walletNetworkTitle')}</p>
                <p className="mt-1 text-sm font-extrabold text-blue-950 dark:text-blue-100">{t('walletNetworkName')}</p>
                <p className="mt-2 text-[10px] leading-5 text-blue-800 dark:text-blue-300">{t('confirmNetworkBeforeWithdraw')}</p>
                <p className="mt-1 text-[10px] leading-5 text-blue-800 dark:text-blue-300">{t('walletAddressHelp')}</p>
              </div>

              {savedAddress ? (
                <div className="rounded-2xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold">{t('savedWalletAddress')}</p>
                    <span className="rounded-full bg-emerald-100 px-2 py-1 text-[9px] font-extrabold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">{t('defaultAddress')}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <code className="min-w-0 break-all text-xs font-semibold">{maskWalletAddress(savedAddress)}</code>
                    <button type="button" onClick={copySavedAddress} className="al-control min-h-9 rounded-lg px-3 text-[10px]">{t('copyAddress')}</button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={walletBusy || busy} onClick={() => { setAddressMode('another'); setAddress(savedAddress); setSaveAsDefault(true); }} className="al-control min-h-9 rounded-lg px-3 text-[10px] disabled:opacity-50">{t('editSavedAddress')}</button>
                    <button type="button" disabled={walletBusy || busy} onClick={deleteSavedAddress} className="al-control min-h-9 rounded-lg px-3 text-[10px] text-rose-600 disabled:opacity-50 dark:text-rose-300">{t('deleteSavedAddress')}</button>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-[var(--al-border)] p-3 text-xs leading-5 text-[var(--al-muted)]">{t('noSavedWalletAddress')}</p>
              )}

              {savedAddress && (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => { setAddressMode('saved'); setAddress(savedAddress); setSaveAsDefault(false); }} aria-pressed={addressMode === 'saved'} className={'min-h-10 rounded-xl border px-3 text-xs font-bold ' + (addressMode === 'saved' ? 'border-blue-500 bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200' : 'border-[var(--al-border)] bg-[var(--al-surface)] text-[var(--al-muted)]')}>{t('useSavedAddress')}</button>
                  <button type="button" onClick={() => { setAddressMode('another'); setAddress(''); setSaveAsDefault(false); }} aria-pressed={addressMode === 'another'} className={'min-h-10 rounded-xl border px-3 text-xs font-bold ' + (addressMode === 'another' ? 'border-blue-500 bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200' : 'border-[var(--al-border)] bg-[var(--al-surface)] text-[var(--al-muted)]')}>{t('useAnotherAddress')}</button>
                </div>
              )}

              {(!savedAddress || addressMode === 'another') && (
                <div className="space-y-2">
                  <label className="block space-y-1.5 text-xs font-bold">
                    <span>{t('withdrawalWalletAddress')}</span>
                    <div className="relative">
                      <input required value={address} onChange={(event) => setAddress(event.target.value)} autoComplete="off" spellCheck={false} placeholder={t('address')} className="al-field min-h-12 pr-28 font-mono text-xs" />
                      <button
                        type="button"
                        onClick={pasteWalletAddress}
                        disabled={walletBusy || busy}
                        aria-label={t('pasteAddress')}
                        title={t('pasteAddress')}
                        className="al-paste-button absolute right-2 inset-y-0 my-auto disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {t('pasteAddress')}
                      </button>
                    </div>
                  </label>
                  <p className="text-[10px] leading-5 text-[var(--al-muted)]">{t('walletAddressHelp')}</p>
                  <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold">
                    <input type="checkbox" checked={saveAsDefault} disabled={walletBusy || busy} onChange={(event) => setSaveAsDefault(event.target.checked)} className="mt-0.5 h-4 w-4 accent-blue-600" />
                    <span>{t(savedAddress ? 'saveAsNewDefaultAddress' : 'saveAsDefaultAddress')}</span>
                  </label>
                  <button type="button" onClick={saveDefaultAddress} disabled={walletBusy || busy || !isBep20Address(address)} className="al-save-default-button disabled:cursor-not-allowed">{walletBusy ? t('savingDefaultAddress') : t('saveDefaultAddress')}</button>
                </div>
              )}
              {savedAddress && addressMode === 'saved' && <p className="text-[10px] leading-5 text-[var(--al-muted)]">{t('usingSavedAddress')}</p>}
            </div>
          )}

          <label className="block space-y-1.5 text-xs font-bold"><span>{t('amount')}</span><div className="relative">
            <input required type="number" inputMode="decimal" min={MIN_WITHDRAW} max={balance} step="0.01" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} className="al-field min-h-12 pr-16 text-lg font-extrabold tabular-nums" />
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-bold text-[var(--al-muted)]">USDT</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-medium text-[var(--al-muted)]"><span>{t('minimumWithdraw')}: {'$' + MIN_WITHDRAW.toFixed(2)} USDT</span><button type="button" onClick={() => setAmount(balance >= MIN_WITHDRAW ? balance.toFixed(2) : '')} disabled={balance < MIN_WITHDRAW} className="font-bold text-blue-600 hover:underline disabled:cursor-not-allowed disabled:opacity-40 dark:text-blue-400">{t('useAvailableBalance')}</button></div>
          </label>

          {method !== 'usdt_bep20' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/30"><p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">{t('estimatedPayout')}</p><p className="mt-2 text-2xl font-extrabold text-emerald-800 dark:text-emerald-200">{'৳' + estimatedBdt.toFixed(2)}</p><p className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-300">{t('exchangeRate')}: {'1 USDT = ৳' + config.usdtBdtRate.toFixed(2)}</p></div>
              <label className="block space-y-1.5 text-xs font-bold"><span>{method === 'bkash' ? t('receiverBkashNumber') : t('receiverNagadNumber')}</span><input required value={receiverPhone} onChange={(event) => setReceiverPhone(event.target.value)} placeholder={method === 'bkash' ? t('receiverBkashNumberPlaceholder') : t('receiverNagadNumberPlaceholder')} className="al-field min-h-12 font-mono text-sm" /></label>
            </div>
          )}
          <button type="submit" disabled={busy || walletBusy || !amount || Number(amount) < MIN_WITHDRAW || Number(amount) > balance || (method === 'usdt_bep20' ? !isBep20Address(destinationAddress) : !receiverPhone.trim())} className="al-control al-control-primary min-h-12 w-full rounded-xl text-sm disabled:cursor-not-allowed disabled:opacity-50">{busy ? t('submittingRequest') : t('submitWithdrawRequest')} →</button>
        </form>

        <aside className="space-y-4">
          <div className="al-card p-4 sm:p-5"><div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">↗</span><h3 className="text-sm font-extrabold">{t('howWithdrawalWorks')}</h3></div>
            <ol className="mt-4 space-y-3">{[t('withdrawStepOne'), t('withdrawStepTwo'), t('withdrawStepThree')].map((step, index) => <li key={index} className="flex gap-3 text-xs leading-5 text-[var(--al-muted)]"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--al-surface-soft)] text-[10px] font-extrabold text-[var(--al-text)]">{index + 1}</span><span className="pt-0.5">{step}</span></li>)}</ol>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900 dark:bg-amber-950/30"><p className="text-xs font-extrabold text-amber-900 dark:text-amber-200">{t('withdrawalSafetyTitle')}</p><p className="mt-2 text-xs leading-5 text-amber-800 dark:text-amber-300">{t('withdrawalSafetyDescription')}</p></div>
          <div className="al-card p-4"><p className="text-xs font-extrabold">{t('needHelpWithPayment')}</p><p className="mt-1 text-xs leading-5 text-[var(--al-muted)]">{t('paymentSupportDescription')}</p><Link href="/support" className="mt-3 inline-flex text-xs font-bold text-blue-600 hover:underline dark:text-blue-400">{t('contactSupport')} →</Link></div>
        </aside>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="al-page-eyebrow">{t('withdrawalHistoryEyebrow')}</p><h2 className="mt-1 text-lg font-extrabold">{t('withdrawalRequests')}</h2></div><span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface)] px-3 py-2 text-xs font-bold text-[var(--al-muted)]">{visibleRequests.length} {t('requests')}</span></div>
        <div className="al-card flex flex-wrap gap-2 p-3">{filters.map((option) => <button key={option.value} type="button" onClick={() => setFilter(option.value)} aria-pressed={filter === option.value} className={'rounded-full px-3 py-2 text-xs font-bold ' + (filter === option.value ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)]')}>{option.label} <span className="ml-1 opacity-70">{option.value === 'all' ? requests.length : requests.filter((item) => item.status === option.value).length}</span></button>)}</div>
        {visibleRequests.length === 0 ? <div className="al-card px-5 py-10 text-center"><h3 className="text-sm font-extrabold">{requests.length === 0 ? t('noWithdrawalRequests') : t('noRequestsForFilter')}</h3><p className="mt-1 text-xs text-[var(--al-muted)]">{t('withdrawalHistoryEmptyHelp')}</p></div>
        : <div className="space-y-2">{visibleRequests.map((item) => {
          const paymentLabel = item.payment_method === 'bkash' ? t('bkash') : item.payment_method === 'nagad' ? t('nagad') : t('usdtBep20');
          return (
            <article key={item.id} className="al-card group min-w-0 overflow-hidden transition duration-150 hover:-translate-y-px hover:border-blue-300 hover:shadow-md dark:hover:border-blue-700">
              <div className="flex min-w-0 flex-wrap items-center gap-2 px-3 py-3 sm:gap-4 sm:px-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">↗</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold text-[var(--al-text)]">{t('withdraw')}</span>
                  <span className="mt-1 block truncate text-[10px] font-semibold text-[var(--al-muted)]">{paymentLabel} · {new Date(item.created_at).toLocaleString()}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block whitespace-nowrap text-sm font-extrabold tabular-nums text-rose-600 dark:text-rose-300">{'$' + Number(item.amount).toFixed(2)} <span className="text-[9px] font-bold text-[var(--al-muted)]">USDT</span></span>
                  {Number(item.bdt_amount) > 0 && <span className="mt-0.5 block text-[10px] font-semibold text-[var(--al-muted)]">{'৳' + Number(item.bdt_amount).toFixed(2)} BDT</span>}
                </span>
                <WithdrawStatus status={item.status} t={t} />
              </div>
              <div className="ml-12 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--al-border)] px-3 py-2 text-[10px] sm:px-4">
                <span className="font-bold text-[var(--al-muted)]">{t('payoutDestination')}:</span>
                <span className="min-w-0 break-all font-mono text-[var(--al-text)]">{item.receiver_phone || item.address}</span>
                {item.status === 'rejected' && item.reason && <span className="basis-full rounded-lg bg-rose-50 px-2 py-1.5 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"><strong>{t('rejectReason')}:</strong> {item.reason}</span>}
              </div>
            </article>
          );
        })}</div>}
      </section>
      <WalletActivity refreshKey={refreshKey} />
    </div>
  );
}
function isBep20Address(value: string): boolean {
  return /^0x[0-9a-f]{40}$/i.test(value.trim());
}

function maskWalletAddress(value: string): string {
  return value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;
}

function WithdrawStatus({ status, t }: { status: string; t: (key: string) => string }) {
  const style = status === 'complete' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
  return <span className={'rounded-full px-2.5 py-1 text-[10px] font-extrabold ' + style}>{t(status === 'complete' ? 'complete' : status === 'rejected' ? 'rejected' : 'pending')}</span>;
}
