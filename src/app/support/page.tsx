'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';

export default function Support() {
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [msg, setMsg] = useState('');
  const [tickets, setTickets] = useState<any[]>([]);
  const [replies, setReplies] = useState<any[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(true);
  const { t } = useLang();

  async function load() {
    try {
      const supabase = createClient();
      const [{ data: tk }, { data: r }] = await Promise.all([
        supabase.from('support_tickets').select('*').order('created_at', { ascending: false }),
        supabase.from('support_replies').select('*').order('created_at')
      ]);
      setTickets(tk || []);
      setReplies(r || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function create(e: any) {
    e.preventDefault();
    setMsg('');
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const code = 'al' + Math.floor(10000 + Math.random() * 89999);
      const { error } = await supabase.from('support_tickets').insert({ ticket_code: code, user: user!.id, subject, details });
      if (error) { setMsg('❌ ' + error.message); return; }
      setMsg('✅ Ticket created! Ticket ID: ' + code);
      setSubject(''); setDetails('');
      load();
    } catch (e: any) { setMsg('❌ ' + (e?.message || 'Error')); }
  }

  async function replyTo(ticketId: string) {
    if (!reply) return;
    const supabase = createClient();
    await supabase.from('support_replies').insert({ ticket_id: ticketId, message: reply, from_admin: false });
    setReply('');
    load();
  }

  if (loading) return <SkeletonPage />;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">🎫 {t('support')}</h1>
      <form onSubmit={create} className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <input required placeholder={t('subject')} value={subject} onChange={(e) => setSubject(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <textarea required placeholder={t('detailsLabel')} value={details} onChange={(e) => setDetails(e.target.value)} rows={4}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        {msg && <p className="text-sm font-semibold">{msg}</p>}
        <button className="w-full rounded-lg bg-gradient-to-r from-pink-600 to-rose-500 py-2.5 font-bold text-white">{t('createTicket')}</button>
      </form>

      <h2 className="font-bold">{t('history')}</h2>
      {tickets.map((tk) => (
        <div key={tk.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-gray-100 px-2 py-0.5 font-mono text-xs font-bold dark:bg-gray-800">{tk.ticket_code}</span>
            <h3 className="font-bold">{tk.subject}</h3>
            <span className={'ml-auto text-sm font-semibold ' + (tk.status === 'answered' ? 'text-green-600' : 'text-gray-500')}>
              {tk.status === 'answered' ? '✅ Answered' : '⏳ Open'}
            </span>
            <button onClick={() => setOpen(open === tk.id ? null : tk.id)} className="rounded-lg border border-gray-300 px-3 py-1 text-sm dark:border-gray-700">
              {open === tk.id ? '−' : '+'}
            </button>
          </div>
          {open === tk.id && (
            <div className="mt-3 space-y-2 border-t border-gray-200 pt-3 text-sm dark:border-gray-800">
              <p>{tk.details}</p>
              {replies.filter((r) => r.ticket_id === tk.id).map((r) => (
                <div key={r.id} className={'rounded-lg p-2 ' + (r.from_admin ? 'bg-blue-50 dark:bg-blue-950' : 'bg-gray-100 dark:bg-gray-800')}>
                  <b>{r.from_admin ? '👑 Admin' : 'You'}:</b> {r.message}
                </div>
              ))}
              <div className="flex gap-2">
                <input placeholder={t('reply') + '...'} value={reply} onChange={(e) => setReply(e.target.value)}
                  className="flex-1 rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
                <button onClick={() => replyTo(tk.id)} className="rounded-lg bg-blue-600 px-4 text-white">{t('send')}</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
