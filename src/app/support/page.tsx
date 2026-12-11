'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function Support() {
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [msg, setMsg] = useState('');
  const [tickets, setTickets] = useState<any[]>([]);
  const [replies, setReplies] = useState<any[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  async function load() {
    const supabase = createClient();
    const { data } = await supabase.from('support_tickets').select('*').order('created_at', { ascending: false });
    setTickets(data || []);
    const { data: r } = await supabase.from('support_replies').select('*').order('created_at');
    setReplies(r || []);
  }

  useEffect(() => { load(); }, []);

  async function create(e: any) {
    e.preventDefault();
    setMsg('');
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setMsg('❌ টিকেট তৈরি করতে লগইন করুন।');
      return;
    }
    const code = 'al' + Math.floor(10000 + Math.random() * 89999);
    const { error } = await supabase.from('support_tickets').insert({
      ticket_code: code, user: user.id, subject, details
    });
    if (error) { setMsg('❌ ' + error.message); return; }
    setMsg('✅ টিকেট তৈরি হয়েছে! টিকেট ID: ' + code);
    setSubject(''); setDetails('');
    load();
  }

  async function replyTo(ticketId: string) {
    if (!reply) return;
    const supabase = createClient();
    await supabase.from('support_replies').insert({ ticket_id: ticketId, message: reply, from_admin: false });
    setReply('');
    load();
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">🎫 Support Ticket</h1>
      <form onSubmit={create} className="space-y-3 rounded-xl border border-gray-200 p-5 dark:border-gray-800">
        <input required placeholder="Subject (সমস্যার বিষয়)" value={subject} onChange={(e) => setSubject(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <textarea required placeholder="Details (বিস্তারিত লিখুন)" value={details} onChange={(e) => setDetails(e.target.value)} rows={4}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        {msg && <p className="text-sm font-semibold">{msg}</p>}
        <button className="w-full rounded-lg bg-blue-600 py-2.5 font-bold text-white">Ticket Create করো</button>
      </form>

      <h2 className="font-bold">আমার টিকেটগুলো</h2>
      {tickets.map((t) => (
        <div key={t.id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-gray-100 px-2 py-0.5 font-mono text-xs font-bold dark:bg-gray-800">{t.ticket_code}</span>
            <h3 className="font-bold">{t.subject}</h3>
            <span className={'ml-auto text-sm font-semibold ' + (t.status === 'answered' ? 'text-green-600' : 'text-gray-500')}>
              {t.status === 'answered' ? '✅ Answered' : '⏳ Open'}
            </span>
            <button onClick={() => setOpen(open === t.id ? null : t.id)} className="rounded-lg border border-gray-300 px-3 py-1 text-sm dark:border-gray-700">
              {open === t.id ? 'বন্ধ' : 'খোলো'}
            </button>
          </div>
          {open === t.id && (
            <div className="mt-3 space-y-2 border-t border-gray-200 pt-3 text-sm dark:border-gray-800">
              <p>{t.details}</p>
              {replies.filter((r) => r.ticket_id === t.id).map((r) => (
                <div key={r.id} className={'rounded-lg p-2 ' + (r.from_admin ? 'bg-blue-50 dark:bg-blue-950' : 'bg-gray-100 dark:bg-gray-800')}>
                  <b>{r.from_admin ? '👑 অ্যাডমিন' : 'আপনি'}:</b> {r.message}
                </div>
              ))}
              <div className="flex gap-2">
                <input placeholder="উত্তর লিখুন..." value={reply} onChange={(e) => setReply(e.target.value)}
                  className="flex-1 rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
                <button onClick={() => replyTo(t.id)} className="rounded-lg bg-blue-600 px-4 text-white">পাঠাও</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
