'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import { isSuperAdminEmail, notifyBalanceChanged } from '@/lib/profile';
import { DEFAULT_PAYMENT_CONFIG, loadPaymentConfig, type PaymentConfig } from '@/lib/payments';
import ProofReview from '@/components/ProofReview';
import { DEFAULT_TASK_CATEGORY_IDS, TASK_CATEGORY_LABEL_KEYS, loadTaskCategoryIds } from '@/lib/task-categories';

type Tab = 'overview' | 'withdrawals' | 'funds' | 'users' | 'tasks' | 'support' | 'announcements' | 'reports' | 'referrals' | 'audit' | 'rules' | 'payments' | 'platform';

const ALL_TABS: { id: Tab; label: string; perm: string }[] = [
  { id: 'overview', label: '📊 Overview', perm: 'overview' },
  { id: 'withdrawals', label: '💸 Withdraw', perm: 'withdrawals' },
  { id: 'funds', label: '➕ Add Fund', perm: 'add_fund' },
  { id: 'users', label: '👥 Users', perm: 'users' },
  { id: 'tasks', label: '🧩 Tasks & Review', perm: 'tasks' },
  { id: 'support', label: '🎫 Support', perm: 'support' },
  { id: 'announcements', label: '📢 Announcement', perm: 'announcements' },
  { id: 'reports', label: '🚩 Reports', perm: 'reports' },
  { id: 'referrals', label: '🎁 Referrals', perm: 'referrals' },
  { id: 'audit', label: '🛡️ Audit Logs', perm: 'audit_logs' },
  { id: 'rules', label: '📖 Rules', perm: 'rules' },
  { id: 'payments', label: '💳 Payment Config', perm: 'payment_config' },
  { id: 'platform', label: '⚙️ Categories', perm: 'platform_settings' }
];

