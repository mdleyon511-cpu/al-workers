'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Tab = 'overview' | 'withdrawals' | 'funds' | 'users' | 'support' | 'announcements' | 'reports' | 'rules';

export default function Admin() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [overview, setOverview] = useState<any>({});
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [replies, setReplies] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [votes, setVotes] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [rules, setRules] = useState('');
  const [annText, setAnnText] = useState('');
  const [replyMap, setReplyMap] = useState<any>({});

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setIsAdmin(false); return; }
    const { data: p } = await supabase.from('profiles').select('is_admin').eq('id', user.id).single();
    setIsAdmin(!!p?.is_admin);
    if (!p?.is_admin) return;

    const [{ count: uCount }, { count: tCount }] = await Promise.all([
      supabase.from('profiles').select('*', { count: 'exact', head: true }),
      supabase.from('tasks').select('*', { count: 'exact', head: true })
    ]);
    const { data: wdAll } = await supabase.from('withdrawals').select('amount, status');
    const { data: fdAll } = await supabase.from('add_fund_requests').select('amount, status');
    const { data: feeTx } = await supabase.from('transactions').select('amount').eq('type', 'site_fee');
    setOverview({
      users: uCount || 0,
      tasks: tCount || 0,
      withdrawn: wdAll?.filter((w) => w.status === 'complete').reduce((a, w) => a + Number(w.amount), 0) || 0,
      pendingWd: wdAll?.filter((w) => w.status === 'pending').length || 0,
      funds: fdAll?.filter((f) => f.status === 'verified').reduce((a, f) => a + Number(f.amount), 0) || 0,
      revenue: feeTx?.reduce((a, t) => a + Number(t.amount), 0) || 0
    });
    const [{ data: wd }, { data: fd }, { data: us }, { data: tk }, { data: rp }, { data: an }, { data: vt }, { data: st }] = await Promise.all([
      supabase.from('withdrawals').select('*, profiles(username, email)').order('created_at', { ascending: false }),
      supabase.from('add_fund_requests').select('*, profiles(username, email)').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('support_tickets').select('*, profiles(username)').order('created_at', { ascending: false }),
      supabase.from('support_replies').select('*').order('created_at'),
      supabase.from('announcements').select('*').order('created_at', { ascending: false }),
      supabase.from('announcement_votes').select('*'),
      supabase.from('settings').select('value').eq('key', 'rules').single()
    ]);
    const { data: rpAll } = await supabase.from('reports').select('*, profiles!reports_reported_fkey(username)').order('created_at', { ascending: false });
    setWithdrawals(wd || []); setFunds(fd || []); setUsers(us || []);
    setTickets(tk || []); setReplies(rp || []); setReports(rpAll || []);
    setAnnouncements(an || []); setVotes(vt || []);
    setRules(st?.value || '');
  }

  useEffect(() => { load(); }, []);

  if (isAdmin === null) return <p>লোড হচ্ছে...</p>;
  if (!isAdmin) return <p className="font-bold text-red-600">⛔ আপনার অ্যাডমিন অ্যাক্সেস নেই।</p>;

  const supabase = createClient();

  async function completeWd(id: string) {
    if (!confirm('টাকা পাঠিয়েছেন? স্ট্যাটাস Complete হবে।')) return;
    await supabase.from('withdrawals').update({ status: 'complete' }).eq('id', id);
    load();
  }
  async function rejectWd(id: string) {
    const reason = prompt('কেন রিজেক্ট করছেন? (টাকা ফেরত ইউজারের ব্যালেন্সে যাবে)');
    if (!reason) return;
    const wd = withdrawals.find((w) => w.id === id);
    if (!wd) return;
    const { data: p } = await supabase.from('profiles').select('balance').eq('id', wd.user).single();
    if (!p) {
      alert('ব্যবহারকারীর প্রোফাইল পাওয়া যায়নি। উইথড্র রিজেক্ট করা হয়নি।');
      return;
    }
    await supabase.from('withdrawals').update({ status: 'rejected', reason }).eq('id', id);
    await supabase.from('profiles').update({ balance: Number(p.balance) + Number(wd.amount) }).eq('id', wd.user);
    await supabase.from('transactions').insert({ user: wd.user, type: 'withdraw_refund', amount: wd.amount, note: reason });
    load();
  }
  async function verifyFund(id: string) {
    if (!confirm('চেইনে ভেরিফাই করেছেন? ব্যালেন্স যোগ হবে।')) return;
    const f = funds.find((x) => x.id === id);
    if (!f) return;
    const { data: p } = await supabase.from('profiles').select('balance').eq('id', f.user).single();
    if (!p) {
      alert('ব্যবহারকারীর প্রোফাইল পাওয়া যায়নি। ফান্ড রিকোয়েস্ট ভেরিফাই করা হয়নি।');
      return;
    }
    await supabase.from('add_fund_requests').update({ status: 'verified' }).eq('id', id);
    await supabase.from('profiles').update({ balance: Number(p.balance) + Number(f.amount) }).eq('id', f.user);
    await supabase.from('transactions').insert({ user: f.user, type: 'add_fund', amount: f.amount, note: f.tx_hash });
    load();
  }
  async function rejectFund(id: string) {
    await supabase.from('add_fund_requests').update({ status: 'rejected' }).eq('id', id);
    load();
  }
  async function setStatus(id: string, status: string) {
    if (!confirm('স্ট্যাটাস পরিবর্তন: ' + status + '?')) return;
    await supabase.from('profiles').update({ status }).eq('id', id);
    load();
  }
  async function sendReply(ticketId: string) {
    const msg = replyMap[ticketId];
    if (!msg) return;
    await supabase.from('support_replies').insert({ ticket_id: ticketId, message: msg, from_admin: true });
    await supabase.from('support_tickets').update({ status: 'answered' }).eq('id', ticketId);
    setReplyMap({ ...replyMap, [ticketId]: '' });
    load();
  }
  async function closeTicket(id: string) {
    await supabase.from('support_tickets').update({ status: 'closed' }).eq('id', id);
    load();
  }
  async function postAnn(e: any) {
    e.preventDefault();
    if (!annText) return;
    await supabase.from('announcements').insert({ message: annText });
    setAnnText('');
    load();
  }
  async function saveRules(e: any) {
    e.preventDefault();
    await supabase.from('settings').upsert({ key: 'rules', value: rules });
    alert('✅ Rules সেভ হয়েছে');
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: '📊 Overview' },
    { id: 'withdrawals', label: '💸 Withdraw' },
    { id: 'funds', label: '➕ Add Fund' },
    { id: 'users', label: '👥 Users' },
    { id: 'support', label: '🎫 Support' },
    { id: 'announcements', label: '📢 Announcement' },
    { id: 'reports', label: '🚩 Reports' },
    { id: 'rules', label: '📖 Rules' }
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-red-600">👑 Admin Panel</h1>
      <div className="flex flex-wrap gap-1 text-sm">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={'rounded-lg px-3 py-1.5 font-semibold ' + (tab === t.id ? 'bg-red-600 text-white' : 'border border-gray-300 dark:border-gray-700')}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { l: '👥 মোট ইউজার', v: overview.users },
            { l: '📋 মোট টাস্ক', v: overview.tasks },
            { l: '💸 মোট উইথড্র (Complete)', v: overview.withdrawn.toFixed(2) + ' USDT' },
            { l: '⏳ Pending উইথড্র', v: overview.pendingWd },
            { l: '➕ মোট অ্যাড ফান্ড', v: overview.funds.toFixed(2) + ' USDT' },
            { l: '👑 সাইট আয় (২০% ফি)', v: overview.revenue.toFixed(2) + ' USDT' }
          ].map((s) => (
            <div key={s.l} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
              <p className="text-sm text-gray-500">{s.l}</p>
              <p className="text-2xl font-bold">{s.v}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'withdrawals' && (
        <div className="space-y-3">
          {withdrawals.map((w) => (
            <div key={w.id} className="rounded-xl border border-gray-200 p-4 text-sm dark:border-gray-800">
              <div className="flex flex-wrap items-center gap-2">
                <b>@{w.profiles?.username}</b> <span className="text-gray-500">({w.profiles?.email})</span>
                <b className="text-green-600">{w.amount} USDT</b>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 font-semibold dark:bg-gray-800">{w.status}</span>
                <span className="break-all font-mono text-xs text-gray-500">{w.address}</span>
                {w.status === 'pending' && (
                  <span className="ml-auto flex gap-2">
                    <button onClick={() => completeWd(w.id)} className="rounded-lg bg-green-600 px-3 py-1 font-semibold text-white">✅ Complete</button>
                    <button onClick={() => rejectWd(w.id)} className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white">❌ Reject</button>
                  </span>
                )}
              </div>
              {w.reason && <p className="mt-1 text-red-600">{w.reason}</p>}
            </div>
          ))}
        </div>
      )}

      {tab === 'funds' && (
        <div className="space-y-3">
          {funds.map((f) => (
            <div key={f.id} className="rounded-xl border border-gray-200 p-4 text-sm dark:border-gray-800">
              <div className="flex flex-wrap items-center gap-2">
                <b>@{f.profiles?.username}</b>
                <b className="text-blue-600">{f.amount} USDT</b>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 font-semibold dark:bg-gray-800">{f.status}</span>
                {f.sender_address && <span className="break-all font-mono text-xs text-gray-500">from: {f.sender_address}</span>}
                <span className="break-all font-mono text-xs text-gray-500">tx: {f.tx_hash}</span>
                {f.status === 'pending' && (
                  <span className="ml-auto flex gap-2">
                    <button onClick={() => verifyFund(f.id)} className="rounded-lg bg-green-600 px-3 py-1 font-semibold text-white">✅ Verify</button>
                    <button onClick={() => rejectFund(f.id)} className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white">❌ Reject</button>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-3">
          {users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 p-4 text-sm dark:border-gray-800">
              <b>@{u.username}</b> <span className="text-gray-500">({u.email})</span>
              <span>💰 {Number(u.balance).toFixed(2)} USDT</span>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 font-semibold dark:bg-gray-800">{u.status}</span>
              <span className="ml-auto flex gap-1">
                {u.status !== 'active' && <button onClick={() => setStatus(u.id, 'active')} className="rounded-lg bg-green-600 px-3 py-1 font-semibold text-white">Activate</button>}
                {u.status === 'active' && <button onClick={() => setStatus(u.id, 'restricted')} className="rounded-lg bg-orange-500 px-3 py-1 font-semibold text-white">Restrict</button>}
                {u.status !== 'suspended' && <button onClick={() => setStatus(u.id, 'suspended')} className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white">Suspend</button>}
              </span>
            </div>
          ))}
        </div>
      )}

      {tab === 'support' && (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div key={t.id} className="rounded-xl border border-gray-200 p-4 text-sm dark:border-gray-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-gray-100 px-2 py-0.5 font-mono text-xs font-bold dark:bg-gray-800">{t.ticket_code}</span>
                <b>{t.subject}</b>
                <span className="text-gray-500">@{t.profiles?.username}</span>
                <span className="ml-auto font-semibold">{t.status}</span>
              </div>
              <p className="mt-2">{t.details}</p>
              {replies.filter((r) => r.ticket_id === t.id).map((r) => (
                <p key={r.id} className="mt-1 rounded-lg bg-gray-100 p-2 dark:bg-gray-800"><b>{r.from_admin ? '👑 আমি:' : '@' + t.profiles?.username + ':'}</b> {r.message}</p>
              ))}
              {t.status !== 'closed' && (
                <div className="mt-2 flex gap-2">
                  <input placeholder="রিপ্লাই লিখুন..." value={replyMap[t.id] || ''}
                    onChange={(e) => setReplyMap({ ...replyMap, [t.id]: e.target.value })}
                    className="flex-1 rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
                  <button onClick={() => sendReply(t.id)} className="rounded-lg bg-blue-600 px-4 font-semibold text-white">রিপ্লাই</button>
                  <button onClick={() => closeTicket(t.id)} className="rounded-lg border border-gray-300 px-3 dark:border-gray-700">Close</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'announcements' && (
        <div className="space-y-4">
          <form onSubmit={postAnn} className="flex gap-2">
            <input placeholder="নতুন অ্যানাউন্সমেন্ট লিখুন..." value={annText} onChange={(e) => setAnnText(e.target.value)}
              className="flex-1 rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
            <button className="rounded-lg bg-blue-600 px-5 font-semibold text-white">পোস্ট</button>
          </form>
          {announcements.map((a) => {
            const ups = votes.filter((v) => v.announcement_id === a.id && v.vote === 1).length;
            const downs = votes.filter((v) => v.announcement_id === a.id && v.vote === -1).length;
            return (
              <div key={a.id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
                <p className="font-semibold">{a.message}</p>
                <p className="mt-1 text-sm text-gray-500">👍 {ups} | 👎 {downs} | {new Date(a.created_at).toLocaleString()}</p>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 && <p className="text-gray-500">কোনো রিপোর্ট নেই। (৩টি রিপোর্ট হলে এখানে দেখা যাবে)</p>}
          {reports.map((r) => {
            const count = reports.filter((x) => x.reported === r.reported).length;
            return (
              <div key={r.id} className="rounded-xl border border-gray-200 p-4 text-sm dark:border-gray-800">
                <b className="text-red-600">@{r.profiles?.username}</b>
                <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-700 dark:bg-red-900 dark:text-red-200">রিপোর্ট: {count}/3+</span>
                <p className="mt-1">কারণ: {r.reason}</p>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'rules' && (
        <form onSubmit={saveRules} className="space-y-3">
          <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={10}
            className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
          <button className="rounded-lg bg-blue-600 px-6 py-2 font-bold text-white">Rules সেভ করো</button>
        </form>
      )}
    </div>
  );
}
