'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { ADMIN_WALLET } from '@/lib/constants';
import { DEFAULT_PAYMENT_CONFIG, loadPaymentConfig, type PaymentConfig, type PaymentMethod } from '@/lib/payments';

export default function AddFund() {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [sender, setSender] = useState('');
  const [txHash, setTxHash] = useState('');
  const [msg, setMsg] = useState('');
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('usdt_bep20');
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const { t } = useLang();

  async function load() {
    try {
      const supabase = createClient();
      const [{ data }, config] = await Promise.all([
        supabase.from('add_fund_requests').select('*').order('created_at', { ascending: false }),
        loadPaymentConfig(supabase)
      ]);
      setList(data || []);
      setPaymentConfig(config);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function send(e: any) {
    e.preventDefault();
    setMsg('');
    if (!txHash.trim()) { setMsg('❌ ' + t('trxId')); return; }
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setMsg('❌ Please log in first.'); return; }
      if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
        setMsg('❌ ' + t('amount'));
        return;
      }

      if (paymentMethod === 'usdt_bep20') {
        const { error } = await supabase.from('add_fund_requests').insert({
          user: user.id,
          amount: Number(amount),
          sender_address: sender,
          tx_hash: txHash,
          payment_method: 'usdt_bep20'
        });
        if (error) { setMsg('❌ ' + error.message); return; }
      } else {
        if (!sender.trim()) { setMsg('❌ ' + t('senderPhone')); return; }
        const { error } = await supabase.rpc('create_mobile_add_fund_request', {
          p_amount: Number(amount),
          p_payment_method: paymentMethod,
          p_sender_phone: sender.trim(),
          p_tx_hash: txHash.trim()
        });
        if (error) { setMsg('❌ ' + error.message); return; }
      }
      setMsg('✅ ' + t('requestSubmitted'));
      setOpen(false); setAmount(''); setSender(''); setTxHash(''); setPaymentMethod('usdt_bep20');
      load();
    } catch (e: any) { setMsg('❌ ' + (e?.message || 'Error')); }
  }

  if (loading) return <SkeletonPage />;
  const badge: any = { pending: '⏳ ' + t('pending'), verified: '✅ Verified', rejected: '❌ ' + t('rejected') };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">➕ {t('addFund')}</h1>
        <button onClick={() => setOpen(true)} className="rounded-lg bg-gradient-to-r from-cyan-600 to-teal-500 px-4 py-2 font-semibold text-white shadow">+ {t('addFund')}</button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={send} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-2xl dark:bg-gray-900">
            <h2 className="text-lg font-bold">💰 {t('addFund')}</h2>
            <label className="block space-y-1 text-sm font-medium">
              <span>{t('paymentMethod')}</span>
              <select value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value as PaymentMethod); setSender(''); }}
                className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700">
                <option value="usdt_bep20">{t('usdtBep20')}</option>
                {paymentConfig.bkashEnabled && paymentConfig.bkashNumber && <option value="bkash">{t('bkash')}</option>}
                {paymentConfig.nagadEnabled && paymentConfig.nagadNumber && <option value="nagad">{t('nagad')}</option>}
              </select>
            </label>
            {paymentMethod === 'usdt_bep20' ? (
              <div className="rounded-lg bg-gray-100 p-3 dark:bg-gray-800">
                <p className="text-xs text-gray-500">{t('walletNote')}</p>
                <p className="break-all font-mono text-sm font-bold">{ADMIN_WALLET}</p>
              </div>
            ) : (
              <div className="rounded-lg bg-gray-100 p-3 text-sm dark:bg-gray-800">
                <p className="text-xs text-gray-500">{t('sendToAdminNumber')}</p>
                <p className="font-mono text-base font-bold">{paymentMethod === 'bkash' ? paymentConfig.bkashNumber : paymentConfig.nagadNumber}</p>
                <p className="mt-2 text-gray-600 dark:text-gray-300">{t('bdtEquivalent')}: <b>৳{(Math.max(0, Number(amount) || 0) * paymentConfig.usdtBdtRate).toFixed(2)}</b></p>
                <p className="text-xs text-gray-500">1 USDT = ৳{paymentConfig.usdtBdtRate.toFixed(2)}</p>
              </div>
            )}
            <input required type="number" min="0.01" step="0.01" placeholder={t('amount')} value={amount} onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
            <input required={paymentMethod !== 'usdt_bep20'} placeholder={paymentMethod === 'usdt_bep20' ? t('senderAddress') : t('senderPhone')} value={sender} onChange={(e) => setSender(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-gray-700" />
            <input required placeholder={t('trxId')} value={txHash} onChange={(e) => setTxHash(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-gray-700" />
            {msg && <p className="text-sm font-semibold">{msg}</p>}
            <button className="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-teal-500 py-2.5 font-bold text-white">{t('sendRequest')}</button>
          </form>
        </div>
      )}

      <h2 className="font-bold">{t('history')}</h2>
      {list.map((f) => (
        <div key={f.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-2">
            <b>{f.amount} USDT</b>
            <span className="rounded-full bg-gray-100 px-3 py-0.5 font-semibold dark:bg-gray-800">{badge[f.status]}</span>
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{f.payment_method === 'bkash' ? t('bkash') : f.payment_method === 'nagad' ? t('nagad') : t('usdtBep20')}</span>
            {Number(f.bdt_amount) > 0 && <span className="text-xs text-gray-500">৳{Number(f.bdt_amount).toFixed(2)}</span>}
            {f.sender_phone && <span className="font-mono text-xs text-gray-500">{f.sender_phone}</span>}
            <span className="break-all font-mono text-xs text-gray-500">{f.tx_hash}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
