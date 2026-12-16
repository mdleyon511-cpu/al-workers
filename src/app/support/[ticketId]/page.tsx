'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { isSuperAdminEmail } from '@/lib/profile';

type Reply = {
  id: string;
  ticket_id: string;
  from_admin: boolean;
  message: string;
  created_at: string;
};

function statusClass(status: string) {
  if (status === 'answered') return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300';
  if (status === 'closed') return 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
  return 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300';
}

export default function SupportTicketDetail() {
  const params = useParams();
  const ticketId = String(params.ticketId || '');
  const [ticket, setTicket] = useState<any>(null);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reply, setReply] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { t } = useLang();

  const loadTicket = useCallback(async () => {
    if (!ticketId) return;
    const supabase = createClient();
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error(t('loginRequiredToSubmit'));
      const user = authData.user;
      const { data: supportAccess, error: permissionError } = await supabase.rpc('can', {
        p_permission: 'support'
      });
      const admin = isSuperAdminEmail(user.email) || (!permissionError && supportAccess === true);
      setIsAdmin(admin);

      const { data: ticketData, error: ticketError } = await supabase
        .from('support_tickets').select('*').eq('id', ticketId).maybeSingle();
      if (ticketError || !ticketData) throw new Error(t('supportTicketNotFound'));
      setTicket(ticketData);

      const { data: replyData, error: replyError } = await supabase
        .from('support_replies').select('*').eq('ticket_id', ticketId).order('created_at', { ascending: true });
      if (replyError) throw new Error(replyError.message);
      setReplies((replyData || []) as Reply[]);

      if (ticketData.attachment_path) {
        const { data: signed } = await supabase.storage.from('support-attachments')
          .createSignedUrl(ticketData.attachment_path, 300);
        setAttachmentUrl(signed?.signedUrl || '');
      } else {
        setAttachmentUrl('');
      }
      setError('');
    } catch (loadError: any) {
      console.error('[support-ticket] load:', loadError);
      setError(loadError?.message || t('supportTicketLoadError'));
    } finally {
      setLoading(false);
    }
  }, [ticketId, t]);

  useEffect(() => {
    const loadTask = window.setTimeout(() => { void loadTicket(); }, 0);
    return () => window.clearTimeout(loadTask);
  }, [loadTicket]);

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = reply.trim();
    if (!message || !ticket || ticket.status === 'closed') return;
    setSaving(true);
    setNotice('');
    const supabase = createClient();
    const { error: insertError } = await supabase.from('support_replies').insert({
      ticket_id: ticket.id,
      message,
      from_admin: isAdmin
    });
    if (insertError) {
      setNotice(t('supportReplyError') + ': ' + insertError.message);
      setSaving(false);
      return;
    }
    const nextStatus = isAdmin ? 'answered' : 'open';
    const { error: statusError } = await supabase.from('support_tickets')
      .update({ status: nextStatus }).eq('id', ticket.id);
    if (statusError) {
      console.error('[support-ticket] status update:', statusError.message);
      setNotice(t('supportReplySentStatusNotUpdated'));
    } else {
      setNotice(t('supportReplySent'));
    }
    setReply('');
    await loadTicket();
    setSaving(false);
  }

  async function changeStatus(nextStatus: 'open' | 'answered' | 'closed') {
    if (!isAdmin || !ticket) return;
    setStatusSaving(true);
    setNotice('');
    const supabase = createClient();
    const { error: updateError } = await supabase.from('support_tickets')
      .update({ status: nextStatus }).eq('id', ticket.id);
    if (updateError) setNotice(t('supportStatusUpdateError') + ': ' + updateError.message);
    else {
      setNotice(t('supportStatusUpdated'));
      await loadTicket();
    }
    setStatusSaving(false);
  }

  if (loading) return <SkeletonPage />;

  if (error || !ticket) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
        <p className="font-semibold">{error || t('supportTicketNotFound')}</p>
        <Link href="/support" className="mt-4 inline-flex font-semibold underline">{t('supportBackToCenter')}</Link>
      </div>
    );
  }

  const statusLabel = ticket.status === 'answered' ? t('supportStatusAnswered') : ticket.status === 'closed' ? t('supportStatusClosed') : t('supportStatusOpen');

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/support" className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">← {t('supportBackToCenter')}</Link>
        {isAdmin && <span className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-300">{t('supportAdminView')}</span>}
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold tracking-wide text-blue-700 dark:text-blue-300">{ticket.ticket_code}</p>
            <h1 className="mt-2 break-words text-2xl font-bold tracking-tight text-slate-950 dark:text-white">{ticket.subject}</h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('supportCreatedOn')} {new Date(ticket.created_at).toLocaleString()}</p>
          </div>
          <span className={'rounded-full border px-3 py-1.5 text-xs font-bold ' + statusClass(ticket.status)}>{statusLabel}</span>
        </div>
        <div className="mt-5 grid gap-3 border-t border-slate-100 pt-5 dark:border-slate-800 sm:grid-cols-2">
          <div><p className="text-xs font-medium text-slate-500">{t('supportCategoryLabel')}</p><p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">{t(ticket.category === 'payment' ? 'supportPaymentTitle' : ticket.category === 'task' ? 'supportTaskTitle' : ticket.category === 'account' ? 'supportAccountTitle' : 'supportOtherTitle')}</p></div>
          <div><p className="text-xs font-medium text-slate-500">{t('supportCurrentStatus')}</p><p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">{statusLabel}</p></div>
        </div>
        <div className="mt-5 rounded-2xl bg-slate-50 p-4 dark:bg-slate-950/70">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{t('supportOriginalMessage')}</p>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700 dark:text-slate-300">{ticket.details}</p>
          {attachmentUrl && <a href={attachmentUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300">{t('supportOpenAttachment')} ↗</a>}
        </div>
        {isAdmin && (
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" disabled={statusSaving || ticket.status === 'open'} onClick={() => changeStatus('open')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200">{t('supportReopenTicket')}</button>
            <button type="button" disabled={statusSaving || ticket.status === 'answered'} onClick={() => changeStatus('answered')} className="rounded-lg border border-emerald-300 px-3 py-2 text-xs font-semibold text-emerald-700 disabled:opacity-40 dark:border-emerald-900 dark:text-emerald-300">{t('supportMarkAnswered')}</button>
            <button type="button" disabled={statusSaving || ticket.status === 'closed'} onClick={() => changeStatus('closed')} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-40 dark:border-red-900 dark:text-red-300">{t('supportCloseTicket')}</button>
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">{t('supportConversationEyebrow')}</p>
            <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{t('supportConversation')}</h2>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{replies.length}</span>
        </div>
        {replies.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-slate-300 py-10 text-center dark:border-slate-700">
            <p className="font-semibold text-slate-800 dark:text-slate-200">{t('supportNoReplies')}</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('supportNoRepliesDescription')}</p>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {replies.map((item) => (
              <div key={item.id} className={'max-w-[92%] rounded-2xl p-4 ' + (item.from_admin
                ? 'ml-auto bg-blue-50 dark:bg-blue-950/40'
                : 'mr-auto bg-slate-100 dark:bg-slate-800')}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{item.from_admin ? t('supportAdminReply') : t('supportYou')}</span>
                  <time className="text-[11px] text-slate-500">{new Date(item.created_at).toLocaleString()}</time>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-300">{item.message}</p>
              </div>
            ))}
          </div>
        )}
        {notice && <p role="status" className="mt-4 rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">{notice}</p>}
        {ticket.status === 'closed' ? (
          <p className="mt-5 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t('supportClosedNotice')}</p>
        ) : (
          <form onSubmit={sendReply} className="mt-5 space-y-3 border-t border-slate-100 pt-5 dark:border-slate-800">
            <label htmlFor="support-reply" className="block text-sm font-semibold text-slate-800 dark:text-slate-200">{t('supportReplyLabel')}</label>
            <textarea id="support-reply" required maxLength={2000} rows={4} value={reply} onChange={(event) => setReply(event.target.value)}
              placeholder={t('supportReplyPlaceholder')} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950" />
            <div className="flex justify-end">
              <button type="submit" disabled={saving || !reply.trim()} className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">{saving ? t('submittingRequest') : t('supportSendReply')}</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