const PERMS = ['withdrawals', 'add_fund', 'tasks', 'users', 'support', 'announcements', 'reports', 'rules', 'referrals', 'audit_logs', 'platform_settings'];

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
  const [search, setSearch] = useState('');
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketStatus, setTicketStatus] = useState('all');
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const [paymentMessage, setPaymentMessage] = useState('');
  const [adminTasks, setAdminTasks] = useState<any[]>([]);
  const [adminSubmissions, setAdminSubmissions] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditError, setAuditError] = useState('');
  const [referralRows, setReferralRows] = useState<any[]>([]);
  const [referralError, setReferralError] = useState('');
  const [userRoleSummary, setUserRoleSummary] = useState<Record<string, { tasks_posted: number; submissions_made: number }>>({});
  const [roleSummaryError, setRoleSummaryError] = useState('');
  const [taskCategories, setTaskCategories] = useState<string[]>([...DEFAULT_TASK_CATEGORY_IDS]);
  const [platformMessage, setPlatformMessage] = useState('');
  const adminRequestKeys = useRef<Map<string, string>>(new Map());
  const { t } = useLang();

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setMe({ isAdmin: false }); setReady(true); return; }
    const { data: p, error: pErr } = await supabase.from('profiles').select('is_admin, admin_permissions, email').eq('id', user.id).maybeSingle();
    if (pErr) console.error('[admin] profile fetch:', pErr.message);
    const isSuper = (!!p && (p.is_admin || p.email === 'mdleyon611@gmail.com')) || isSuperAdminEmail(user.email);
    const perms: string[] = isSuper ? PERMS : (p?.admin_permissions || []);
    setMe({ isAdmin: isSuper || perms.length > 0, isSuper, perms, userId: user.id });
    const firstAllowedTab = ALL_TABS.find((item) => isSuper || perms.includes(item.perm) ||
      (item.id === 'payments' && (perms.includes('add_fund') || perms.includes('withdrawals'))));
    if (firstAllowedTab) setTab(firstAllowedTab.id);
    if (!isSuper && perms.length === 0) { setReady(true); return; }

    const hasPermission = (permission: string) => isSuper || perms.includes(permission);
    const getRows = async (query: any, label: string) => {
      const { data, error } = await query;
      if (error) console.error('[admin] ' + label + ':', error.message);
      return data || [];
    };

    if (isSuper) {
      const [{ count: uCount }, { count: tCount }] = await Promise.all([
        supabase.from('profiles').select('*', { count: 'exact', head: true }),
        supabase.from('tasks').select('*', { count: 'exact', head: true })
      ]);
      const [wdAll, fdAll, feeTx] = await Promise.all([
        getRows(supabase.from('withdrawals').select('amount, status'), 'withdrawal overview'),
        getRows(supabase.from('add_fund_requests').select('amount, status'), 'deposit overview'),
        getRows(supabase.from('transactions').select('amount').eq('type', 'site_fee'), 'revenue overview')
      ]);
      setOverview({
        users: uCount || 0,
        tasks: tCount || 0,
        withdrawn: wdAll.filter((x: any) => x.status === 'complete').reduce((a: number, x: any) => a + Number(x.amount), 0),
        pendingWd: wdAll.filter((x: any) => x.status === 'pending').length,
        funds: fdAll.filter((x: any) => x.status === 'verified').reduce((a: number, x: any) => a + Number(x.amount), 0),
        revenue: feeTx.reduce((a: number, x: any) => a + Number(x.amount), 0)
      });
    } else {
      setOverview({});
    }

    const [wd, fd, us, tk, rp0, an, vt, st, rpAll] = await Promise.all([
      hasPermission('withdrawals') ? getRows(supabase.from('withdrawals').select('*, profiles:public_profiles!withdrawals_user_fkey(username)').order('created_at', { ascending: false }), 'withdrawals') : Promise.resolve([]),
      hasPermission('add_fund') ? getRows(supabase.from('add_fund_requests').select('*, profiles:public_profiles!add_fund_requests_user_fkey(username)').order('created_at', { ascending: false }), 'deposits') : Promise.resolve([]),
      hasPermission('users') ? getRows(supabase.from('profiles').select('*').order('created_at', { ascending: false }), 'users') : Promise.resolve([]),
      hasPermission('support') ? getRows(supabase.from('support_tickets').select('*, profiles:public_profiles!support_tickets_user_fkey(username)').order('created_at', { ascending: false }), 'support tickets') : Promise.resolve([]),
      hasPermission('support') ? getRows(supabase.from('support_replies').select('*').order('created_at'), 'support replies') : Promise.resolve([]),
      hasPermission('announcements') ? getRows(supabase.from('announcements').select('*').order('created_at', { ascending: false }), 'announcements') : Promise.resolve([]),
      hasPermission('announcements') ? getRows(supabase.rpc('get_announcement_vote_summary'), 'announcement votes') : Promise.resolve([]),
      hasPermission('rules') ? supabase.from('settings').select('value').eq('key', 'rules').maybeSingle().then(({ data, error }: any) => {
        if (error) console.error('[admin] rules:', error.message);
        return data;
      }) : Promise.resolve(null),
      hasPermission('reports') ? getRows(supabase.from('reports').select('*, profiles:public_profiles!reports_reported_fkey(username)').order('created_at', { ascending: false }), 'reports') : Promise.resolve([])
    ]);
    setWithdrawals(wd); setFunds(fd); setUsers(us);
    setTickets(tk); setReplies(rp0); setReports(rpAll);
    setAnnouncements(an); setVotes(vt);
    setRules(st?.value || '');
    if (isSuper || hasPermission('add_fund') || hasPermission('withdrawals')) {
      setPaymentConfig(await loadPaymentConfig(supabase));
    }

    if (isSuper || perms.includes('tasks')) {
      const [taskResult, submissionResult] = await Promise.all([
        supabase.from('tasks').select('*, profiles:public_profiles!tasks_poster_fkey(username)')
          .order('created_at', { ascending: false }).limit(250),
        supabase.from('submissions').select('*, tasks(title, price, poster), profiles:public_profiles!submissions_worker_fkey(username)')
          .order('created_at', { ascending: false }).limit(500)
      ]);
      if (taskResult.error) console.error('[admin] task moderation:', taskResult.error.message);
      if (submissionResult.error) console.error('[admin] submission moderation:', submissionResult.error.message);
      setAdminTasks(taskResult.data || []);
      setAdminSubmissions(submissionResult.data || []);
    } else {
      setAdminTasks([]);
      setAdminSubmissions([]);
    }

    if (isSuper || perms.includes('audit_logs')) {
      const { data, error } = await supabase.from('admin_audit_logs')
        .select('id, actor_id, action, entity_type, entity_id, metadata, created_at')
        .order('created_at', { ascending: false }).limit(100);
      setAuditLogs(data || []);
      setAuditError(error ? 'Run supabase/migration-9-admin-control-center.sql in Supabase SQL Editor to enable audit logs.' : '');
    }

    if (isSuper || perms.includes('referrals')) {
      const { data, error } = await supabase.rpc('admin_get_referral_summary');
      setReferralRows(data || []);
      setReferralError(error ? 'Referral summary is unavailable. Apply the Phase 09 database migration.' : '');
    }

    if (isSuper || perms.includes('users')) {
      const { data, error } = await supabase.rpc('admin_get_user_role_summary');
      if (error) {
        setRoleSummaryError('User role summary requires the Phase 09 database migration.');
        setUserRoleSummary({});
      } else {
        const next: Record<string, { tasks_posted: number; submissions_made: number }> = {};
        (data || []).forEach((row: any) => {
          next[row.user_id] = { tasks_posted: Number(row.tasks_posted || 0), submissions_made: Number(row.submissions_made || 0) };
        });
        setUserRoleSummary(next);
        setRoleSummaryError('');
      }
    }

    setTaskCategories(await loadTaskCategoryIds(supabase));
    setReady(true);
  }

  useEffect(() => { load().catch(console.error); }, []);

  const allowedTabs = useMemo(() => {
    if (!me?.isAdmin) return [];
    return ALL_TABS.filter((x) => me.isSuper || me.perms.includes(x.perm) ||
      (x.id === 'payments' && (me.perms.includes('add_fund') || me.perms.includes('withdrawals'))));
  }, [me]);

  const supabase = createClient();

  async function completeWd(id: string, paymentMethod: string) {
    const label = paymentMethod === 'usdt_bep20' ? 'actual BEP-20 transaction hash' : 'actual payment transaction/reference ID';
    const paymentReference = prompt('Enter the ' + label + ' after the payment has been sent and independently verified:');
    if (!paymentReference || !paymentReference.trim()) return;
    if (!confirm('I have independently verified that the payment was actually sent. Record this reference and mark the withdrawal complete?')) return;
    const { error } = await supabase.rpc('admin_complete_withdrawal', { p_id: id, p_payment_reference: paymentReference.trim() });
    if (error) return alert('❌ ' + error.message);
    load();
  }
  async function rejectWd(id: string) {
    const reason = prompt('Reject reason (funds will be refunded to user balance):');
    if (!reason || !reason.trim()) return;
    if (!confirm('Reject this withdrawal and refund the amount to the user balance?')) return;
    const { error } = await supabase.rpc('admin_reject_withdrawal', { p_id: id, p_reason: reason.trim() });
    if (error) return alert('❌ ' + error.message);
    notifyBalanceChanged();
    load();
  }
  async function verifyFund(id: string) {
    const reviewNote = (prompt('Manual verification note (record what you independently checked):') || '').trim();
    if (!reviewNote) return alert('A manual verification note is required.');
    if (!confirm('I have independently verified the payment details and amount. Credit this deposit once? This is manual review, not automatic blockchain verification.')) return;
    const { error } = await supabase.rpc('admin_verify_add_fund', { p_id: id, p_review_note: reviewNote });
    if (error) return alert('❌ ' + error.message);
    notifyBalanceChanged();
    load();
  }
  async function rejectFund(id: string) {
    const reason = (prompt('Reason for rejecting this deposit request:') || '').trim();
    if (!reason) return alert('A rejection reason is required.');
    if (!confirm('Reject this deposit request? The balance will not be credited.')) return;
    const { error } = await supabase.rpc('admin_reject_add_fund', { p_id: id, p_reason: reason });
    if (error) return alert('❌ ' + error.message);
    load();
  }
  async function setStatus(u: any, status: string) {
    const reason = status === 'active' ? '' : prompt('Reason for marking ' + status + ':') || '';
    const { error } = await supabase.rpc('admin_set_user_status', { p_user: u.id, p_status: status, p_reason: reason });
    if (error) return alert('❌ ' + error.message);
    load();
  }
  async function adjustBalance(u: any) {
    if (!me?.isSuper) return;
    const raw = prompt('Balance adjustment in USDT (use a negative number to deduct):');
    if (!raw) return;
    const amt = Number(raw);
    if (!Number.isFinite(amt) || amt === 0) return;
    const note = (prompt('Audit note (required):') || '').trim();
    if (!note) return alert('An audit note is required.');
    const verb = amt > 0 ? 'Add ' : 'Deduct ';
    if (!confirm(verb + Math.abs(amt).toFixed(2) + ' USDT for @' + u.username + '?')) return;
    const requestSignature = JSON.stringify({ userId: u.id, amount: amt, note });
    const requestKey = adminRequestKeys.current.get(requestSignature) || crypto.randomUUID();
    adminRequestKeys.current.set(requestSignature, requestKey);
    const { error } = await supabase.rpc('admin_adjust_balance', { p_user: u.id, p_amount: amt, p_note: note, p_idempotency_key: requestKey });
    if (error) return alert('❌ ' + error.message);
    adminRequestKeys.current.delete(requestSignature);
    notifyBalanceChanged();
    load();
  }
  async function togglePerm(u: any, perm: string) {
    if (!me?.isSuper) return;
    const current: string[] = u.admin_permissions || [];
    const next = current.includes(perm) ? current.filter((x) => x !== perm) : [...current, perm];
    const { error } = await supabase.rpc('admin_set_permissions', { p_user: u.id, p_perms: next });
    if (error) return alert('❌ ' + error.message);
    load();
  }
  async function closeTicket(id: string) {
    const { error } = await supabase.rpc('admin_support_set_ticket_status', { p_ticket: id, p_status: 'closed' });
    if (error) return alert('❌ ' + error.message);
    await load();
  }
  async function updateTicketStatus(id: string, status: 'open' | 'answered') {
    const { error } = await supabase.rpc('admin_support_set_ticket_status', { p_ticket: id, p_status: status });
    if (error) return alert('❌ ' + error.message);
    await load();
  }
  async function postAnn(e: any) {
    e.preventDefault();
    if (!annText) return;
    const { error } = await supabase.rpc('admin_post_announcement', { p_message: annText });
    if (error) return alert('❌ ' + error.message);
    setAnnText('');
    load();
  }
  async function savePaymentSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPaymentMessage('');
    const { error } = await supabase.rpc('admin_update_payment_config', {
      p_usdt_bdt_rate: paymentConfig.usdtBdtRate,
      p_bkash_number: paymentConfig.bkashNumber,
      p_nagad_number: paymentConfig.nagadNumber,
      p_bkash_enabled: paymentConfig.bkashEnabled,
      p_nagad_enabled: paymentConfig.nagadEnabled
    });
    if (error) {
      setPaymentMessage(t('paymentSettingsError') + ' ' + error.message);
      return;
    }
    setPaymentMessage(t('paymentSettingsSaved'));
    setPaymentConfig(await loadPaymentConfig(supabase));
  }

  async function saveRules(e: any) {
    e.preventDefault();
    const { error } = await supabase.rpc('admin_set_rules', { p_rules: rules });
    if (error) return alert('❌ ' + error.message);
    alert('✅ Rules saved');
  }

  async function saveTaskCategories() {
    if (!taskCategories.includes('other')) return alert('The Other category must remain enabled.');
    const { error } = await supabase.rpc('admin_update_task_categories', { p_categories: taskCategories });
    if (error) {
      setPlatformMessage('❌ ' + error.message);
      return;
    }
    setPlatformMessage('✅ Task categories saved.');
  }

  async function editAnnouncement(id: string, currentMessage: string) {
    const next = prompt('Edit announcement:', currentMessage);
    if (next === null) return;
    if (!next.trim()) return alert('Announcement cannot be empty.');
    if (!confirm('Save these announcement changes?')) return;
    const { error } = await supabase.rpc('admin_update_announcement', { p_id: id, p_message: next.trim() });
    if (error) return alert('❌ ' + error.message);
    await load();
  }

  async function deleteAnnouncement(id: string) {
    if (!confirm('Delete this announcement? This cannot be undone.')) return;
    const { error } = await supabase.rpc('admin_delete_announcement', { p_id: id });
    if (error) return alert('❌ ' + error.message);
    await load();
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
            {x.id === 'payments' ? t('paymentSettings') : x.label}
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
            { l: '👑 ' + t('siteRevenue'), v: '$' + (overview.revenue || 0).toFixed(2) },
            ...(me?.isSuper || me?.perms?.includes('tasks') ? [{ l: '🧾 Pending reviews', v: adminSubmissions.filter((item) => item.status === 'on_review').length }] : [])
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
                <b>@{x.profiles?.username}</b> 
                <b className="text-green-600">{'$' + x.amount + ' USDT'}</b>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 font-semibold dark:bg-gray-800">{x.status}</span>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{x.payment_method === 'bkash' ? t('bkash') : x.payment_method === 'nagad' ? t('nagad') : t('usdtBep20')}</span>
                {Number(x.bdt_amount) > 0 && <span className="text-xs text-gray-500">৳{Number(x.bdt_amount).toFixed(2)}</span>}
                <span className="break-all font-mono text-xs text-gray-500">{x.receiver_phone || x.address}</span>
                {x.status === 'pending' && (
                  <span className="ml-auto flex gap-2">
                    <button onClick={() => completeWd(x.id, x.payment_method)} className="rounded-lg bg-green-600 px-3 py-1 font-semibold text-white">✅ {t('complete')}</button>
                    <button onClick={() => rejectWd(x.id)} className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white">❌ {t('reject')}</button>
                  </span>
                )}
              </div>
              {x.payment_reference && <p className="mt-1 break-all text-xs text-gray-500">Payment reference: {x.payment_reference}</p>}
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
                {f.payment_method && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{f.payment_method === 'bkash' ? t('bkash') : f.payment_method === 'nagad' ? t('nagad') : t('usdtBep20')}</span>}
                {Number(f.bdt_amount) > 0 && <span className="text-xs text-gray-500">৳{Number(f.bdt_amount).toFixed(2)}</span>}
                {f.sender_phone && <span className="break-all font-mono text-xs text-gray-500">{t('senderPhone')}: {f.sender_phone}</span>}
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
          {roleSummaryError && <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">{roleSummaryError}</p>}
          {filteredUsers.map((u) => (
            <div key={u.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
              <div className="flex flex-wrap items-center gap-2">
                <b>@{u.username}</b> <span className="text-gray-500">({u.email})</span>
                <span>💰 {'$' + (Number(u.balance) || 0).toFixed(2)}</span>
                <span className={'rounded-full px-2 py-0.5 font-semibold ' + (u.status === 'active' ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300')}>
                  {u.status}{u.status_reason ? ' — ' + u.status_reason : ''}
                </span>
                {u.is_admin && <span className="rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-700 dark:bg-red-900 dark:text-red-300">SUPER ADMIN</span>}
                {userRoleSummary[u.id] && (
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    Roles: {[userRoleSummary[u.id].submissions_made > 0 ? 'Worker' : '', userRoleSummary[u.id].tasks_posted > 0 ? 'Advertiser' : ''].filter(Boolean).join(' · ') || 'Member'}
                  </span>
                )}
                {Array.isArray(u.admin_permissions) && u.admin_permissions.length > 0 && (
                  <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700 dark:bg-orange-900 dark:text-orange-300">SUB-ADMIN: {u.admin_permissions.join(', ')}</span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {u.status !== 'active' && <button onClick={() => setStatus(u, 'active')} className="rounded-lg bg-green-600 px-3 py-1 font-semibold text-white">Activate</button>}
                {u.status !== 'restricted' && <button onClick={() => setStatus(u, 'restricted')} className="rounded-lg bg-orange-500 px-3 py-1 font-semibold text-white">Restrict</button>}
                {u.status !== 'suspended' && <button onClick={() => setStatus(u, 'suspended')} className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white">Suspend</button>}
                {me?.isSuper && !u.is_admin && <button onClick={() => adjustBalance(u)} className="rounded-lg bg-blue-600 px-3 py-1 font-semibold text-white">💰 Adjust balance</button>}
                {me?.isSuper && u.id !== me.userId && !u.is_admin && <button onClick={() => setSelectedUser(selectedUser?.id === u.id ? null : u)} className="rounded-lg bg-purple-600 px-3 py-1 font-semibold text-white">🛡️ Sub-admin</button>}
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

      {tab === 'payments' && (
        <form onSubmit={savePaymentSettings} className="max-w-2xl space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <h2 className="text-lg font-bold">{t('paymentSettings')}</h2>
          <label className="block space-y-1 text-sm font-medium">
            <span>{t('usdtBdtRate')}</span>
            <input required type="number" min="0.01" step="0.01" value={paymentConfig.usdtBdtRate}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, usdtBdtRate: Number(e.target.value) })}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>{t('bkashNumber')}</span>
            <input value={paymentConfig.bkashNumber}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, bkashNumber: e.target.value })}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono dark:border-gray-700" />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={paymentConfig.bkashEnabled}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, bkashEnabled: e.target.checked })} />
            {t('enableBkash')}
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>{t('nagadNumber')}</span>
            <input value={paymentConfig.nagadNumber}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, nagadNumber: e.target.value })}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-mono dark:border-gray-700" />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={paymentConfig.nagadEnabled}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, nagadEnabled: e.target.checked })} />
            {t('enableNagad')}
          </label>
          {paymentMessage && <p className="text-sm font-semibold">{paymentMessage}</p>}
          <button className="rounded-lg bg-blue-600 px-5 py-2.5 font-bold text-white">{t('savePaymentSettings')}</button>
        </form>
      )}

      {tab === 'support' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">HELPDESK WORKSPACE</p>
                <h2 className="mt-1 text-xl font-bold">Support inbox</h2>
                <p className="mt-1 text-sm text-gray-500">Review incoming requests, follow the conversation and update ticket status.</p>
              </div>
              <div className="flex gap-2 text-xs font-semibold">
                <span className="rounded-full bg-blue-50 px-3 py-1.5 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">{tickets.filter((x) => x.status === 'open').length} Open</span>
                <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">{tickets.filter((x) => x.status === 'answered').length} Answered</span>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_190px]">
              <input value={ticketSearch} onChange={(e) => setTicketSearch(e.target.value)} placeholder={t('supportSearchTickets')}
                className="w-full rounded-xl border border-gray-300 bg-transparent px-3.5 py-2.5 text-sm dark:border-gray-700" />
              <select value={ticketStatus} onChange={(e) => setTicketStatus(e.target.value)}
                aria-label={t('supportFilterStatus')}
                className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm dark:border-gray-700 dark:bg-gray-950">
                <option value="all">{t('supportAllStatuses')}</option>
                <option value="open">{t('supportStatusOpen')}</option>
                <option value="answered">{t('supportStatusAnswered')}</option>
                <option value="closed">{t('supportStatusClosed')}</option>
              </select>
            </div>
          </div>
          {tickets.filter((tk) => {
            const query = ticketSearch.trim().toLowerCase();
            const searchable = [tk.ticket_code, tk.subject, tk.profiles?.username].filter(Boolean).join(' ').toLowerCase();
            return (!query || searchable.includes(query)) && (ticketStatus === 'all' || tk.status === ticketStatus);
          }).length === 0 && (
            <div className="rounded-2xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-500 dark:border-gray-700">
              {tickets.length ? t('supportNoMatchingTickets') : 'No support tickets have been submitted.'}
            </div>
          )}
          {tickets.filter((tk) => {
            const query = ticketSearch.trim().toLowerCase();
            const searchable = [tk.ticket_code, tk.subject, tk.profiles?.username].filter(Boolean).join(' ').toLowerCase();
            return (!query || searchable.includes(query)) && (ticketStatus === 'all' || tk.status === ticketStatus);
          }).map((tk) => (
            <div key={tk.id} className="rounded-2xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-gray-100 px-2.5 py-1 font-mono text-xs font-bold dark:bg-gray-800">{tk.ticket_code}</span>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                  {t(tk.category === 'payment' ? 'supportPaymentTitle' : tk.category === 'task' ? 'supportTaskTitle' : tk.category === 'account' ? 'supportAccountTitle' : 'supportOtherTitle')}
                </span>
                <span className={'ml-auto rounded-full px-2.5 py-1 text-xs font-bold ' + (tk.status === 'answered' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : tk.status === 'closed' ? 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300' : 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300')}>{t(tk.status === 'answered' ? 'supportStatusAnswered' : tk.status === 'closed' ? 'supportStatusClosed' : 'supportStatusOpen')}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="break-words text-base font-bold text-slate-900 dark:text-white">{tk.subject}</h3>
                  <p className="mt-1 text-xs text-gray-500">@{tk.profiles?.username || 'user'} · {new Date(tk.created_at).toLocaleString()}</p>
                </div>
                <span className="text-xs text-gray-500">{replies.filter((r) => r.ticket_id === tk.id).length} {t('supportReplies')}</span>
              </div>
              <p className="mt-3 line-clamp-2 whitespace-pre-wrap text-sm leading-6 text-gray-600 dark:text-gray-300">{tk.details}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                <Link href={'/support/' + tk.id} className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-800">{t('supportOpenConversation')}</Link>
                {tk.status === 'open' && <button onClick={() => updateTicketStatus(tk.id, 'answered')} className="rounded-lg border border-emerald-300 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:text-emerald-300">{t('supportMarkAnswered')}</button>}
                {tk.status === 'answered' && <button onClick={() => updateTicketStatus(tk.id, 'open')} className="rounded-lg border border-blue-300 px-3 py-2 text-xs font-semibold text-blue-700 dark:border-blue-900 dark:text-blue-300">{t('supportReopenTicket')}</button>}
                {tk.status !== 'closed' && <button onClick={() => closeTicket(tk.id)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-900 dark:text-red-300">{t('supportCloseTicket')}</button>}
                {tk.status === 'closed' && <button onClick={() => updateTicketStatus(tk.id, 'open')} className="rounded-lg border border-blue-300 px-3 py-2 text-xs font-semibold text-blue-700 dark:border-blue-900 dark:text-blue-300">{t('supportReopenTicket')}</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'announcements' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">PLATFORM COMMUNICATIONS</p>
            <h2 className="mt-1 text-xl font-bold">Publish an announcement</h2>
            <p className="mt-1 text-sm text-gray-500">Share service notices and platform updates with every user.</p>
            <form onSubmit={postAnn} className="mt-4 space-y-3">
              <textarea required maxLength={3000} rows={4} placeholder="Write a clear announcement..." value={annText} onChange={(e) => setAnnText(e.target.value)}
                className="w-full rounded-xl border border-gray-300 bg-transparent px-3.5 py-3 text-sm dark:border-gray-700" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-gray-500">{annText.length}/3000</span>
                <button disabled={!annText.trim()} className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">Publish announcement</button>
              </div>
            </form>
          </div>
          <div className="space-y-3">
            {announcements.map((a) => {
              const voteSummary = votes.find((v) => v.announcement_id === a.id);
              const ups = Number(voteSummary?.upvotes || 0);
              const downs = Number(voteSummary?.downvotes || 0);
              return (
                <div key={a.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
                  <p className="whitespace-pre-wrap text-sm leading-6">{a.message}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500 dark:border-gray-800">
                    <span>👍 {ups} · 👎 {downs} · {new Date(a.created_at).toLocaleString()}</span>
                    <span className="flex gap-2">
                      <button type="button" onClick={() => editAnnouncement(a.id, a.message)} className="font-semibold text-blue-700 dark:text-blue-300">Edit</button>
                      <button type="button" onClick={() => deleteAnnouncement(a.id)} className="font-semibold text-rose-600">Delete</button>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

            {tab === 'tasks' && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">TASK MODERATION</p>
            <h2 className="mt-1 text-xl font-bold">Campaigns and worker submissions</h2>
            <p className="mt-1 text-sm text-gray-500">Review proof, approve or reject submissions, and pause or resume campaigns. Admin moderation never triggers a poster refund.</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full bg-blue-50 px-3 py-1.5 text-blue-700 dark:bg-blue-950 dark:text-blue-300">{adminTasks.length} campaigns</span>
              <span className="rounded-full bg-amber-50 px-3 py-1.5 text-amber-700 dark:bg-amber-950 dark:text-amber-300">{adminSubmissions.filter((item) => item.status === 'on_review').length} awaiting review</span>
            </div>
          </div>
          <ProofReview tasks={adminTasks} subs={adminSubmissions} onChanged={load} adminMode />
        </section>
      )}

      {tab === 'referrals' && (
        <section className="space-y-3">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <h2 className="text-lg font-bold">Referral and bonus overview</h2>
            <p className="mt-1 text-sm text-gray-500">Read-only referral activity. Bonus balances cannot be manually edited from this panel.</p>
          </div>
          {referralError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{referralError}</p>}
          {referralRows.length === 0 && !referralError && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-gray-500">No referral activity yet.</p>}
          {referralRows.map((row) => (
            <article key={row.referrer_id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><strong>@{row.username}</strong><p className="mt-1 font-mono text-xs text-gray-500">{row.referral_code}</p></div>
                <div className="flex gap-4 text-right">
                  <div><p className="text-xs text-gray-500">Referrals</p><strong>{row.referred_count}</strong></div>
                  <div><p className="text-xs text-gray-500">Referral bonus</p><strong>{Number(row.referral_bonus || 0).toFixed(2)} USDT</strong></div>
                </div>
              </div>
              {row.last_referral_at && <p className="mt-2 text-xs text-gray-500">Latest referral: {new Date(row.last_referral_at).toLocaleString()}</p>}
            </article>
          ))}
        </section>
      )}

      {tab === 'audit' && (
        <section className="space-y-3">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <h2 className="text-lg font-bold">Administrative audit trail</h2>
            <p className="mt-1 text-sm text-gray-500">Latest 100 administrative changes. Sensitive payment notes and proof content are not stored in audit metadata.</p>
          </div>
          {auditError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{auditError}</p>}
          {auditLogs.length === 0 && !auditError && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-gray-500">No administrative activity recorded yet.</p>}
          {auditLogs.map((entry) => (
            <article key={entry.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{entry.action}</strong>
                <time className="text-xs text-gray-500">{new Date(entry.created_at).toLocaleString()}</time>
              </div>
              <p className="mt-1 text-xs text-gray-500">{entry.entity_type} · {entry.entity_id || '—'} · actor {String(entry.actor_id || 'unknown').slice(0, 8)}</p>
              {entry.metadata && Object.keys(entry.metadata).length > 0 && (
                <pre className="mt-2 overflow-x-auto rounded-lg bg-gray-50 p-2 text-xs dark:bg-gray-800">{JSON.stringify(entry.metadata, null, 2)}</pre>
              )}
            </article>
          ))}
        </section>
      )}

      {tab === 'platform' && (
        <section className="max-w-3xl space-y-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <h2 className="text-lg font-bold">Task category and platform settings</h2>
            <p className="mt-1 text-sm text-gray-500">Choose which built-in campaign categories appear in the worker marketplace and advertiser wizard. “Other” must remain enabled.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {DEFAULT_TASK_CATEGORY_IDS.map((id) => (
                <label key={id} className="flex items-center gap-3 rounded-xl border border-gray-200 p-3 text-sm font-semibold dark:border-gray-700">
                  <input type="checkbox" checked={taskCategories.includes(id)} disabled={id === 'other'}
                    onChange={(event) => setTaskCategories((current) => event.target.checked ? [...current, id] : current.filter((value) => value !== id))}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600" />
                  <span>{TASK_CATEGORY_LABEL_KEYS[id] ? t(TASK_CATEGORY_LABEL_KEYS[id]) : id}</span>
                  {id === 'other' && <span className="ml-auto text-xs text-gray-500">Required</span>}
                </label>
              ))}
            </div>
            {platformMessage && <p role="status" className="mt-3 text-sm font-semibold">{platformMessage}</p>}
            <button type="button" onClick={saveTaskCategories} className="mt-4 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white">Save category settings</button>
          </div>
        </section>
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
