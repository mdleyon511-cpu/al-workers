'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { MIN_WITHDRAW } from '@/lib/constants';
import { ensureProfile, notifyBalanceChanged } from '@/lib/profile';
import { DEFAULT_PAYMENT_CONFIG, loadPaymentConfig, type PaymentConfig, type PaymentMethod } from '@/lib/payments';

export default function Withdraw() {
  const [amount, setAmount] = useState('');
  const [address, setAddress] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('usdt_bep20');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const { t } = useLang();

  async function load() {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const p = await ensureProfile(supabase, user);
      if (p) setBalance(Number(p.balance));
      const [{ data: w }, config] = await Promise.all([
        supabase.from('withdrawals').select('*').order('created_at', { ascending: false }),
        loadPaymentConfig(supabase)
      ]);
      setList(w || []);
      setPaymentConfig(config);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function request(e: any) {
    e.preventDefault();
    setMsg('');
    if (Number(amount) < MIN_WITHDRAW) { setMsg('❌ ' + t('minWithdraw')); return; }
    setBusy(true);
    try {
      const supabase = createClient();
      if (!Number.isFinite(Number(amount)) || Number(amount) < MIN_WITHDRAW) {
        setMsg('❌ ' + MIN_WITHDRAW + ' USDT');
        return;
      }
      if (paymentMethod === 'usdt_bep20') {
        if (!address.trim()) { setMsg('❌ ' + t('address')); return; }
        const { error } = await supabase.rpc('request_withdrawal', {
          p_amount: Number(amount),
          p_address: address.trim()
        });
        if (error) { setMsg('❌ ' + error.message); return; }
      } else {
        if (!receiverPhone.trim()) { setMsg('❌ ' + t('receiverPhone')); return; }
        const { error } = await supabase.rpc('request_mobile_withdrawal', {
          p_amount: Number(amount),
          p_payment_method: paymentMethod,
          p_receiver_phone: receiverPhone.trim()
        });
        if (error) { setMsg('❌ ' + error.message); return; }
      }
      notifyBalanceChanged();
      setMsg('✅ ' + t('requestSubmitted'));
      setAmount(''); setAddress(''); setReceiverPhone(''); setPaymentMethod('usdt_bep20');
      load();
    } catch (e: any) { setMsg('❌ ' + (e?.message || 'Error')); }
    finally { setBusy(false); }
  }

  if (loading) return <SkeletonPage />;
  const badge: any = { pending: '⏳ ' + t('pending'), complete: '✅ ' + t('complete'), rejected: '❌ ' + t('rejected') };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">💸 {t('withdraw')}</h1>
      <div className="rounded-xl bg-blue-50 p-4 text-sm dark:bg-blue-950">
        {t('balance')}: <b>{balance.toFixed(2)} USDT</b> — {t('minWithdraw')}
      </div>
      <form onSubmit={request} className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <label className="block space-y-1 text-sm font-medium">
          <span>{t('paymentMethod')}</span>
          <select value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value as PaymentMethod); setAddress(''); setReceiverPhone(''); }}
            className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700">
            <option value="usdt_bep20">{t('usdtBep20')}</option>
            {paymentConfig.bkashEnabled && paymentConfig.bkashNumber && <option value="bkash">{t('bkash')}</option>}
            {paymentConfig.nagadEnabled && paymentConfig.nagadNumber && <option value="nagad">{t('nagad')}</option>}
          </select>
        </label>
        <input required type="number" min={MIN_WITHDRAW} step="0.01" placeholder={t('amount')} value={amount} onChange={(e) => setAmount(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        {paymentMethod === 'usdt_bep20' ? (
          <input required placeholder={t('address')} value={address} onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-gray-700" />
        ) : (
          <>
            <div className="rounded-lg bg-gray-100 p-3 text-sm dark:bg-gray-800">
              <p>{t('bdtEquivalent')}: <b>৳{(Math.max(0, Number(amount) || 0) * paymentConfig.usdtBdtRate).toFixed(2)}</b></p>
              <p className="text-xs text-gray-500">1 USDT = ৳{paymentConfig.usdtBdtRate.toFixed(2)}</p>
            </div>
            <input required placeholder={t('receiverPhone')} value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-gray-700" />
          </>
        )}
        {msg && <p className="text-sm font-semibold">{msg}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-gradient-to-r from-emerald-600 to-green-500 py-2.5 font-bold text-white disabled:opacity-50">
          {t('sendRequest')}
        </button>
      </form>

      <h2 className="font-bold">{t('history')}</h2>
      {list.map((w) => (
        <div key={w.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-2">
            <b>{w.amount} USDT</b>
            <span className="rounded-full bg-gray-100 px-3 py-0.5 font-semibold dark:bg-gray-800">{badge[w.status]}</span>
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{w.payment_method === 'bkash' ? t('bkash') : w.payment_method === 'nagad' ? t('nagad') : t('usdtBep20')}</span>
            {Number(w.bdt_amount) > 0 && <span className="text-xs text-gray-500">৳{Number(w.bdt_amount).toFixed(2)}</span>}
            <span className="break-all font-mono text-xs text-gray-500">{w.receiver_phone || w.address}</span>
          </div>
          {w.status === 'rejected' && w.reason && <p className="mt-1 text-red-600">{t('rejectReason')}: {w.reason}</p>}
        </div>
      ))}
    </div>
  );
}
