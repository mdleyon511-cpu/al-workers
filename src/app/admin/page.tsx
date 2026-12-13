'use client';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { isSuperAdminEmail } from '@/lib/profile';

type Tab = 'overview' | 'withdrawals' | 'funds' | 'users' | 'support' | 'announcements' | 'reports' | 'rules';

const ALL_TABS: { id: Tab; label: string; perm: string }[] = [
  { id: 'overview', label: '📊 Overview', perm: 'overview' },
  { id: 'withdrawals', label: '💸 Withdraw', perm: 'withdrawals' },
  { id: 'funds', label: '➕ Add Fund', perm: 'add_fund' },
  { id: 'users', label: '👥 Users', perm: 'users' },
  { id: 'support', label: '🎫 Support', perm: 'support' },
  { id: 'announcements', label: '📢 Announcement', perm: 'announcements' },
  { id: 'reports', label: '🚩 Reports', perm: 'reports' },
  { id: 'rules', label: '📖 Rules', perm: 'rules' }
];

const PERMS = ['withdrawals', 'add_fund', 'tasks', 'users', 'support', 'announcements', 'reports', 'rules'];

export default function Admin() {
  const [me, setMe] = useState<any>(null);
  const [ready, setReady] = useState(false);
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
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const { t } = useLang();

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setMe({ isAdmin: false }); setReady(true); return; }
    const { data: p } = await supabase.from('profiles').select('is_admin, admin_permissions, email').eq('id', user.id).maybeSingle();
    const isSuper = (!!p && (p.is_admin || p.email === 'mdleyon611@gmail.com')) || isSuperAdminEmail(user.email);
    const perms: string[] = isSuper ? PERMS : (p?.admin_permissions || []);
    if (isSuper && p && !p.is_admin) await supabase.from('profiles').update({ is_admin: true }).eq('id', user.id);
    setMe({ isAdmin: isSuper || perms.length > 0, isSuper, perms });
    if (!isSuper && perms.length === 0) { setReady(true); return; }

    const [{ count: uCount }, { count: tCount }] = await Promise.all([
      supabase.from('profiles').select('*', { count: 'exact', head: true }),
      supabase.from('tasks').select('*', { count: 'exact', head: true })
    ]);
    const [{ data: wdAll }, { data: fdAll }, { data: feeTx }] = await Promise.all([
      supabase.from('withdrawals').select('amount, status'),
      supabase.from('add_fund_requests').select('amount, status'),
      supabase.from('transactions').select('amount').eq('type', 'site_fee')
    ]);
    setOverview({
      users: uCount || 0,
      tasks: tCount || 0,
      withdrawn: (wdAll || []).filter((x) => x.status === 'complete').reduce((a, x) => a + Number(x.amount), 0),
      pendingWd: (wdAll || []).filter((x) => x.status === 'pending').length,
      funds: (fdAll || []).filter((x) => x.status === 'verified').reduce((a, x) => a + Number(x.amount), 0),
      revenue: (feeTx || []).reduce((a, x) => a + Number(x.amount), 0)
    });
    const [{ data: wd }, { data: fd }, { data: us }, { data: tk }, { data: rp0 }, { data: an }, { data: vt }, { data: st }, { data: rpAll }] = await Promise.all([
      supabase.from('withdrawals').select('*, profiles(username, email)').order('created_at', { ascending: false }),
      supabase.from('add_fund_requests').select('*, profiles(username, email)').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('support_tickets').select('*, profiles(username)').order('created_at', { ascending: false }),
      supabase.from('support_replies').select('*').order('created_at'),
      supabase.from('announcements').select('*').order('created_at', { ascending: false }),
      supabase.from('announcement_votes').select('*'),
      supabase.from('settings').select('value').eq('key', 'rules').maybeSingle(),
      supabase.from('reports').select('*, profiles!reports_reported_fkey(username)').order('created_at', { ascending: false })
    ]);
    setWithdrawals(wd || []); setFunds(fd || []); setUsers(us || []);
    setTickets(tk || []); setReplies(rp0 || []); setReports(rpAll || []);
    setAnnouncements(an || []); setVotes(vt || []);
    setRules(st?.value || '');
    setReady(true);
  }

  useEffect(() => { load().catch(console.error); }, []);

  const allowedTabs = useMemo(() => {
    if (!me?.isAdmin) return [];
    return ALL_TABS.filter((x) => me.isSuper || me.perms.includes(x.perm));
  }, [me]);

  const supabase = createClient();

  async function completeWd(id: string) {
    if (!confirm('Payment sent? Status will be marked Complete.')) return;
    await supabase.from('withdrawals').update({ status: 'complete' }).eq('id', id);
    load();
  }
  async function rejectWd(id: string) {
    const reason = prompt('Reject reason (funds will be refunded to user balance):');
    if (!reason) return;
    const wd = withdrawals.find((x) => x.id === id);
    await supabase.from('withdrawals').update({ status: 'rejected', reason }).eq('id', id);
    const { data: p } = await supabase.from('profiles').select('balance').eq('id', wd.user).single();
    await supabase.from('profiles').update({ balance: Number(p?.balance || 0) + Number(wd.amount) }).eq('id', wd.user);
    await supabase.from('transactions').insert({ user: wd.user, type: 'withdraw_refund', amount: wd.amount, note: reason });
    load();
  }
  async function verifyFund(id: string) {
    if (!confirm('Verified on-chain? Balance will be added.')) return;
    const f = funds.find((x) => x.id === id);
    await supabase.from('add_fund_requests').update({ status: 'verified' }).eq('id', id);
    const { data: p } = await supabase.from('profiles').select('balance').eq('id', f.user).single();
    await supabase.from('profiles').update({ balance: Number(p?.balance || 0) + Number(f.amount) }).eq('id', f.user);
    await supabase.from('transactions').insert({ user: f.user, type: 'add_fund', amount: f.amount, note: f.tx_hash });
    load();
  }
  async function rejectFund(id: string) {
    await supabase.from('add_fund_requests').update({ status: 'rejected' }).eq('id', id);
    load();
  }
  async function setStatus(u: any, status: string) {
    const reason = status === 'active' ? '' : prompt('Reason for marking ' + status + ':') || '';
    await supabase.from('profiles').update({ status, status_reason: reason }).eq('id', u.id);
    load();
  }
  async function adjustBalance(u: any) {
    const raw = prompt('Adjust balance (use -5 to deduct, 5 to add):');
    if (!raw) return;
    const amt = Number(raw);
    if (isNaN(amt) || amt === 0) return;
    const note = prompt('Audit note (required):') || '';
    const { data: p } = await supabase.from('profiles').select('balance').eq('id', u.id).single();
    const next = Number(p?.balance || 0) + amt;
    if (next < 0) return alert('Balance cannot go negative.');
    await supabase.from('profiles').update({ balance: next }).eq('id', u.id);
    await supabase.from('transactions').insert({ user: u.id, type: 'admin_adjust', amount: amt, note: 'Admin: ' + note });
    load();
  }
  async function togglePerm(u: any, perm: string) {
    if (!me?.isSuper) return;
    const current: string[] = u.admin_permissions || [];
    const next = current.includes(perm) ? current.filter((x) => x !== perm) : [...current, perm];
    await supabase.from('profiles').update({ admin_permissions: next }).eq('id', u.id);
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
    alert('✅ Rules saved');
  }

  if (!ready) return <SkeletonPage />;
  if (!me?.isAdmin) return <p className="font-bold text-red-600">⛔ You do not have admin access.</p>;

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (u.username || '').toLowerCase().includes(q) || (u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-red-600">👑 {t('adminPanel')}</h1>
      <div className="flex flex-wrap gap-1 text-sm">
        {allowedTabs.map((x) => (
          <button key={x.id} onClick={() => setTab(x.id)}
            className={'rounded-lg px-3 py-1.5 font-semibold transition ' + (tab === x.id ? 'bg-red-600 text-white' : 'border border-gray-300 dark:border-gray-700')}>
            {x.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { l: '👥 ' + t('users'), v: overview.users },
            { l: '📋 Tasks', v: overview.tasks },
            { l: '💸 ' + t('withdraw') + ' (complete)', v: '$' + (overview.withdrawn || 0).toFixed(2) },
            { l: '⏳ Pending withdrawals', v: overview.pendingWd },
            { l: '➕ ' + t('addFund'), v: '$' + (overview.funds || 0).toFixed(2) },
            { l: '👑 ' + t('siteRevenue'), v: '$' + (overview.revenue || 0).toFixed(2) }
          ].map((s) => (
            <div key={s.l} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
              <p className="text-sm text-gray-500">{s.l}</p>
              <p className="text-2xl font-bold">{s.v}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'withdrawals' && (
        <div className="space-y-3">
          {withdrawals.map((x) => (
            <div key={x.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
              <div className="flex flex-wrap items-center gap-2">
                <b>@{x.profiles?.username}</b> <span className="text-gray-500">({x.profiles?.email})</span>
                <b className="text-green-600">{'$' + x.amount + ' USDT'}</b>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 font-semibold dark:bg-gray-800">{x.status}</span>
                <span className="break-all font-mono text-xs text-gray-500">{x.address}</span>
                {x.status === 'pending' && (
                  <span className="ml-auto flex gap-2">
                    <button onClick={() => completeWd(x.id)} className="rounded-lg bg-green-600 px-3 py-1 font-semibold text-white">✅ {t('complete')}</button>
                    <button onClick={() => rejectWd(x.id)} className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white">❌ {t('reject')}</button>
                  </span>
                )}
              </div>
              {x.reason && <p className="mt-1 text-red-600">{x.reason}</p>}
            </div>
          ))}
        </div>
      )}

      {tab === 'funds' && (
        <div className="space-y-3">
          {funds.map((f) => (
            <div key={f.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
              <div className="flex flex-wrap items-center gap-2">
                <b>@{f.profiles?.username}</b>
                <b className="text-blue-600">{'$' + f.amount + ' USDT'}</b>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 font-semibold dark:bg-gray-800">{f.status}</span>
                {f.sender_address && <span className="break-all font-mono text-xs text-gray-500">from: {f.sender_address}</span>}
                <span className="break-all font-mono text-xs text-gray-500">tx: {f.tx_hash}</span>
                {f.status === 'pending' && (
                  <span className="ml-auto flex gap-2">
                    <button onClick={() => verifyFund(f.id)} className="rounded-lg bg-green-600 px-3 py-1 font-semibold text-white">✅ Verify</button>
                    <button onClick={() => rejectFund(f.id)} className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white">❌ {t('reject')}</button>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-3">
          <input placeholder={t('search')} value={search} onChange={(e) => setSearch(e.target.value)}
            className="w-full max-w-sm rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
          {filteredUsers.map((u) => (
            <div key={u.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
              <div className="flex flex-wrap items-center gap-2">
                <b>@{u.username}</b> <span className="text-gray-500">({u.email})</span>
                <span>💰 {'$' + (Number(u.balance) || 0).toFixed(2)}</span>
                <span className={'rounded-full px-2 py-0.5 font-semibold ' + (u.status === 'active' ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300')}>
                  {u.status}{u.status_reason ? ' — ' + u.status_reason : ''}
                </span>
                {u.is_admin && <span className="rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-700 dark:bg-red-900 dark:text-red-300">SUPER ADMIN</span>}
                {Array.isArray(u.admin_permissions) && u.admin_permissions.length > 0 && (
                  <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700 dark:bg-orange-900 dark:text-orange-300">SUB-ADMIN: {u.admin_permissions.join(', ')}</span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {u.status !== 'active' && <button onClick={() => setStatus(u, 'active')} className="rounded-lg bg-green-600 px-3 py-1 font-semibold text-white">Activate</button>}
                {u.status !== 'restricted' && <button onClick={() => setStatus(u, 'restricted')} className="rounded-lg bg-orange-500 px-3 py-1 font-semibold text-white">Restrict</button>}
                {u.status !== 'suspended' && <button onClick={() => setStatus(u, 'suspended')} className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white">Suspend</button>}
                <button onClick={() => adjustBalance(u)} className="rounded-lg bg-blue-600 px-3 py-1 font-semibold text-white">💰 Adjust balance</button>
                {me?.isSuper && <button onClick={() => setSelectedUser(selectedUser?.id === u.id ? null : u)} className="rounded-lg bg-purple-600 px-3 py-1 font-semibold text-white">🛡️ Sub-admin</button>}
              </div>
              {me?.isSuper && selectedUser?.id === u.id && (
                <div className="mt-3 rounded-lg bg-purple-50 p-3 dark:bg-purple-950">
                  <p className="mb-2 text-xs font-bold">Sub-admin permissions:</p>
                  <div className="flex flex-wrap gap-2">
                    {PERMS.map((perm) => (
                      <button key={perm} onClick={() => togglePerm(u, perm)}
                        className={'rounded-full px-3 py-1 text-xs font-semibold ' + ((u.admin_permissions || []).includes(perm) ? 'bg-purple-600 text-white' : 'border border-purple-300 text-purple-700')}>
                        {perm}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'support' && (
        <div className="space-y-3">
          {tickets.map((tk) => (
            <div key={tk.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-gray-100 px-2 py-0.5 font-mono text-xs font-bold dark:bg-gray-800">{tk.ticket_code}</span>
                <b>{tk.subject}</b>
                <span className="text-gray-500">@{tk.profiles?.username}</span>
                <span className="ml-auto font-semibold">{tk.status}</span>
              </div>
              <p className="mt-2">{tk.details}</p>
              {replies.filter((r) => r.ticket_id === tk.id).map((r) => (
                <p key={r.id} className="mt-1 rounded-lg bg-gray-100 p-2 dark:bg-gray-800"><b>{r.from_admin ? '👑 Me:' : '@' + tk.profiles?.username + ':'}</b> {r.message}</p>
              ))}
              {tk.status !== 'closed' && (
                <div className="mt-2 flex gap-2">
                  <input placeholder={t('reply') + '...'} value={replyMap[tk.id] || ''}
                    onChange={(e) => setReplyMap({ ...replyMap, [tk.id]: e.target.value })}
                    className="flex-1 rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
                  <button onClick={() => sendReply(tk.id)} className="rounded-lg bg-blue-600 px-4 font-semibold text-white">{t('send')}</button>
                  <button onClick={() => closeTicket(tk.id)} className="rounded-lg border border-gray-300 px-3 dark:border-gray-700">Close</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'announcements' && (
        <div className="space-y-4">
          <form onSubmit={postAnn} className="flex gap-2">
            <input placeholder="New announcement..." value={annText} onChange={(e) => setAnnText(e.target.value)}
              className="flex-1 rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
            <button className="rounded-lg bg-blue-600 px-5 font-semibold text-white">Post</button>
          </form>
          {announcements.map((a) => {
            const ups = votes.filter((v) => v.announcement_id === a.id && v.vote === 1).length;
            const downs = votes.filter((v) => v.announcement_id === a.id && v.vote === -1).length;
            return (
              <div key={a.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
                <p className="font-semibold">{a.message}</p>
                <p className="mt-1 text-sm text-gray-500">👍 {ups} | 👎 {downs} | {new Date(a.created_at).toLocaleString()}</p>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 && <p className="text-gray-500">No reports. (Users with 3+ reports appear here)</p>}
          {reports.map((r) => {
            const count = reports.filter((x) => x.reported === r.reported).length;
            return (
              <div key={r.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
                <b className="text-red-600">@{r.profiles?.username}</b>
                <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-700 dark:bg-red-900 dark:text-red-200">Reports: {count}/3+</span>
                <p className="mt-1">Reason: {r.reason}</p>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'rules' && (
        <form onSubmit={saveRules} className="space-y-3">
          <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={10}
            className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
          <button className="rounded-lg bg-blue-600 px-6 py-2 font-bold text-white">{t('save')}</button>
        </form>
      )}
    </div>
  );
}
