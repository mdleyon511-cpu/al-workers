'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';

type Ticket = {
  id: string;
  ticket_code: string;
  subject: string;
  details: string;
  status: string;
  category?: string;
  created_at: string;
};

const categories = [
  { value: 'payment', title: 'supportPaymentTitle', description: 'supportPaymentDescription', icon: 'M3 7h18M5 7V5h14v2M5 7v12h14V7M8 11h8M8 15h5' },
  { value: 'task', title: 'supportTaskTitle', description: 'supportTaskDescription', icon: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01' },
  { value: 'account', title: 'supportAccountTitle', description: 'supportAccountDescription', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0' },
  { value: 'general', title: 'supportOtherTitle', description: 'supportOtherDescription', icon: 'M12 3a9 9 0 100 18 9 9 0 000-18zm0 13v.01M12 7v5' }
];

const faqs = [
  ['supportFaqOneQuestion', 'supportFaqOneAnswer'],
  ['supportFaqTwoQuestion', 'supportFaqTwoAnswer'],
  ['supportFaqThreeQuestion', 'supportFaqThreeAnswer'],
  ['supportFaqFourQuestion', 'supportFaqFourAnswer']
];

function statusLabel(status: string, t: (key: string) => string) {
  if (status === 'answered') return t('supportStatusAnswered');
  if (status === 'closed') return t('supportStatusClosed');
  return t('supportStatusOpen');
}

function statusClass(status: string) {
  if (status === 'answered') return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300';
  if (status === 'closed') return 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
  return 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300';
}

export default function Support() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [category, setCategory] = useState('general');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'error' | 'warning' } | null>(null);
  const { t } = useLang();

  async function loadTickets() {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('support_tickets')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('[support] ticket load:', error.message);
      setLoadError(t('supportLoadError'));
      setTickets([]);
    } else {
      setLoadError('');
      setTickets((data || []) as Ticket[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    const loadTask = window.setTimeout(() => { void loadTickets(); }, 0);
    return () => window.clearTimeout(loadTask);
  }, []);

  async function createTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    if (selectedFile) {
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
      if (!allowed.includes(selectedFile.type)) {
        setMessage({ text: t('supportAttachmentTypeError'), tone: 'error' });
        return;
      }
      if (selectedFile.size > 5 * 1024 * 1024) {
        setMessage({ text: t('supportAttachmentSizeError'), tone: 'error' });
        return;
      }
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      const user = authData.user;
      if (authError || !user) throw new Error(t('loginRequiredToSubmit'));

      const ticketCode = 'AL-' + crypto.randomUUID().slice(0, 8).toUpperCase();
      const payload = {
        ticket_code: ticketCode,
        user: user.id,
        subject: subject.trim(),
        details: details.trim(),
        category
      };
      const firstInsert = await supabase.from('support_tickets').insert(payload).select('id, ticket_code').single();
      let ticketId = firstInsert.data?.id as string | undefined;
      let actualCode = firstInsert.data?.ticket_code as string | undefined;
      let extendedSchema = true;

      if (firstInsert.error) {
        const missingCategory = firstInsert.error.code === '42703' ||
          firstInsert.error.code === 'PGRST204' ||
          /category.*column|column.*category/i.test(firstInsert.error.message || '');
        if (!missingCategory) throw new Error(firstInsert.error.message);
        extendedSchema = false;
        const fallback = await supabase.from('support_tickets')
          .insert({ ticket_code: ticketCode, user: user.id, subject: subject.trim(), details: details.trim() })
          .select('id, ticket_code').single();
        if (fallback.error || !fallback.data) throw new Error(fallback.error?.message || t('requestFailed'));
        ticketId = fallback.data.id;
        actualCode = fallback.data.ticket_code;
      }

      let attachmentWarning = false;
      if (selectedFile && ticketId && extendedSchema) {
        const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-90);
        const path = user.id + '/' + ticketId + '/' + safeName;
        const upload = await supabase.storage.from('support-attachments').upload(path, selectedFile, {
          cacheControl: '3600',
          contentType: selectedFile.type,
          upsert: false
        });
        if (!upload.error) {
          const update = await supabase.from('support_tickets').update({ attachment_path: path }).eq('id', ticketId);
          if (update.error) {
            await supabase.storage.from('support-attachments').remove([path]);
            attachmentWarning = true;
          }
        } else {
          attachmentWarning = true;
          console.error('[support] attachment upload:', upload.error.message);
        }
      } else if (selectedFile) {
        attachmentWarning = true;
      }

      setSubject('');
      setDetails('');
      setCategory('general');
      setSelectedFile(null);
      const codeLabel = actualCode || ticketCode;
      setMessage({
        text: attachmentWarning
          ? t('supportTicketCreated') + ' ' + codeLabel + ' — ' + t('supportAttachmentNotSaved')
          : t('supportTicketCreated') + ' ' + codeLabel,
        tone: attachmentWarning ? 'warning' : 'success'
      });
      await loadTickets();
    } catch (error: any) {
      console.error('[support] create ticket:', error);
      setMessage({ text: error?.message || t('requestFailed'), tone: 'error' });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <SkeletonPage />;

  const openCount = tickets.filter((ticket) => ticket.status === 'open').length;
  const answeredCount = tickets.filter((ticket) => ticket.status === 'answered').length;

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-8">
      <section className="relative overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-cyan-50 p-6 dark:border-blue-900/60 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950 sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-blue-200/40 blur-3xl dark:bg-blue-700/20" />
        <div className="relative max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700 dark:text-blue-300">{t('supportEyebrow')}</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">{t('supportHeroTitle')}</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-300 sm:text-base">{t('supportHeroDescription')}</p>
          <div className="mt-6 flex flex-wrap gap-3 text-sm">
            <a href="#create-ticket" className="inline-flex items-center justify-center rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-blue-800">{t('supportCreateTicket')}</a>
            <a href="#support-faq" className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white/80 px-5 py-3 font-semibold text-slate-700 transition hover:bg-white dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200">{t('supportBrowseFaq')}</a>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {categories.map((item) => (
          <button key={item.value} type="button" onClick={() => { setCategory(item.value); document.getElementById('create-ticket')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
            className={'group rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ' + (category === item.value
              ? 'border-blue-500 bg-blue-50/70 shadow-sm dark:border-blue-700 dark:bg-blue-950/40'
              : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900')}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-blue-700 dark:bg-slate-800 dark:text-blue-300">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={item.icon} /></svg>
            </span>
            <span className="mt-4 block font-semibold text-slate-900 dark:text-white">{t(item.title)}</span>
            <span className="mt-1 block text-sm leading-5 text-slate-500 dark:text-slate-400">{t(item.description)}</span>
          </button>
        ))}
      </section>

      <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(320px,0.95fr)]">
        <div id="create-ticket" className="scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">{t('supportCreateEyebrow')}</p>
            <h2 className="mt-2 text-xl font-bold text-slate-900 dark:text-white">{t('supportCreateTitle')}</h2>
            <p className="mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400">{t('supportCreateDescription')}</p>
          </div>
          <form onSubmit={createTicket} className="space-y-4">
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
              <span>{t('supportCategoryLabel')}</span>
              <select value={category} onChange={(event) => setCategory(event.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 font-normal outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950">
                {categories.map((item) => <option key={item.value} value={item.value}>{t(item.title)}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
              <span>{t('subject')}</span>
              <input required minLength={3} maxLength={120} value={subject} onChange={(event) => setSubject(event.target.value)}
                placeholder={t('supportSubjectPlaceholder')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 font-normal outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950" />
            </label>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
              <span>{t('detailsLabel')}</span>
              <textarea required minLength={10} maxLength={2000} rows={6} value={details} onChange={(event) => setDetails(event.target.value)}
                placeholder={t('supportDetailsPlaceholder')}
                className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-3 font-normal outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950" />
              <span className="block text-right text-xs font-normal text-slate-400">{details.length}/2000</span>
            </label>
            <div className="space-y-1.5">
              <label htmlFor="support-attachment" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">{t('supportAttachmentLabel')}</label>
              <input id="support-attachment" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
                className="block w-full cursor-pointer rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-700 file:px-3 file:py-2 file:font-semibold file:text-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300" />
              <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('supportAttachmentHelp')}</p>
              {selectedFile && <p className="text-xs font-medium text-blue-700 dark:text-blue-300">{selectedFile.name} · {(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>}
            </div>
            {message && <p role="status" aria-live="polite" className={'al-feedback rounded-xl border px-3 py-2.5 text-sm font-medium ' + (message.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : message.tone === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200')}>{message.text}</p>}
            <button type="submit" disabled={saving} aria-busy={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60">
              {saving && <span className="al-button-spinner" aria-hidden="true" />}
              {saving ? t('submittingRequest') : t('supportSubmitTicket')}
            </button>
          </form>
        </div>

        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">{t('supportRequestsEyebrow')}</p>
                <h2 className="mt-2 text-xl font-bold text-slate-900 dark:text-white">{t('supportMyRequests')}</h2>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{tickets.length}</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-blue-50 p-3 dark:bg-blue-950/40"><p className="text-xs text-blue-700 dark:text-blue-300">{t('supportStatusOpen')}</p><p className="mt-1 text-2xl font-bold text-blue-900 dark:text-blue-100">{openCount}</p></div>
              <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/40"><p className="text-xs text-emerald-700 dark:text-emerald-300">{t('supportStatusAnswered')}</p><p className="mt-1 text-2xl font-bold text-emerald-900 dark:text-emerald-100">{answeredCount}</p></div>
            </div>
            {loadError && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{loadError}</p>}
            {tickets.length === 0 && !loadError && (
              <div className="py-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-6 w-6" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M4 5h16v11H8l-4 4V5zM8 9h8M8 12h5" /></svg>
                </div>
                <p className="mt-3 font-semibold text-slate-800 dark:text-slate-100">{t('supportNoTickets')}</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('supportNoTicketsDescription')}</p>
              </div>
            )}
            <div className="mt-3 space-y-2">
              {tickets.map((ticket) => (
                <Link key={ticket.id} href={'/support/' + ticket.id}
                  className="block rounded-xl border border-slate-200 p-3 transition hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-800 dark:hover:border-blue-800 dark:hover:bg-blue-950/20">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-500">{ticket.ticket_code}</span>
                    <span className={'ml-auto rounded-full border px-2.5 py-1 text-[11px] font-semibold ' + statusClass(ticket.status)}>{statusLabel(ticket.status, t)}</span>
                  </div>
                  <p className="mt-2 line-clamp-1 font-semibold text-slate-900 dark:text-white">{ticket.subject}</p>
                  <div className="mt-1 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>{t(ticket.category === 'payment' ? 'supportPaymentTitle' : ticket.category === 'task' ? 'supportTaskTitle' : ticket.category === 'account' ? 'supportAccountTitle' : 'supportOtherTitle')}</span>
                    <span>{new Date(ticket.created_at).toLocaleDateString()}</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-900/60 dark:bg-blue-950/30">
            <h3 className="font-bold text-slate-900 dark:text-white">{t('supportNeedMoreHelp')}</h3>
            <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-300">{t('supportNeedMoreHelpDescription')}</p>
            <a href="#support-faq" className="mt-3 inline-flex items-center text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">{t('supportBrowseFaq')} →</a>
          </section>
        </div>
      </section>

      <section id="support-faq" className="scroll-mt-6">
        <div className="mb-4">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">{t('supportFaqEyebrow')}</p>
          <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{t('supportFaqTitle')}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('supportFaqDescription')}</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {faqs.map(([question, answer]) => (
            <details key={question} className="group rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900 marker:hidden dark:text-white">
                {t(question)}
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition group-open:rotate-45 dark:bg-slate-800 dark:text-slate-300">+</span>
              </summary>
              <p className="mt-3 border-t border-slate-100 pt-3 text-sm leading-6 text-slate-600 dark:border-slate-800 dark:text-slate-300">{t(answer)}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
