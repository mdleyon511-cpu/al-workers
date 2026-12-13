'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { notifyBalanceChanged } from '@/lib/profile';

export default function ProofReview({ subs, onChanged }: { subs: any[]; onChanged: () => void }) {
  const [zoom, setZoom] = useState('');
  const [busyId, setBusyId] = useState('');
  const { t } = useLang();

  async function approve(id: string) {
    setBusyId(id);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('approve_submission', { p_submission: id });
      if (error) { alert('❌ ' + error.message); return; }
      notifyBalanceChanged();
      onChanged();
    } finally { setBusyId(''); }
  }

  async function reject(id: string) {
    const reason = prompt(t('rejectReason') + ' (optional):') || '';
    setBusyId(id);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('reject_submission', { p_submission: id, p_reason: reason });
      if (error) { alert('❌ ' + error.message); return; }
      onChanged();
    } finally { setBusyId(''); }
  }

  async function report(sub: any) {
    const reason = prompt('Why are you reporting this worker?');
    if (!reason) return;
    const supabase = createClient();
    const { error } = await supabase.rpc('report_user', { p_reported: sub.worker, p_task: sub.task_id, p_reason: reason });
    if (error) return alert(error.message);
    alert('Report submitted. Admin will review it.');
  }

  const badge: any = { on_review: '⏳ ' + t('onReview'), approved: '✅ ' + t('approved'), rejected: '❌ ' + t('rejected') };

  function ProofImage({ url }: { url: string }) {
    const [failed, setFailed] = useState(false);
    if (!url) return null;
    if (failed) return (
      <a href={url} target="_blank" className="break-all text-sm text-blue-600 dark:text-blue-400">{url}</a>
    );
    return (
      <img src={url} alt="proof" onClick={() => setZoom(url)}
        className="h-24 w-24 cursor-zoom-in rounded-lg border border-gray-200 object-cover shadow-sm transition hover:scale-105 dark:border-gray-700"
        onError={() => setFailed(true)} />
    );
  }

  return (
    <div className="space-y-3">
      {subs.length === 0 && <p className="text-gray-500">{t('noSubmissions')}</p>}
      {subs.map((s) => (
        <div key={s.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold">{s.tasks?.title}</h3>
            <span className="text-sm text-gray-500">👤 @{s.profiles?.username || 'worker'}</span>
            <span className="text-sm text-gray-500">💰 {s.tasks?.price} USDT</span>
            <span className="ml-auto rounded-full bg-gray-100 px-3 py-0.5 text-sm font-semibold dark:bg-gray-800">{badge[s.status] || s.status}</span>
          </div>
          <div className="mt-3 space-y-2">
            {s.screenshot_url && (
              <div>
                <p className="text-xs font-semibold text-gray-500">📸 {t('screenshotProof')}</p>
                <ProofImage url={s.screenshot_url} />
              </div>
            )}
            {s.text_proof && (
              <div>
                <p className="text-xs font-semibold text-gray-500">📝 {t('text')}:</p>
                <p className="rounded-lg bg-gray-50 p-2 text-sm dark:bg-gray-800">{s.text_proof}</p>
              </div>
            )}
            {s.status === 'rejected' && s.reject_reason && <p className="text-sm text-red-600">{t('rejectReason')}: {s.reject_reason}</p>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {s.status === 'on_review' && (
              <>
                <button disabled={busyId === s.id} onClick={() => approve(s.id)}
                  className="rounded-lg bg-gradient-to-r from-emerald-600 to-green-500 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">✅ {t('approve')}</button>
                <button disabled={busyId === s.id} onClick={() => reject(s.id)}
                  className="rounded-lg bg-red-600 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">❌ {t('reject')}</button>
              </>
            )}
            {s.status === 'rejected' && (
              <button onClick={() => report(s)}
                className="rounded-lg border border-orange-500 px-4 py-1.5 text-sm font-semibold text-orange-600">🚩 {t('report')}</button>
            )}
          </div>
        </div>
      ))}
      {zoom && (
        <div onClick={() => setZoom('')} className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-black/80 p-4">
          <img src={zoom} alt="proof enlarged" className="max-h-full max-w-full rounded-xl" />
        </div>
      )}
    </div>
  );
}
