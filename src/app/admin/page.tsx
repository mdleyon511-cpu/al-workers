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

const TAB_GROUPS: { label: string; tabs: Tab[] }[] = [
  { label: 'CONTROL CENTER', tabs: ['overview', 'users'] },
  { label: 'FINANCE', tabs: ['withdrawals', 'funds', 'payments'] },
  { label: 'MARKETPLACE', tabs: ['tasks', 'referrals', 'reports'] },
  { label: 'COMMUNICATION', tabs: ['support', 'announcements'] },
  { label: 'SECURITY & SETTINGS', tabs: ['audit', 'rules', 'platform'] }
];

const TAB_DESCRIPTIONS: Record<Tab, string> = {
  overview: 'Monitor platform performance and jump into important operations.',
  withdrawals: 'Review payout requests, verify references and manage final decisions.',
  funds: 'Review incoming payments and deposit requests before crediting an account.',
  users: 'Find accounts, manage account status and administer trusted sub-admin access.',
  tasks: 'Moderate campaigns and review worker proof submissions.',
  support: 'Manage incoming support tickets and keep user conversations moving.',
  announcements: 'Publish platform updates and manage existing announcements.',
  reports: 'Review user reports and spot repeated moderation concerns.',
  referrals: 'Review referral activity and bonus summaries.',
  audit: 'Review the latest administrative actions and recorded changes.',
  rules: 'Update the platform rules shown to users.',
  payments: 'Manage supported payment methods, recipient numbers and conversion settings.',
  platform: 'Choose which task categories are available across the marketplace.'
};

export default function Admin() {
  const [me, setMe] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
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
  const [withdrawalFilter, setWithdrawalFilter] = useState<'all' | 'pending' | 'complete' | 'rejected'>('pending');
  const [fundFilter, setFundFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('pending');
  const [withdrawalSearch, setWithdrawalSearch] = useState('');
  const [fundSearch, setFundSearch] = useState('');
  const [withdrawalReferences, setWithdrawalReferences] = useState<Record<string, string>>({});
  const [withdrawalReasons, setWithdrawalReasons] = useState<Record<string, string>>({});
  const [fundReviewNotes, setFundReviewNotes] = useState<Record<string, string>>({});
  const [fundReasons, setFundReasons] = useState<Record<string, string>>({});
  const [withdrawalActions, setWithdrawalActions] = useState<Record<string, 'complete' | 'reject' | ''>>({});
  const [fundActions, setFundActions] = useState<Record<string, 'verify' | 'reject' | ''>>({});
  const [financeBusy, setFinanceBusy] = useState<string | null>(null);
  const [financeFeedback, setFinanceFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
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
    if (!ready && firstAllowedTab) setTab(firstAllowedTab.id);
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

  const tabCounts: Partial<Record<Tab, number>> = {
    withdrawals: withdrawals.filter((item) => item.status === 'pending').length,
    funds: funds.filter((item) => item.status === 'pending').length,
    tasks: adminSubmissions.filter((item) => item.status === 'on_review').length,
    support: tickets.filter((item) => item.status === 'open').length,
    reports: reports.length
  };
  const tabGroups = TAB_GROUPS.map((group) => ({
    ...group,
    items: allowedTabs.filter((item) => group.tabs.includes(item.id))
  })).filter((group) => group.items.length > 0);
  const activeTab = allowedTabs.find((item) => item.id === tab) || allowedTabs[0];
  const activeTabTitle = activeTab
    ? activeTab.id === 'payments' ? t('paymentSettings') : activeTab.label.replace(/^\\S+\\s*/, '')
    : t('adminPanel');

  async function refreshAdminData() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await load();
    } catch (error) {
      console.error('[admin] refresh failed:', error);
    } finally {
      setRefreshing(false);
    }
  }

  const supabase = createClient();

  function showFinanceFeedback(type: 'success' | 'error', message: string) {
    setFinanceFeedback({ type, message });
  }

  async function copyFinanceValue(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      showFinanceFeedback('success', 'Copied to clipboard.');
    } catch {
      showFinanceFeedback('error', 'Could not copy this value. Select it and copy manually.');
    }
  }

  async function completeWd(id: string, paymentMethod: string) {
    const reference = (withdrawalReferences[id] || '').trim();
    if (!reference) {
      showFinanceFeedback('error', 'Enter the actual payment reference before completing this request.');
      return;
    }
    if (paymentMethod === 'usdt_bep20' && !/^0x[0-9a-f]{64}$/i.test(reference)) {
      showFinanceFeedback('error', 'USDT on BNB Smart Chain requires the real 0x transaction hash (64 hexadecimal characters). A wallet address is not a transaction hash.');
      return;
    }
    if (paymentMethod !== 'usdt_bep20' && (reference.length < 3 || reference.length > 160)) {
      showFinanceFeedback('error', 'Enter a valid payment reference between 3 and 160 characters.');
      return;
    }
    if (!confirm('Confirm that the payment has already been sent and independently verified. Mark this withdrawal complete?')) return;

    setFinanceBusy('withdrawal:' + id);
    setFinanceFeedback(null);
    try {
      const { error } = await supabase.rpc('admin_complete_withdrawal', {
        p_id: id,
        p_payment_reference: reference
      });
      if (error) throw error;
      setWithdrawalReferences((items) => ({ ...items, [id]: '' }));
      setWithdrawalActions((items) => ({ ...items, [id]: '' }));
      showFinanceFeedback('success', 'Withdrawal marked complete. The request history has been refreshed.');
      await load();
    } catch (error: any) {
      console.error('[admin] complete withdrawal failed:', error);
      showFinanceFeedback('error', error?.message || 'Could not complete this withdrawal. Please review the reference and try again.');
    } finally {
      setFinanceBusy(null);
    }
  }

  async function rejectWd(id: string) {
    const reason = (withdrawalReasons[id] || '').trim();
    if (reason.length < 3 || reason.length > 500) {
      showFinanceFeedback('error', 'Enter a rejection reason between 3 and 500 characters.');
      return;
    }
    if (!confirm('Reject this withdrawal? The existing financial RPC will refund the reserved amount to the worker balance.')) return;

    setFinanceBusy('withdrawal:' + id);
    setFinanceFeedback(null);
    try {
      const { error } = await supabase.rpc('admin_reject_withdrawal', { p_id: id, p_reason: reason });
      if (error) throw error;
      setWithdrawalReasons((items) => ({ ...items, [id]: '' }));
      setWithdrawalActions((items) => ({ ...items, [id]: '' }));
      notifyBalanceChanged();
      showFinanceFeedback('success', 'Withdrawal rejected and the existing refund flow completed.');
      await load();
    } catch (error: any) {
      console.error('[admin] reject withdrawal failed:', error);
      showFinanceFeedback('error', error?.message || 'Could not reject this withdrawal.');
    } finally {
      setFinanceBusy(null);
    }
  }

  async function verifyFund(id: string) {
    const reviewNote = (fundReviewNotes[id] || '').trim();
    if (reviewNote.length < 3 || reviewNote.length > 500) {
      showFinanceFeedback('error', 'Enter a manual verification note between 3 and 500 characters.');
      return;
    }
    if (!confirm('I have independently checked the payment, transaction reference and amount. Credit this deposit once? This is a manual review, not automatic blockchain verification.')) return;

    setFinanceBusy('fund:' + id);
    setFinanceFeedback(null);
    try {
      const { error } = await supabase.rpc('admin_verify_add_fund', { p_id: id, p_review_note: reviewNote });
      if (error) throw error;
      setFundReviewNotes((items) => ({ ...items, [id]: '' }));
      setFundActions((items) => ({ ...items, [id]: '' }));
      notifyBalanceChanged();
      showFinanceFeedback('success', 'Deposit verified and credited. The request list has been refreshed.');
      await load();
    } catch (error: any) {
      console.error('[admin] verify deposit failed:', error);
      showFinanceFeedback('error', error?.message || 'Could not verify this deposit.');
    } finally {
      setFinanceBusy(null);
    }
  }

  async function rejectFund(id: string) {
    const reason = (fundReasons[id] || '').trim();
    if (reason.length < 3 || reason.length > 500) {
      showFinanceFeedback('error', 'Enter a rejection reason between 3 and 500 characters.');
      return;
    }
    if (!confirm('Reject this deposit request? No balance will be credited.')) return;

    setFinanceBusy('fund:' + id);
    setFinanceFeedback(null);
    try {
      const { error } = await supabase.rpc('admin_reject_add_fund', { p_id: id, p_reason: reason });
      if (error) throw error;
      setFundReasons((items) => ({ ...items, [id]: '' }));
      setFundActions((items) => ({ ...items, [id]: '' }));
      showFinanceFeedback('success', 'Deposit request rejected.');
      await load();
    } catch (error: any) {
      console.error('[admin] reject deposit failed:', error);
      showFinanceFeedback('error', error?.message || 'Could not reject this deposit request.');
    } finally {
      setFinanceBusy(null);
    }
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

  const visibleWithdrawals = withdrawals.filter((item) => {
    const query = withdrawalSearch.trim().toLowerCase();
    const statusMatch = withdrawalFilter === 'all' || item.status === withdrawalFilter;
    const haystack = [item.profiles?.username, item.payment_method, item.address, item.receiver_phone, item.payment_reference, item.reason].filter(Boolean).join(' ').toLowerCase();
    return statusMatch && (!query || haystack.includes(query));
  });

  const visibleFunds = funds.filter((item) => {
    const query = fundSearch.trim().toLowerCase();
    const statusMatch = fundFilter === 'all' || item.status === fundFilter;
    const haystack = [item.profiles?.username, item.payment_method, item.tx_hash, item.sender_phone, item.sender_address, item.review_reason].filter(Boolean).join(' ').toLowerCase();
    return statusMatch && (!query || haystack.includes(query));
  });

  return (
    <div className="al-admin-page space-y-6">
      <header className="al-admin-hero">
        <div className="al-admin-hero-copy">
          <p className="al-admin-eyebrow">AL WORKERS · OPERATIONS</p>
          <h1>{t('adminPanel')}</h1>
          <p className="al-admin-hero-description">
            Your central workspace for managing people, payments, marketplace activity and platform settings.
          </p>
          <div className="al-admin-hero-meta">
            <span className="al-admin-role"><span className="al-admin-role-dot" />{me?.isSuper ? 'SUPER ADMIN' : 'SUB-ADMIN'}</span>
            <span className="al-admin-meta-divider" />
            <span>{allowedTabs.length} sections available</span>
          </div>
        </div>
        <div className="al-admin-hero-actions">
          <div className="al-admin-live-card">
            <span className="al-admin-live-indicator" />
            <span><strong>Control center</strong><small>Workspace ready</small></span>
          </div>
          <button type="button" onClick={() => void refreshAdminData()} disabled={refreshing}
            className="al-admin-refresh-button">
            <svg className={refreshing ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M20 7v5h-5M4 17v-5h5M5.6 9a7 7 0 0111.9-2L20 12M4 12l2.5 5a7 7 0 0011.9-2" />
            </svg>
            {refreshing ? 'Refreshing…' : 'Refresh data'}
          </button>
        </div>
        <div className="al-admin-hero-orb al-admin-hero-orb-one" />
        <div className="al-admin-hero-orb al-admin-hero-orb-two" />
      </header>

      <div className="al-admin-layout">
        <aside className="al-admin-nav">
          <div className="al-admin-nav-heading">
            <span>WORKSPACE MENU</span>
            <span className="al-admin-nav-count">{allowedTabs.length}</span>
          </div>
          <nav aria-label="Admin sections" className="al-admin-nav-groups">
            {tabGroups.map((group) => (
              <div key={group.label} className="al-admin-nav-group">
                <p className="al-admin-nav-group-title">{group.label}</p>
                {group.items.map((item) => {
                  const icon = item.label.split(' ')[0];
                  const label = item.id === 'payments' ? t('paymentSettings') : item.label.replace(/^\\S+\\s*/, '');
                  const count = tabCounts[item.id] || 0;
                  return (
                    <button key={item.id} type="button" onClick={() => setTab(item.id)}
                      aria-current={tab === item.id ? 'page' : undefined}
                      className={'al-admin-nav-item' + (tab === item.id ? ' al-admin-nav-item-active' : '')}>
                      <span className="al-admin-nav-icon" aria-hidden="true">{icon}</span>
                      <span className="al-admin-nav-label">{label}</span>
                      {count > 0 && <span className="al-admin-nav-badge">{count > 99 ? '99+' : count}</span>}
                      {tab === item.id && <span className="al-admin-nav-active-mark" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="al-admin-nav-footer">
            <span className="al-admin-nav-footer-icon">✦</span>
            <span><strong>AL Workers Admin</strong><small>Manage with care</small></span>
          </div>
        </aside>

        <main className="al-admin-main">
          <div className="al-admin-section-head">
            <div className="min-w-0">
              <p className="al-admin-section-kicker">ADMIN WORKSPACE <span>/</span> {activeTabTitle}</p>
              <h2>{activeTabTitle}</h2>
              <p>{TAB_DESCRIPTIONS[tab]}</p>
            </div>
            <span className="al-admin-section-status"><span /> Active section</span>
          </div>

          <div className="al-admin-content">
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="al-admin-stats-grid">
            {[
              { key: 'users', icon: '👥', label: t('users'), value: overview.users ?? 0, detail: 'Registered accounts', tab: 'users' as Tab, tone: 'blue' },
              { key: 'tasks', icon: '🧩', label: 'Marketplace tasks', value: overview.tasks ?? 0, detail: 'Published campaigns', tab: 'tasks' as Tab, tone: 'cyan' },
              { key: 'withdrawn', icon: '↗', label: 'Completed withdrawals', value: '

      {tab === 'withdrawals' && (
        <section className="space-y-5">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-cyan-900 p-5 text-white shadow-xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">Finance operations</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Withdrawal management</h2>
                <p className="mt-2 text-sm leading-6 text-blue-100/80">Review payout destinations, verify completed transfers and handle refunds with a recorded reason.</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
                <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-100/80">Total requests</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums">{withdrawals.length}</p>
              </div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { label: 'Pending', count: withdrawals.filter((item) => item.status === 'pending').length, tone: 'text-amber-200' },
                { label: 'Completed', count: withdrawals.filter((item) => item.status === 'complete').length, tone: 'text-emerald-200' },
                { label: 'Rejected', count: withdrawals.filter((item) => item.status === 'rejected').length, tone: 'text-rose-200' }
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.07] p-3">
                  <p className="text-[10px] font-semibold text-blue-100/70">{item.label}</p>
                  <p className={'mt-1 text-2xl font-extrabold tabular-nums ' + item.tone}>{item.count}</p>
                </div>
              ))}
            </div>
          </div>

          {financeFeedback && (
            <div role="status" className={'rounded-2xl border p-3 text-sm font-semibold ' + (financeFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200')}>
              {financeFeedback.message}
            </div>
          )}

          <div className="al-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div><h3 className="text-sm font-extrabold">Payout queue</h3><p className="mt-1 text-xs text-[var(--al-muted)]">Search by worker, network, receiver or payment reference.</p></div>
              <input value={withdrawalSearch} onChange={(event) => setWithdrawalSearch(event.target.value)} placeholder="Search withdrawals..." aria-label="Search withdrawals" className="al-field min-h-10 w-full sm:max-w-xs" />
            </div>
            <div className="flex flex-wrap gap-2">
              {(['pending', 'complete', 'rejected', 'all'] as const).map((status) => (
                <button key={status} type="button" onClick={() => setWithdrawalFilter(status)} aria-pressed={withdrawalFilter === status}
                  className={'rounded-full px-3 py-2 text-xs font-bold capitalize transition ' + (withdrawalFilter === status ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)] hover:text-[var(--al-text)]')}>
                  {status === 'complete' ? 'Completed' : status === 'all' ? 'All requests' : status}
                  <span className="ml-1.5 opacity-70">{status === 'all' ? withdrawals.length : withdrawals.filter((item) => item.status === status).length}</span>
                </button>
              ))}
            </div>
          </div>

          {visibleWithdrawals.length === 0 ? (
            <div className="al-card px-5 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--al-surface-soft)] text-xl">💸</div>
              <h3 className="mt-3 text-sm font-extrabold">{withdrawals.length ? 'No matching withdrawals' : 'No withdrawal requests yet'}</h3>
              <p className="mt-1 text-xs text-[var(--al-muted)]">{withdrawals.length ? 'Try another status or search term.' : 'New worker payout requests will appear here.'}</p>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleWithdrawals.map((item) => {
                const isUsdt = item.payment_method === 'usdt_bep20';
                const destination = isUsdt ? item.address : (item.receiver_phone || item.address);
                const action = withdrawalActions[item.id] || '';
                const busy = financeBusy === 'withdrawal:' + item.id;
                const statusClass = item.status === 'complete' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : item.status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200';
                return (
                  <article key={item.id} className="al-card min-w-0 overflow-hidden">
                    <div className="border-b border-[var(--al-border)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Worker</p><h3 className="mt-1 truncate text-base font-extrabold">@{item.profiles?.username || 'Unknown worker'}</h3><p className="mt-1 text-[10px] text-[var(--al-muted)]">{new Date(item.created_at).toLocaleString()}</p></div>
                        <span className={'shrink-0 rounded-full px-3 py-1.5 text-[10px] font-extrabold capitalize ' + statusClass}>{item.status === 'complete' ? 'Completed' : item.status}</span>
                      </div>
                      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                        <div><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Requested amount</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--al-text)]">{'$' + Number(item.amount || 0).toFixed(2)} <span className="text-xs text-[var(--al-muted)]">USDT</span></p>{Number(item.bdt_amount) > 0 && <p className="mt-1 text-xs font-semibold text-[var(--al-muted)]">৳{Number(item.bdt_amount).toFixed(2)} BDT</p>}</div>
                        <span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-3 py-2 text-xs font-bold text-[var(--al-text)]">{isUsdt ? 'USDT · BEP-20' : item.payment_method === 'bkash' ? 'bKash' : 'Nagad'}</span>
                      </div>
                    </div>
                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3">
                        <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{isUsdt ? 'Destination wallet address' : 'Receiver number'}</p><button type="button" onClick={() => void copyFinanceValue(destination || '')} disabled={!destination} className="text-[10px] font-extrabold text-blue-600 hover:underline disabled:opacity-40 dark:text-blue-400">Copy</button></div>
                        <p className="mt-2 break-all font-mono text-xs font-semibold leading-5 text-[var(--al-text)]">{destination || 'Not provided'}</p>
                        {isUsdt && <p className="mt-2 text-[10px] leading-5 text-[var(--al-muted)]">Network: USDT on BNB Smart Chain (BEP-20). Check the full destination and network before payout.</p>}
                      </div>
                      {item.payment_reference && <p className="text-xs"><span className="text-[var(--al-muted)]">Payment reference: </span><span className="break-all font-mono font-semibold">{item.payment_reference}</span></p>}
                      {item.reason && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"><strong>Rejection reason:</strong> {item.reason}</div>}

                      {item.status === 'pending' ? (
                        <div className="space-y-3 border-t border-[var(--al-border)] pt-3">
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => { setFinanceFeedback(null); setWithdrawalActions((items) => ({ ...items, [item.id]: action === 'complete' ? '' : 'complete' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'complete' ? 'bg-emerald-700 text-white' : 'border border-emerald-300 text-emerald-700 dark:border-emerald-900 dark:text-emerald-300')}>Mark complete</button>
                            <button type="button" onClick={() => { setFinanceFeedback(null); setWithdrawalActions((items) => ({ ...items, [item.id]: action === 'reject' ? '' : 'reject' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'reject' ? 'bg-rose-700 text-white' : 'border border-rose-300 text-rose-700 dark:border-rose-900 dark:text-rose-300')}>Reject &amp; refund</button>
                          </div>
                          {action === 'complete' && (
                            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/25">
                              <label className="block space-y-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200"><span>{isUsdt ? 'Actual BNB Smart Chain transaction hash' : 'Actual transfer / payment reference'}</span>
                                <input value={withdrawalReferences[item.id] || ''} onChange={(event) => setWithdrawalReferences((values) => ({ ...values, [item.id]: event.target.value }))} placeholder={isUsdt ? '0x + 64 hexadecimal characters' : 'Enter the confirmed payment reference'} spellCheck={false} autoComplete="off" className="al-field min-h-10 w-full font-mono text-xs text-[var(--al-text)]" />
                              </label>
                              <p className="text-[10px] leading-5 text-emerald-800 dark:text-emerald-300">{isUsdt ? 'A wallet address is not a transaction hash. Complete only after the USDT transfer has actually been sent and verified on BNB Smart Chain.' : 'Enter the real transfer reference after the mobile payment has been sent and verified.'}</p>
                              <button type="button" onClick={() => void completeWd(item.id, item.payment_method)} disabled={busy || !(withdrawalReferences[item.id] || '').trim()} className="min-h-10 w-full rounded-lg bg-emerald-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing...' : 'Confirm payment & complete'}</button>
                            </div>
                          )}
                          {action === 'reject' && (
                            <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/25">
                              <label className="block space-y-1.5 text-xs font-bold text-rose-900 dark:text-rose-200"><span>Reason for rejection</span>
                                <textarea rows={3} maxLength={500} value={withdrawalReasons[item.id] || ''} onChange={(event) => setWithdrawalReasons((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Explain why this request is being rejected..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" />
                              </label>
                              <p className="text-[10px] leading-5 text-rose-800 dark:text-rose-300">The secure RPC refunds the reserved amount to the worker balance and records the refund in the ledger.</p>
                              <button type="button" onClick={() => void rejectWd(item.id)} disabled={busy || (withdrawalReasons[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-rose-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing refund...' : 'Confirm rejection & refund'}</button>
                            </div>
                          )}
                        </div>
                      ) : <div className="border-t border-[var(--al-border)] pt-3 text-[10px] text-[var(--al-muted)]">This request is final. Its destination and payment history remain unchanged.</div>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'funds' && (
        <section className="space-y-5">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-blue-950 to-cyan-900 p-5 text-white shadow-xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl"><p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">Finance operations</p><h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Deposit review</h2><p className="mt-2 text-sm leading-6 text-blue-100/80">Review incoming payment evidence manually. A deposit is credited only after an authorized verification.</p></div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur"><p className="text-[10px] font-bold uppercase tracking-wider text-cyan-100/80">Total requests</p><p className="mt-1 text-3xl font-extrabold tabular-nums">{funds.length}</p></div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { label: 'Pending', count: funds.filter((item) => item.status === 'pending').length, tone: 'text-amber-200' },
                { label: 'Verified', count: funds.filter((item) => item.status === 'verified').length, tone: 'text-emerald-200' },
                { label: 'Rejected', count: funds.filter((item) => item.status === 'rejected').length, tone: 'text-rose-200' }
              ].map((item) => <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.07] p-3"><p className="text-[10px] font-semibold text-blue-100/70">{item.label}</p><p className={'mt-1 text-2xl font-extrabold tabular-nums ' + item.tone}>{item.count}</p></div>)}
            </div>
          </div>

          {financeFeedback && <div role="status" className={'rounded-2xl border p-3 text-sm font-semibold ' + (financeFeedback.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200')}>{financeFeedback.message}</div>}

          <div className="al-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-extrabold">Deposit queue</h3><p className="mt-1 text-xs text-[var(--al-muted)]">Search by worker, payment method or transaction reference.</p></div><input value={fundSearch} onChange={(event) => setFundSearch(event.target.value)} placeholder="Search deposits..." aria-label="Search deposits" className="al-field min-h-10 w-full sm:max-w-xs" /></div>
            <div className="flex flex-wrap gap-2">
              {(['pending', 'verified', 'rejected', 'all'] as const).map((status) => <button key={status} type="button" onClick={() => setFundFilter(status)} aria-pressed={fundFilter === status} className={'rounded-full px-3 py-2 text-xs font-bold capitalize transition ' + (fundFilter === status ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)] hover:text-[var(--al-text)]')}>{status === 'all' ? 'All requests' : status}<span className="ml-1.5 opacity-70">{status === 'all' ? funds.length : funds.filter((item) => item.status === status).length}</span></button>)}
            </div>
          </div>

          {visibleFunds.length === 0 ? (
            <div className="al-card px-5 py-12 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--al-surface-soft)] text-xl">➕</div><h3 className="mt-3 text-sm font-extrabold">{funds.length ? 'No matching deposits' : 'No deposit requests yet'}</h3><p className="mt-1 text-xs text-[var(--al-muted)]">{funds.length ? 'Try another status or search term.' : 'Incoming funding requests will appear here.'}</p></div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleFunds.map((item) => {
                const isUsdt = item.payment_method === 'usdt_bep20';
                const action = fundActions[item.id] || '';
                const busy = financeBusy === 'fund:' + item.id;
                const statusClass = item.status === 'verified' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : item.status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200';
                return (
                  <article key={item.id} className="al-card min-w-0 overflow-hidden">
                    <div className="border-b border-[var(--al-border)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Worker</p><h3 className="mt-1 truncate text-base font-extrabold">@{item.profiles?.username || 'Unknown worker'}</h3><p className="mt-1 text-[10px] text-[var(--al-muted)]">{new Date(item.created_at).toLocaleString()}</p></div><span className={'shrink-0 rounded-full px-3 py-1.5 text-[10px] font-extrabold capitalize ' + statusClass}>{item.status}</span></div>
                      <div className="mt-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Deposit amount</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--al-text)]">{'$' + Number(item.amount || 0).toFixed(2)} <span className="text-xs text-[var(--al-muted)]">USDT</span></p>{Number(item.bdt_amount) > 0 && <p className="mt-1 text-xs font-semibold text-[var(--al-muted)]">৳{Number(item.bdt_amount).toFixed(2)} BDT</p>}</div><span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-3 py-2 text-xs font-bold text-[var(--al-text)]">{isUsdt ? 'USDT · BEP-20' : item.payment_method === 'bkash' ? 'bKash' : 'Nagad'}</span></div>
                    </div>
                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">Transaction reference</p><div className="mt-2 flex items-start justify-between gap-2"><p className="min-w-0 break-all font-mono text-xs font-semibold leading-5 text-[var(--al-text)]">{item.tx_hash || 'Not provided'}</p>{item.tx_hash && <button type="button" onClick={() => void copyFinanceValue(item.tx_hash)} className="shrink-0 text-[10px] font-extrabold text-blue-600 hover:underline dark:text-blue-400">Copy</button>}</div>{isUsdt && <p className="mt-2 text-[10px] leading-5 text-[var(--al-muted)]">Manually verify the transaction on the correct BNB Smart Chain network before crediting this deposit.</p>}</div>
                      {(item.sender_phone || item.sender_address) && <div className="text-xs"><span className="text-[var(--al-muted)]">Sender: </span><span className="break-all font-mono font-semibold">{item.sender_phone || item.sender_address}</span></div>}
                      {item.review_reason && <div className="rounded-xl bg-[var(--al-surface-soft)] p-3 text-xs"><strong>Review note:</strong> {item.review_reason}</div>}
                      {item.status === 'pending' ? (
                        <div className="space-y-3 border-t border-[var(--al-border)] pt-3">
                          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setFinanceFeedback(null); setFundActions((items) => ({ ...items, [item.id]: action === 'verify' ? '' : 'verify' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'verify' ? 'bg-emerald-700 text-white' : 'border border-emerald-300 text-emerald-700 dark:border-emerald-900 dark:text-emerald-300')}>Verify deposit</button><button type="button" onClick={() => { setFinanceFeedback(null); setFundActions((items) => ({ ...items, [item.id]: action === 'reject' ? '' : 'reject' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'reject' ? 'bg-rose-700 text-white' : 'border border-rose-300 text-rose-700 dark:border-rose-900 dark:text-rose-300')}>Reject request</button></div>
                          {action === 'verify' && <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/25"><label className="block space-y-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200"><span>Manual verification note</span><textarea rows={3} maxLength={500} value={fundReviewNotes[item.id] || ''} onChange={(event) => setFundReviewNotes((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Record the transaction, amount and payment details you checked..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" /></label><p className="text-[10px] leading-5 text-emerald-800 dark:text-emerald-300">Verification is manual. This action credits the requested amount once through the existing secure RPC.</p><button type="button" onClick={() => void verifyFund(item.id)} disabled={busy || (fundReviewNotes[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-emerald-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Verifying...' : 'Confirm verification & credit'}</button></div>}
                          {action === 'reject' && <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/25"><label className="block space-y-1.5 text-xs font-bold text-rose-900 dark:text-rose-200"><span>Reason for rejection</span><textarea rows={3} maxLength={500} value={fundReasons[item.id] || ''} onChange={(event) => setFundReasons((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Explain why the deposit request is being rejected..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" /></label><button type="button" onClick={() => void rejectFund(item.id)} disabled={busy || (fundReasons[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-rose-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing...' : 'Confirm rejection'}</button></div>}
                        </div>
                      ) : <div className="border-t border-[var(--al-border)] pt-3 text-[10px] text-[var(--al-muted)]">This deposit decision is final.</div>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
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
        <form onSubmit={saveRules} className="al-admin-panel max-w-4xl space-y-4 p-5 sm:p-6">
          <div>
            <p className="al-admin-panel-kicker">POLICY & GUIDANCE</p>
            <h3 className="mt-1 text-lg font-extrabold">Platform rules</h3>
            <p className="mt-1 text-sm text-[var(--al-muted)]">Edit the rules shown to workers and advertisers. Changes are saved to the existing platform settings.</p>
          </div>
          <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={12}
            className="w-full rounded-xl border border-gray-300 bg-transparent px-3 py-3 text-sm leading-6 dark:border-gray-700" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[var(--al-muted)]">Review your changes before saving.</span>
            <button className="al-control al-control-primary min-h-10 rounded-xl px-5 font-bold">{t('save')}</button>
          </div>
        </form>
      )}
          </div>
        </main>
      </div>
    </div>
  );
}
 + Number(overview.withdrawn || 0).toFixed(2), detail: 'Total paid out', tab: 'withdrawals' as Tab, tone: 'green' },
              { key: 'pending', icon: '◷', label: 'Pending withdrawals', value: overview.pendingWd ?? 0, detail: 'Awaiting admin review', tab: 'withdrawals' as Tab, tone: 'amber' },
              { key: 'funds', icon: '＋', label: t('addFund'), value: '

      {tab === 'withdrawals' && (
        <section className="space-y-5">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-cyan-900 p-5 text-white shadow-xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">Finance operations</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Withdrawal management</h2>
                <p className="mt-2 text-sm leading-6 text-blue-100/80">Review payout destinations, verify completed transfers and handle refunds with a recorded reason.</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
                <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-100/80">Total requests</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums">{withdrawals.length}</p>
              </div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { label: 'Pending', count: withdrawals.filter((item) => item.status === 'pending').length, tone: 'text-amber-200' },
                { label: 'Completed', count: withdrawals.filter((item) => item.status === 'complete').length, tone: 'text-emerald-200' },
                { label: 'Rejected', count: withdrawals.filter((item) => item.status === 'rejected').length, tone: 'text-rose-200' }
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.07] p-3">
                  <p className="text-[10px] font-semibold text-blue-100/70">{item.label}</p>
                  <p className={'mt-1 text-2xl font-extrabold tabular-nums ' + item.tone}>{item.count}</p>
                </div>
              ))}
            </div>
          </div>

          {financeFeedback && (
            <div role="status" className={'rounded-2xl border p-3 text-sm font-semibold ' + (financeFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200')}>
              {financeFeedback.message}
            </div>
          )}

          <div className="al-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div><h3 className="text-sm font-extrabold">Payout queue</h3><p className="mt-1 text-xs text-[var(--al-muted)]">Search by worker, network, receiver or payment reference.</p></div>
              <input value={withdrawalSearch} onChange={(event) => setWithdrawalSearch(event.target.value)} placeholder="Search withdrawals..." aria-label="Search withdrawals" className="al-field min-h-10 w-full sm:max-w-xs" />
            </div>
            <div className="flex flex-wrap gap-2">
              {(['pending', 'complete', 'rejected', 'all'] as const).map((status) => (
                <button key={status} type="button" onClick={() => setWithdrawalFilter(status)} aria-pressed={withdrawalFilter === status}
                  className={'rounded-full px-3 py-2 text-xs font-bold capitalize transition ' + (withdrawalFilter === status ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)] hover:text-[var(--al-text)]')}>
                  {status === 'complete' ? 'Completed' : status === 'all' ? 'All requests' : status}
                  <span className="ml-1.5 opacity-70">{status === 'all' ? withdrawals.length : withdrawals.filter((item) => item.status === status).length}</span>
                </button>
              ))}
            </div>
          </div>

          {visibleWithdrawals.length === 0 ? (
            <div className="al-card px-5 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--al-surface-soft)] text-xl">💸</div>
              <h3 className="mt-3 text-sm font-extrabold">{withdrawals.length ? 'No matching withdrawals' : 'No withdrawal requests yet'}</h3>
              <p className="mt-1 text-xs text-[var(--al-muted)]">{withdrawals.length ? 'Try another status or search term.' : 'New worker payout requests will appear here.'}</p>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleWithdrawals.map((item) => {
                const isUsdt = item.payment_method === 'usdt_bep20';
                const destination = isUsdt ? item.address : (item.receiver_phone || item.address);
                const action = withdrawalActions[item.id] || '';
                const busy = financeBusy === 'withdrawal:' + item.id;
                const statusClass = item.status === 'complete' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : item.status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200';
                return (
                  <article key={item.id} className="al-card min-w-0 overflow-hidden">
                    <div className="border-b border-[var(--al-border)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Worker</p><h3 className="mt-1 truncate text-base font-extrabold">@{item.profiles?.username || 'Unknown worker'}</h3><p className="mt-1 text-[10px] text-[var(--al-muted)]">{new Date(item.created_at).toLocaleString()}</p></div>
                        <span className={'shrink-0 rounded-full px-3 py-1.5 text-[10px] font-extrabold capitalize ' + statusClass}>{item.status === 'complete' ? 'Completed' : item.status}</span>
                      </div>
                      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                        <div><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Requested amount</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--al-text)]">{'$' + Number(item.amount || 0).toFixed(2)} <span className="text-xs text-[var(--al-muted)]">USDT</span></p>{Number(item.bdt_amount) > 0 && <p className="mt-1 text-xs font-semibold text-[var(--al-muted)]">৳{Number(item.bdt_amount).toFixed(2)} BDT</p>}</div>
                        <span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-3 py-2 text-xs font-bold text-[var(--al-text)]">{isUsdt ? 'USDT · BEP-20' : item.payment_method === 'bkash' ? 'bKash' : 'Nagad'}</span>
                      </div>
                    </div>
                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3">
                        <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{isUsdt ? 'Destination wallet address' : 'Receiver number'}</p><button type="button" onClick={() => void copyFinanceValue(destination || '')} disabled={!destination} className="text-[10px] font-extrabold text-blue-600 hover:underline disabled:opacity-40 dark:text-blue-400">Copy</button></div>
                        <p className="mt-2 break-all font-mono text-xs font-semibold leading-5 text-[var(--al-text)]">{destination || 'Not provided'}</p>
                        {isUsdt && <p className="mt-2 text-[10px] leading-5 text-[var(--al-muted)]">Network: USDT on BNB Smart Chain (BEP-20). Check the full destination and network before payout.</p>}
                      </div>
                      {item.payment_reference && <p className="text-xs"><span className="text-[var(--al-muted)]">Payment reference: </span><span className="break-all font-mono font-semibold">{item.payment_reference}</span></p>}
                      {item.reason && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"><strong>Rejection reason:</strong> {item.reason}</div>}

                      {item.status === 'pending' ? (
                        <div className="space-y-3 border-t border-[var(--al-border)] pt-3">
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => { setFinanceFeedback(null); setWithdrawalActions((items) => ({ ...items, [item.id]: action === 'complete' ? '' : 'complete' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'complete' ? 'bg-emerald-700 text-white' : 'border border-emerald-300 text-emerald-700 dark:border-emerald-900 dark:text-emerald-300')}>Mark complete</button>
                            <button type="button" onClick={() => { setFinanceFeedback(null); setWithdrawalActions((items) => ({ ...items, [item.id]: action === 'reject' ? '' : 'reject' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'reject' ? 'bg-rose-700 text-white' : 'border border-rose-300 text-rose-700 dark:border-rose-900 dark:text-rose-300')}>Reject &amp; refund</button>
                          </div>
                          {action === 'complete' && (
                            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/25">
                              <label className="block space-y-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200"><span>{isUsdt ? 'Actual BNB Smart Chain transaction hash' : 'Actual transfer / payment reference'}</span>
                                <input value={withdrawalReferences[item.id] || ''} onChange={(event) => setWithdrawalReferences((values) => ({ ...values, [item.id]: event.target.value }))} placeholder={isUsdt ? '0x + 64 hexadecimal characters' : 'Enter the confirmed payment reference'} spellCheck={false} autoComplete="off" className="al-field min-h-10 w-full font-mono text-xs text-[var(--al-text)]" />
                              </label>
                              <p className="text-[10px] leading-5 text-emerald-800 dark:text-emerald-300">{isUsdt ? 'A wallet address is not a transaction hash. Complete only after the USDT transfer has actually been sent and verified on BNB Smart Chain.' : 'Enter the real transfer reference after the mobile payment has been sent and verified.'}</p>
                              <button type="button" onClick={() => void completeWd(item.id, item.payment_method)} disabled={busy || !(withdrawalReferences[item.id] || '').trim()} className="min-h-10 w-full rounded-lg bg-emerald-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing...' : 'Confirm payment & complete'}</button>
                            </div>
                          )}
                          {action === 'reject' && (
                            <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/25">
                              <label className="block space-y-1.5 text-xs font-bold text-rose-900 dark:text-rose-200"><span>Reason for rejection</span>
                                <textarea rows={3} maxLength={500} value={withdrawalReasons[item.id] || ''} onChange={(event) => setWithdrawalReasons((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Explain why this request is being rejected..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" />
                              </label>
                              <p className="text-[10px] leading-5 text-rose-800 dark:text-rose-300">The secure RPC refunds the reserved amount to the worker balance and records the refund in the ledger.</p>
                              <button type="button" onClick={() => void rejectWd(item.id)} disabled={busy || (withdrawalReasons[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-rose-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing refund...' : 'Confirm rejection & refund'}</button>
                            </div>
                          )}
                        </div>
                      ) : <div className="border-t border-[var(--al-border)] pt-3 text-[10px] text-[var(--al-muted)]">This request is final. Its destination and payment history remain unchanged.</div>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'funds' && (
        <section className="space-y-5">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-blue-950 to-cyan-900 p-5 text-white shadow-xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl"><p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">Finance operations</p><h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Deposit review</h2><p className="mt-2 text-sm leading-6 text-blue-100/80">Review incoming payment evidence manually. A deposit is credited only after an authorized verification.</p></div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur"><p className="text-[10px] font-bold uppercase tracking-wider text-cyan-100/80">Total requests</p><p className="mt-1 text-3xl font-extrabold tabular-nums">{funds.length}</p></div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { label: 'Pending', count: funds.filter((item) => item.status === 'pending').length, tone: 'text-amber-200' },
                { label: 'Verified', count: funds.filter((item) => item.status === 'verified').length, tone: 'text-emerald-200' },
                { label: 'Rejected', count: funds.filter((item) => item.status === 'rejected').length, tone: 'text-rose-200' }
              ].map((item) => <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.07] p-3"><p className="text-[10px] font-semibold text-blue-100/70">{item.label}</p><p className={'mt-1 text-2xl font-extrabold tabular-nums ' + item.tone}>{item.count}</p></div>)}
            </div>
          </div>

          {financeFeedback && <div role="status" className={'rounded-2xl border p-3 text-sm font-semibold ' + (financeFeedback.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200')}>{financeFeedback.message}</div>}

          <div className="al-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-extrabold">Deposit queue</h3><p className="mt-1 text-xs text-[var(--al-muted)]">Search by worker, payment method or transaction reference.</p></div><input value={fundSearch} onChange={(event) => setFundSearch(event.target.value)} placeholder="Search deposits..." aria-label="Search deposits" className="al-field min-h-10 w-full sm:max-w-xs" /></div>
            <div className="flex flex-wrap gap-2">
              {(['pending', 'verified', 'rejected', 'all'] as const).map((status) => <button key={status} type="button" onClick={() => setFundFilter(status)} aria-pressed={fundFilter === status} className={'rounded-full px-3 py-2 text-xs font-bold capitalize transition ' + (fundFilter === status ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)] hover:text-[var(--al-text)]')}>{status === 'all' ? 'All requests' : status}<span className="ml-1.5 opacity-70">{status === 'all' ? funds.length : funds.filter((item) => item.status === status).length}</span></button>)}
            </div>
          </div>

          {visibleFunds.length === 0 ? (
            <div className="al-card px-5 py-12 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--al-surface-soft)] text-xl">➕</div><h3 className="mt-3 text-sm font-extrabold">{funds.length ? 'No matching deposits' : 'No deposit requests yet'}</h3><p className="mt-1 text-xs text-[var(--al-muted)]">{funds.length ? 'Try another status or search term.' : 'Incoming funding requests will appear here.'}</p></div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleFunds.map((item) => {
                const isUsdt = item.payment_method === 'usdt_bep20';
                const action = fundActions[item.id] || '';
                const busy = financeBusy === 'fund:' + item.id;
                const statusClass = item.status === 'verified' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : item.status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200';
                return (
                  <article key={item.id} className="al-card min-w-0 overflow-hidden">
                    <div className="border-b border-[var(--al-border)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Worker</p><h3 className="mt-1 truncate text-base font-extrabold">@{item.profiles?.username || 'Unknown worker'}</h3><p className="mt-1 text-[10px] text-[var(--al-muted)]">{new Date(item.created_at).toLocaleString()}</p></div><span className={'shrink-0 rounded-full px-3 py-1.5 text-[10px] font-extrabold capitalize ' + statusClass}>{item.status}</span></div>
                      <div className="mt-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Deposit amount</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--al-text)]">{'$' + Number(item.amount || 0).toFixed(2)} <span className="text-xs text-[var(--al-muted)]">USDT</span></p>{Number(item.bdt_amount) > 0 && <p className="mt-1 text-xs font-semibold text-[var(--al-muted)]">৳{Number(item.bdt_amount).toFixed(2)} BDT</p>}</div><span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-3 py-2 text-xs font-bold text-[var(--al-text)]">{isUsdt ? 'USDT · BEP-20' : item.payment_method === 'bkash' ? 'bKash' : 'Nagad'}</span></div>
                    </div>
                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">Transaction reference</p><div className="mt-2 flex items-start justify-between gap-2"><p className="min-w-0 break-all font-mono text-xs font-semibold leading-5 text-[var(--al-text)]">{item.tx_hash || 'Not provided'}</p>{item.tx_hash && <button type="button" onClick={() => void copyFinanceValue(item.tx_hash)} className="shrink-0 text-[10px] font-extrabold text-blue-600 hover:underline dark:text-blue-400">Copy</button>}</div>{isUsdt && <p className="mt-2 text-[10px] leading-5 text-[var(--al-muted)]">Manually verify the transaction on the correct BNB Smart Chain network before crediting this deposit.</p>}</div>
                      {(item.sender_phone || item.sender_address) && <div className="text-xs"><span className="text-[var(--al-muted)]">Sender: </span><span className="break-all font-mono font-semibold">{item.sender_phone || item.sender_address}</span></div>}
                      {item.review_reason && <div className="rounded-xl bg-[var(--al-surface-soft)] p-3 text-xs"><strong>Review note:</strong> {item.review_reason}</div>}
                      {item.status === 'pending' ? (
                        <div className="space-y-3 border-t border-[var(--al-border)] pt-3">
                          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setFinanceFeedback(null); setFundActions((items) => ({ ...items, [item.id]: action === 'verify' ? '' : 'verify' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'verify' ? 'bg-emerald-700 text-white' : 'border border-emerald-300 text-emerald-700 dark:border-emerald-900 dark:text-emerald-300')}>Verify deposit</button><button type="button" onClick={() => { setFinanceFeedback(null); setFundActions((items) => ({ ...items, [item.id]: action === 'reject' ? '' : 'reject' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'reject' ? 'bg-rose-700 text-white' : 'border border-rose-300 text-rose-700 dark:border-rose-900 dark:text-rose-300')}>Reject request</button></div>
                          {action === 'verify' && <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/25"><label className="block space-y-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200"><span>Manual verification note</span><textarea rows={3} maxLength={500} value={fundReviewNotes[item.id] || ''} onChange={(event) => setFundReviewNotes((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Record the transaction, amount and payment details you checked..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" /></label><p className="text-[10px] leading-5 text-emerald-800 dark:text-emerald-300">Verification is manual. This action credits the requested amount once through the existing secure RPC.</p><button type="button" onClick={() => void verifyFund(item.id)} disabled={busy || (fundReviewNotes[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-emerald-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Verifying...' : 'Confirm verification & credit'}</button></div>}
                          {action === 'reject' && <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/25"><label className="block space-y-1.5 text-xs font-bold text-rose-900 dark:text-rose-200"><span>Reason for rejection</span><textarea rows={3} maxLength={500} value={fundReasons[item.id] || ''} onChange={(event) => setFundReasons((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Explain why the deposit request is being rejected..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" /></label><button type="button" onClick={() => void rejectFund(item.id)} disabled={busy || (fundReasons[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-rose-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing...' : 'Confirm rejection'}</button></div>}
                        </div>
                      ) : <div className="border-t border-[var(--al-border)] pt-3 text-[10px] text-[var(--al-muted)]">This deposit decision is final.</div>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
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
 + Number(overview.funds || 0).toFixed(2), detail: 'Verified deposits', tab: 'funds' as Tab, tone: 'indigo' },
              { key: 'revenue', icon: '✦', label: t('siteRevenue'), value: '

      {tab === 'withdrawals' && (
        <section className="space-y-5">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-cyan-900 p-5 text-white shadow-xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">Finance operations</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Withdrawal management</h2>
                <p className="mt-2 text-sm leading-6 text-blue-100/80">Review payout destinations, verify completed transfers and handle refunds with a recorded reason.</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
                <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-100/80">Total requests</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums">{withdrawals.length}</p>
              </div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { label: 'Pending', count: withdrawals.filter((item) => item.status === 'pending').length, tone: 'text-amber-200' },
                { label: 'Completed', count: withdrawals.filter((item) => item.status === 'complete').length, tone: 'text-emerald-200' },
                { label: 'Rejected', count: withdrawals.filter((item) => item.status === 'rejected').length, tone: 'text-rose-200' }
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.07] p-3">
                  <p className="text-[10px] font-semibold text-blue-100/70">{item.label}</p>
                  <p className={'mt-1 text-2xl font-extrabold tabular-nums ' + item.tone}>{item.count}</p>
                </div>
              ))}
            </div>
          </div>

          {financeFeedback && (
            <div role="status" className={'rounded-2xl border p-3 text-sm font-semibold ' + (financeFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200')}>
              {financeFeedback.message}
            </div>
          )}

          <div className="al-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div><h3 className="text-sm font-extrabold">Payout queue</h3><p className="mt-1 text-xs text-[var(--al-muted)]">Search by worker, network, receiver or payment reference.</p></div>
              <input value={withdrawalSearch} onChange={(event) => setWithdrawalSearch(event.target.value)} placeholder="Search withdrawals..." aria-label="Search withdrawals" className="al-field min-h-10 w-full sm:max-w-xs" />
            </div>
            <div className="flex flex-wrap gap-2">
              {(['pending', 'complete', 'rejected', 'all'] as const).map((status) => (
                <button key={status} type="button" onClick={() => setWithdrawalFilter(status)} aria-pressed={withdrawalFilter === status}
                  className={'rounded-full px-3 py-2 text-xs font-bold capitalize transition ' + (withdrawalFilter === status ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)] hover:text-[var(--al-text)]')}>
                  {status === 'complete' ? 'Completed' : status === 'all' ? 'All requests' : status}
                  <span className="ml-1.5 opacity-70">{status === 'all' ? withdrawals.length : withdrawals.filter((item) => item.status === status).length}</span>
                </button>
              ))}
            </div>
          </div>

          {visibleWithdrawals.length === 0 ? (
            <div className="al-card px-5 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--al-surface-soft)] text-xl">💸</div>
              <h3 className="mt-3 text-sm font-extrabold">{withdrawals.length ? 'No matching withdrawals' : 'No withdrawal requests yet'}</h3>
              <p className="mt-1 text-xs text-[var(--al-muted)]">{withdrawals.length ? 'Try another status or search term.' : 'New worker payout requests will appear here.'}</p>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleWithdrawals.map((item) => {
                const isUsdt = item.payment_method === 'usdt_bep20';
                const destination = isUsdt ? item.address : (item.receiver_phone || item.address);
                const action = withdrawalActions[item.id] || '';
                const busy = financeBusy === 'withdrawal:' + item.id;
                const statusClass = item.status === 'complete' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : item.status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200';
                return (
                  <article key={item.id} className="al-card min-w-0 overflow-hidden">
                    <div className="border-b border-[var(--al-border)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Worker</p><h3 className="mt-1 truncate text-base font-extrabold">@{item.profiles?.username || 'Unknown worker'}</h3><p className="mt-1 text-[10px] text-[var(--al-muted)]">{new Date(item.created_at).toLocaleString()}</p></div>
                        <span className={'shrink-0 rounded-full px-3 py-1.5 text-[10px] font-extrabold capitalize ' + statusClass}>{item.status === 'complete' ? 'Completed' : item.status}</span>
                      </div>
                      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                        <div><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Requested amount</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--al-text)]">{'$' + Number(item.amount || 0).toFixed(2)} <span className="text-xs text-[var(--al-muted)]">USDT</span></p>{Number(item.bdt_amount) > 0 && <p className="mt-1 text-xs font-semibold text-[var(--al-muted)]">৳{Number(item.bdt_amount).toFixed(2)} BDT</p>}</div>
                        <span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-3 py-2 text-xs font-bold text-[var(--al-text)]">{isUsdt ? 'USDT · BEP-20' : item.payment_method === 'bkash' ? 'bKash' : 'Nagad'}</span>
                      </div>
                    </div>
                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3">
                        <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{isUsdt ? 'Destination wallet address' : 'Receiver number'}</p><button type="button" onClick={() => void copyFinanceValue(destination || '')} disabled={!destination} className="text-[10px] font-extrabold text-blue-600 hover:underline disabled:opacity-40 dark:text-blue-400">Copy</button></div>
                        <p className="mt-2 break-all font-mono text-xs font-semibold leading-5 text-[var(--al-text)]">{destination || 'Not provided'}</p>
                        {isUsdt && <p className="mt-2 text-[10px] leading-5 text-[var(--al-muted)]">Network: USDT on BNB Smart Chain (BEP-20). Check the full destination and network before payout.</p>}
                      </div>
                      {item.payment_reference && <p className="text-xs"><span className="text-[var(--al-muted)]">Payment reference: </span><span className="break-all font-mono font-semibold">{item.payment_reference}</span></p>}
                      {item.reason && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"><strong>Rejection reason:</strong> {item.reason}</div>}

                      {item.status === 'pending' ? (
                        <div className="space-y-3 border-t border-[var(--al-border)] pt-3">
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => { setFinanceFeedback(null); setWithdrawalActions((items) => ({ ...items, [item.id]: action === 'complete' ? '' : 'complete' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'complete' ? 'bg-emerald-700 text-white' : 'border border-emerald-300 text-emerald-700 dark:border-emerald-900 dark:text-emerald-300')}>Mark complete</button>
                            <button type="button" onClick={() => { setFinanceFeedback(null); setWithdrawalActions((items) => ({ ...items, [item.id]: action === 'reject' ? '' : 'reject' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'reject' ? 'bg-rose-700 text-white' : 'border border-rose-300 text-rose-700 dark:border-rose-900 dark:text-rose-300')}>Reject &amp; refund</button>
                          </div>
                          {action === 'complete' && (
                            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/25">
                              <label className="block space-y-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200"><span>{isUsdt ? 'Actual BNB Smart Chain transaction hash' : 'Actual transfer / payment reference'}</span>
                                <input value={withdrawalReferences[item.id] || ''} onChange={(event) => setWithdrawalReferences((values) => ({ ...values, [item.id]: event.target.value }))} placeholder={isUsdt ? '0x + 64 hexadecimal characters' : 'Enter the confirmed payment reference'} spellCheck={false} autoComplete="off" className="al-field min-h-10 w-full font-mono text-xs text-[var(--al-text)]" />
                              </label>
                              <p className="text-[10px] leading-5 text-emerald-800 dark:text-emerald-300">{isUsdt ? 'A wallet address is not a transaction hash. Complete only after the USDT transfer has actually been sent and verified on BNB Smart Chain.' : 'Enter the real transfer reference after the mobile payment has been sent and verified.'}</p>
                              <button type="button" onClick={() => void completeWd(item.id, item.payment_method)} disabled={busy || !(withdrawalReferences[item.id] || '').trim()} className="min-h-10 w-full rounded-lg bg-emerald-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing...' : 'Confirm payment & complete'}</button>
                            </div>
                          )}
                          {action === 'reject' && (
                            <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/25">
                              <label className="block space-y-1.5 text-xs font-bold text-rose-900 dark:text-rose-200"><span>Reason for rejection</span>
                                <textarea rows={3} maxLength={500} value={withdrawalReasons[item.id] || ''} onChange={(event) => setWithdrawalReasons((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Explain why this request is being rejected..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" />
                              </label>
                              <p className="text-[10px] leading-5 text-rose-800 dark:text-rose-300">The secure RPC refunds the reserved amount to the worker balance and records the refund in the ledger.</p>
                              <button type="button" onClick={() => void rejectWd(item.id)} disabled={busy || (withdrawalReasons[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-rose-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing refund...' : 'Confirm rejection & refund'}</button>
                            </div>
                          )}
                        </div>
                      ) : <div className="border-t border-[var(--al-border)] pt-3 text-[10px] text-[var(--al-muted)]">This request is final. Its destination and payment history remain unchanged.</div>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'funds' && (
        <section className="space-y-5">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-blue-950 to-cyan-900 p-5 text-white shadow-xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl"><p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">Finance operations</p><h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Deposit review</h2><p className="mt-2 text-sm leading-6 text-blue-100/80">Review incoming payment evidence manually. A deposit is credited only after an authorized verification.</p></div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur"><p className="text-[10px] font-bold uppercase tracking-wider text-cyan-100/80">Total requests</p><p className="mt-1 text-3xl font-extrabold tabular-nums">{funds.length}</p></div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { label: 'Pending', count: funds.filter((item) => item.status === 'pending').length, tone: 'text-amber-200' },
                { label: 'Verified', count: funds.filter((item) => item.status === 'verified').length, tone: 'text-emerald-200' },
                { label: 'Rejected', count: funds.filter((item) => item.status === 'rejected').length, tone: 'text-rose-200' }
              ].map((item) => <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.07] p-3"><p className="text-[10px] font-semibold text-blue-100/70">{item.label}</p><p className={'mt-1 text-2xl font-extrabold tabular-nums ' + item.tone}>{item.count}</p></div>)}
            </div>
          </div>

          {financeFeedback && <div role="status" className={'rounded-2xl border p-3 text-sm font-semibold ' + (financeFeedback.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200')}>{financeFeedback.message}</div>}

          <div className="al-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-extrabold">Deposit queue</h3><p className="mt-1 text-xs text-[var(--al-muted)]">Search by worker, payment method or transaction reference.</p></div><input value={fundSearch} onChange={(event) => setFundSearch(event.target.value)} placeholder="Search deposits..." aria-label="Search deposits" className="al-field min-h-10 w-full sm:max-w-xs" /></div>
            <div className="flex flex-wrap gap-2">
              {(['pending', 'verified', 'rejected', 'all'] as const).map((status) => <button key={status} type="button" onClick={() => setFundFilter(status)} aria-pressed={fundFilter === status} className={'rounded-full px-3 py-2 text-xs font-bold capitalize transition ' + (fundFilter === status ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)] hover:text-[var(--al-text)]')}>{status === 'all' ? 'All requests' : status}<span className="ml-1.5 opacity-70">{status === 'all' ? funds.length : funds.filter((item) => item.status === status).length}</span></button>)}
            </div>
          </div>

          {visibleFunds.length === 0 ? (
            <div className="al-card px-5 py-12 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--al-surface-soft)] text-xl">➕</div><h3 className="mt-3 text-sm font-extrabold">{funds.length ? 'No matching deposits' : 'No deposit requests yet'}</h3><p className="mt-1 text-xs text-[var(--al-muted)]">{funds.length ? 'Try another status or search term.' : 'Incoming funding requests will appear here.'}</p></div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleFunds.map((item) => {
                const isUsdt = item.payment_method === 'usdt_bep20';
                const action = fundActions[item.id] || '';
                const busy = financeBusy === 'fund:' + item.id;
                const statusClass = item.status === 'verified' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : item.status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200';
                return (
                  <article key={item.id} className="al-card min-w-0 overflow-hidden">
                    <div className="border-b border-[var(--al-border)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Worker</p><h3 className="mt-1 truncate text-base font-extrabold">@{item.profiles?.username || 'Unknown worker'}</h3><p className="mt-1 text-[10px] text-[var(--al-muted)]">{new Date(item.created_at).toLocaleString()}</p></div><span className={'shrink-0 rounded-full px-3 py-1.5 text-[10px] font-extrabold capitalize ' + statusClass}>{item.status}</span></div>
                      <div className="mt-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Deposit amount</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--al-text)]">{'$' + Number(item.amount || 0).toFixed(2)} <span className="text-xs text-[var(--al-muted)]">USDT</span></p>{Number(item.bdt_amount) > 0 && <p className="mt-1 text-xs font-semibold text-[var(--al-muted)]">৳{Number(item.bdt_amount).toFixed(2)} BDT</p>}</div><span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-3 py-2 text-xs font-bold text-[var(--al-text)]">{isUsdt ? 'USDT · BEP-20' : item.payment_method === 'bkash' ? 'bKash' : 'Nagad'}</span></div>
                    </div>
                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">Transaction reference</p><div className="mt-2 flex items-start justify-between gap-2"><p className="min-w-0 break-all font-mono text-xs font-semibold leading-5 text-[var(--al-text)]">{item.tx_hash || 'Not provided'}</p>{item.tx_hash && <button type="button" onClick={() => void copyFinanceValue(item.tx_hash)} className="shrink-0 text-[10px] font-extrabold text-blue-600 hover:underline dark:text-blue-400">Copy</button>}</div>{isUsdt && <p className="mt-2 text-[10px] leading-5 text-[var(--al-muted)]">Manually verify the transaction on the correct BNB Smart Chain network before crediting this deposit.</p>}</div>
                      {(item.sender_phone || item.sender_address) && <div className="text-xs"><span className="text-[var(--al-muted)]">Sender: </span><span className="break-all font-mono font-semibold">{item.sender_phone || item.sender_address}</span></div>}
                      {item.review_reason && <div className="rounded-xl bg-[var(--al-surface-soft)] p-3 text-xs"><strong>Review note:</strong> {item.review_reason}</div>}
                      {item.status === 'pending' ? (
                        <div className="space-y-3 border-t border-[var(--al-border)] pt-3">
                          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setFinanceFeedback(null); setFundActions((items) => ({ ...items, [item.id]: action === 'verify' ? '' : 'verify' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'verify' ? 'bg-emerald-700 text-white' : 'border border-emerald-300 text-emerald-700 dark:border-emerald-900 dark:text-emerald-300')}>Verify deposit</button><button type="button" onClick={() => { setFinanceFeedback(null); setFundActions((items) => ({ ...items, [item.id]: action === 'reject' ? '' : 'reject' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'reject' ? 'bg-rose-700 text-white' : 'border border-rose-300 text-rose-700 dark:border-rose-900 dark:text-rose-300')}>Reject request</button></div>
                          {action === 'verify' && <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/25"><label className="block space-y-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200"><span>Manual verification note</span><textarea rows={3} maxLength={500} value={fundReviewNotes[item.id] || ''} onChange={(event) => setFundReviewNotes((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Record the transaction, amount and payment details you checked..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" /></label><p className="text-[10px] leading-5 text-emerald-800 dark:text-emerald-300">Verification is manual. This action credits the requested amount once through the existing secure RPC.</p><button type="button" onClick={() => void verifyFund(item.id)} disabled={busy || (fundReviewNotes[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-emerald-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Verifying...' : 'Confirm verification & credit'}</button></div>}
                          {action === 'reject' && <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/25"><label className="block space-y-1.5 text-xs font-bold text-rose-900 dark:text-rose-200"><span>Reason for rejection</span><textarea rows={3} maxLength={500} value={fundReasons[item.id] || ''} onChange={(event) => setFundReasons((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Explain why the deposit request is being rejected..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" /></label><button type="button" onClick={() => void rejectFund(item.id)} disabled={busy || (fundReasons[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-rose-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing...' : 'Confirm rejection'}</button></div>}
                        </div>
                      ) : <div className="border-t border-[var(--al-border)] pt-3 text-[10px] text-[var(--al-muted)]">This deposit decision is final.</div>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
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
 + Number(overview.revenue || 0).toFixed(2), detail: 'Platform fee revenue', tab: 'overview' as Tab, tone: 'violet' },
              ...(me?.isSuper || me?.perms?.includes('tasks') ? [{
                key: 'reviews', icon: '▤', label: 'Pending proof reviews',
                value: adminSubmissions.filter((item) => item.status === 'on_review').length,
                detail: 'Worker submissions waiting', tab: 'tasks' as Tab, tone: 'rose'
              }] : [])
            ].map((stat) => (
              <button key={stat.key} type="button" onClick={() => { if (allowedTabs.some((item) => item.id === stat.tab)) setTab(stat.tab); }}
                className={'al-admin-stat al-admin-stat-' + stat.tone}>
                <span className="al-admin-stat-icon">{stat.icon}</span>
                <span className="al-admin-stat-label">{stat.label}</span>
                <strong>{stat.value}</strong>
                <small>{stat.detail}</small>
              </button>
            ))}
          </div>

          <section className="al-admin-quick-panel">
            <div className="al-admin-quick-heading">
              <div><p>SHORTCUTS</p><h3>Jump into an operation</h3></div>
              <span>Choose a section to continue</span>
            </div>
            <div className="al-admin-quick-grid">
              {allowedTabs.filter((item) => ['withdrawals', 'funds', 'tasks', 'users', 'support', 'announcements'].includes(item.id)).map((item) => {
                const count = tabCounts[item.id] || 0;
                const label = item.id === 'payments' ? t('paymentSettings') : item.label.replace(/^\\S+\\s*/, '');
                return (
                  <button key={item.id} type="button" onClick={() => setTab(item.id)} className="al-admin-quick-action">
                    <span className="al-admin-quick-icon">{item.label.split(' ')[0]}</span>
                    <span><strong>{label}</strong><small>{count > 0 ? count + ' needs attention' : 'Open workspace'}</small></span>
                    <span className="al-admin-quick-arrow">↗</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === 'withdrawals' && (
        <section className="space-y-5">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-cyan-900 p-5 text-white shadow-xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">Finance operations</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Withdrawal management</h2>
                <p className="mt-2 text-sm leading-6 text-blue-100/80">Review payout destinations, verify completed transfers and handle refunds with a recorded reason.</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
                <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-100/80">Total requests</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums">{withdrawals.length}</p>
              </div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { label: 'Pending', count: withdrawals.filter((item) => item.status === 'pending').length, tone: 'text-amber-200' },
                { label: 'Completed', count: withdrawals.filter((item) => item.status === 'complete').length, tone: 'text-emerald-200' },
                { label: 'Rejected', count: withdrawals.filter((item) => item.status === 'rejected').length, tone: 'text-rose-200' }
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.07] p-3">
                  <p className="text-[10px] font-semibold text-blue-100/70">{item.label}</p>
                  <p className={'mt-1 text-2xl font-extrabold tabular-nums ' + item.tone}>{item.count}</p>
                </div>
              ))}
            </div>
          </div>

          {financeFeedback && (
            <div role="status" className={'rounded-2xl border p-3 text-sm font-semibold ' + (financeFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200')}>
              {financeFeedback.message}
            </div>
          )}

          <div className="al-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div><h3 className="text-sm font-extrabold">Payout queue</h3><p className="mt-1 text-xs text-[var(--al-muted)]">Search by worker, network, receiver or payment reference.</p></div>
              <input value={withdrawalSearch} onChange={(event) => setWithdrawalSearch(event.target.value)} placeholder="Search withdrawals..." aria-label="Search withdrawals" className="al-field min-h-10 w-full sm:max-w-xs" />
            </div>
            <div className="flex flex-wrap gap-2">
              {(['pending', 'complete', 'rejected', 'all'] as const).map((status) => (
                <button key={status} type="button" onClick={() => setWithdrawalFilter(status)} aria-pressed={withdrawalFilter === status}
                  className={'rounded-full px-3 py-2 text-xs font-bold capitalize transition ' + (withdrawalFilter === status ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)] hover:text-[var(--al-text)]')}>
                  {status === 'complete' ? 'Completed' : status === 'all' ? 'All requests' : status}
                  <span className="ml-1.5 opacity-70">{status === 'all' ? withdrawals.length : withdrawals.filter((item) => item.status === status).length}</span>
                </button>
              ))}
            </div>
          </div>

          {visibleWithdrawals.length === 0 ? (
            <div className="al-card px-5 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--al-surface-soft)] text-xl">💸</div>
              <h3 className="mt-3 text-sm font-extrabold">{withdrawals.length ? 'No matching withdrawals' : 'No withdrawal requests yet'}</h3>
              <p className="mt-1 text-xs text-[var(--al-muted)]">{withdrawals.length ? 'Try another status or search term.' : 'New worker payout requests will appear here.'}</p>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleWithdrawals.map((item) => {
                const isUsdt = item.payment_method === 'usdt_bep20';
                const destination = isUsdt ? item.address : (item.receiver_phone || item.address);
                const action = withdrawalActions[item.id] || '';
                const busy = financeBusy === 'withdrawal:' + item.id;
                const statusClass = item.status === 'complete' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : item.status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200';
                return (
                  <article key={item.id} className="al-card min-w-0 overflow-hidden">
                    <div className="border-b border-[var(--al-border)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Worker</p><h3 className="mt-1 truncate text-base font-extrabold">@{item.profiles?.username || 'Unknown worker'}</h3><p className="mt-1 text-[10px] text-[var(--al-muted)]">{new Date(item.created_at).toLocaleString()}</p></div>
                        <span className={'shrink-0 rounded-full px-3 py-1.5 text-[10px] font-extrabold capitalize ' + statusClass}>{item.status === 'complete' ? 'Completed' : item.status}</span>
                      </div>
                      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                        <div><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Requested amount</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--al-text)]">{'$' + Number(item.amount || 0).toFixed(2)} <span className="text-xs text-[var(--al-muted)]">USDT</span></p>{Number(item.bdt_amount) > 0 && <p className="mt-1 text-xs font-semibold text-[var(--al-muted)]">৳{Number(item.bdt_amount).toFixed(2)} BDT</p>}</div>
                        <span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-3 py-2 text-xs font-bold text-[var(--al-text)]">{isUsdt ? 'USDT · BEP-20' : item.payment_method === 'bkash' ? 'bKash' : 'Nagad'}</span>
                      </div>
                    </div>
                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3">
                        <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">{isUsdt ? 'Destination wallet address' : 'Receiver number'}</p><button type="button" onClick={() => void copyFinanceValue(destination || '')} disabled={!destination} className="text-[10px] font-extrabold text-blue-600 hover:underline disabled:opacity-40 dark:text-blue-400">Copy</button></div>
                        <p className="mt-2 break-all font-mono text-xs font-semibold leading-5 text-[var(--al-text)]">{destination || 'Not provided'}</p>
                        {isUsdt && <p className="mt-2 text-[10px] leading-5 text-[var(--al-muted)]">Network: USDT on BNB Smart Chain (BEP-20). Check the full destination and network before payout.</p>}
                      </div>
                      {item.payment_reference && <p className="text-xs"><span className="text-[var(--al-muted)]">Payment reference: </span><span className="break-all font-mono font-semibold">{item.payment_reference}</span></p>}
                      {item.reason && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"><strong>Rejection reason:</strong> {item.reason}</div>}

                      {item.status === 'pending' ? (
                        <div className="space-y-3 border-t border-[var(--al-border)] pt-3">
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => { setFinanceFeedback(null); setWithdrawalActions((items) => ({ ...items, [item.id]: action === 'complete' ? '' : 'complete' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'complete' ? 'bg-emerald-700 text-white' : 'border border-emerald-300 text-emerald-700 dark:border-emerald-900 dark:text-emerald-300')}>Mark complete</button>
                            <button type="button" onClick={() => { setFinanceFeedback(null); setWithdrawalActions((items) => ({ ...items, [item.id]: action === 'reject' ? '' : 'reject' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'reject' ? 'bg-rose-700 text-white' : 'border border-rose-300 text-rose-700 dark:border-rose-900 dark:text-rose-300')}>Reject &amp; refund</button>
                          </div>
                          {action === 'complete' && (
                            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/25">
                              <label className="block space-y-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200"><span>{isUsdt ? 'Actual BNB Smart Chain transaction hash' : 'Actual transfer / payment reference'}</span>
                                <input value={withdrawalReferences[item.id] || ''} onChange={(event) => setWithdrawalReferences((values) => ({ ...values, [item.id]: event.target.value }))} placeholder={isUsdt ? '0x + 64 hexadecimal characters' : 'Enter the confirmed payment reference'} spellCheck={false} autoComplete="off" className="al-field min-h-10 w-full font-mono text-xs text-[var(--al-text)]" />
                              </label>
                              <p className="text-[10px] leading-5 text-emerald-800 dark:text-emerald-300">{isUsdt ? 'A wallet address is not a transaction hash. Complete only after the USDT transfer has actually been sent and verified on BNB Smart Chain.' : 'Enter the real transfer reference after the mobile payment has been sent and verified.'}</p>
                              <button type="button" onClick={() => void completeWd(item.id, item.payment_method)} disabled={busy || !(withdrawalReferences[item.id] || '').trim()} className="min-h-10 w-full rounded-lg bg-emerald-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing...' : 'Confirm payment & complete'}</button>
                            </div>
                          )}
                          {action === 'reject' && (
                            <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/25">
                              <label className="block space-y-1.5 text-xs font-bold text-rose-900 dark:text-rose-200"><span>Reason for rejection</span>
                                <textarea rows={3} maxLength={500} value={withdrawalReasons[item.id] || ''} onChange={(event) => setWithdrawalReasons((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Explain why this request is being rejected..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" />
                              </label>
                              <p className="text-[10px] leading-5 text-rose-800 dark:text-rose-300">The secure RPC refunds the reserved amount to the worker balance and records the refund in the ledger.</p>
                              <button type="button" onClick={() => void rejectWd(item.id)} disabled={busy || (withdrawalReasons[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-rose-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing refund...' : 'Confirm rejection & refund'}</button>
                            </div>
                          )}
                        </div>
                      ) : <div className="border-t border-[var(--al-border)] pt-3 text-[10px] text-[var(--al-muted)]">This request is final. Its destination and payment history remain unchanged.</div>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'funds' && (
        <section className="space-y-5">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-blue-950 to-cyan-900 p-5 text-white shadow-xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl"><p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">Finance operations</p><h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Deposit review</h2><p className="mt-2 text-sm leading-6 text-blue-100/80">Review incoming payment evidence manually. A deposit is credited only after an authorized verification.</p></div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur"><p className="text-[10px] font-bold uppercase tracking-wider text-cyan-100/80">Total requests</p><p className="mt-1 text-3xl font-extrabold tabular-nums">{funds.length}</p></div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { label: 'Pending', count: funds.filter((item) => item.status === 'pending').length, tone: 'text-amber-200' },
                { label: 'Verified', count: funds.filter((item) => item.status === 'verified').length, tone: 'text-emerald-200' },
                { label: 'Rejected', count: funds.filter((item) => item.status === 'rejected').length, tone: 'text-rose-200' }
              ].map((item) => <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.07] p-3"><p className="text-[10px] font-semibold text-blue-100/70">{item.label}</p><p className={'mt-1 text-2xl font-extrabold tabular-nums ' + item.tone}>{item.count}</p></div>)}
            </div>
          </div>

          {financeFeedback && <div role="status" className={'rounded-2xl border p-3 text-sm font-semibold ' + (financeFeedback.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200')}>{financeFeedback.message}</div>}

          <div className="al-card space-y-3 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-extrabold">Deposit queue</h3><p className="mt-1 text-xs text-[var(--al-muted)]">Search by worker, payment method or transaction reference.</p></div><input value={fundSearch} onChange={(event) => setFundSearch(event.target.value)} placeholder="Search deposits..." aria-label="Search deposits" className="al-field min-h-10 w-full sm:max-w-xs" /></div>
            <div className="flex flex-wrap gap-2">
              {(['pending', 'verified', 'rejected', 'all'] as const).map((status) => <button key={status} type="button" onClick={() => setFundFilter(status)} aria-pressed={fundFilter === status} className={'rounded-full px-3 py-2 text-xs font-bold capitalize transition ' + (fundFilter === status ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)] hover:text-[var(--al-text)]')}>{status === 'all' ? 'All requests' : status}<span className="ml-1.5 opacity-70">{status === 'all' ? funds.length : funds.filter((item) => item.status === status).length}</span></button>)}
            </div>
          </div>

          {visibleFunds.length === 0 ? (
            <div className="al-card px-5 py-12 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--al-surface-soft)] text-xl">➕</div><h3 className="mt-3 text-sm font-extrabold">{funds.length ? 'No matching deposits' : 'No deposit requests yet'}</h3><p className="mt-1 text-xs text-[var(--al-muted)]">{funds.length ? 'Try another status or search term.' : 'Incoming funding requests will appear here.'}</p></div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleFunds.map((item) => {
                const isUsdt = item.payment_method === 'usdt_bep20';
                const action = fundActions[item.id] || '';
                const busy = financeBusy === 'fund:' + item.id;
                const statusClass = item.status === 'verified' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : item.status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200';
                return (
                  <article key={item.id} className="al-card min-w-0 overflow-hidden">
                    <div className="border-b border-[var(--al-border)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Worker</p><h3 className="mt-1 truncate text-base font-extrabold">@{item.profiles?.username || 'Unknown worker'}</h3><p className="mt-1 text-[10px] text-[var(--al-muted)]">{new Date(item.created_at).toLocaleString()}</p></div><span className={'shrink-0 rounded-full px-3 py-1.5 text-[10px] font-extrabold capitalize ' + statusClass}>{item.status}</span></div>
                      <div className="mt-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-muted)]">Deposit amount</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--al-text)]">{'$' + Number(item.amount || 0).toFixed(2)} <span className="text-xs text-[var(--al-muted)]">USDT</span></p>{Number(item.bdt_amount) > 0 && <p className="mt-1 text-xs font-semibold text-[var(--al-muted)]">৳{Number(item.bdt_amount).toFixed(2)} BDT</p>}</div><span className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] px-3 py-2 text-xs font-bold text-[var(--al-text)]">{isUsdt ? 'USDT · BEP-20' : item.payment_method === 'bkash' ? 'bKash' : 'Nagad'}</span></div>
                    </div>
                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3"><p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--al-muted)]">Transaction reference</p><div className="mt-2 flex items-start justify-between gap-2"><p className="min-w-0 break-all font-mono text-xs font-semibold leading-5 text-[var(--al-text)]">{item.tx_hash || 'Not provided'}</p>{item.tx_hash && <button type="button" onClick={() => void copyFinanceValue(item.tx_hash)} className="shrink-0 text-[10px] font-extrabold text-blue-600 hover:underline dark:text-blue-400">Copy</button>}</div>{isUsdt && <p className="mt-2 text-[10px] leading-5 text-[var(--al-muted)]">Manually verify the transaction on the correct BNB Smart Chain network before crediting this deposit.</p>}</div>
                      {(item.sender_phone || item.sender_address) && <div className="text-xs"><span className="text-[var(--al-muted)]">Sender: </span><span className="break-all font-mono font-semibold">{item.sender_phone || item.sender_address}</span></div>}
                      {item.review_reason && <div className="rounded-xl bg-[var(--al-surface-soft)] p-3 text-xs"><strong>Review note:</strong> {item.review_reason}</div>}
                      {item.status === 'pending' ? (
                        <div className="space-y-3 border-t border-[var(--al-border)] pt-3">
                          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setFinanceFeedback(null); setFundActions((items) => ({ ...items, [item.id]: action === 'verify' ? '' : 'verify' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'verify' ? 'bg-emerald-700 text-white' : 'border border-emerald-300 text-emerald-700 dark:border-emerald-900 dark:text-emerald-300')}>Verify deposit</button><button type="button" onClick={() => { setFinanceFeedback(null); setFundActions((items) => ({ ...items, [item.id]: action === 'reject' ? '' : 'reject' })); }} className={'min-h-9 rounded-lg px-3 text-xs font-extrabold ' + (action === 'reject' ? 'bg-rose-700 text-white' : 'border border-rose-300 text-rose-700 dark:border-rose-900 dark:text-rose-300')}>Reject request</button></div>
                          {action === 'verify' && <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/25"><label className="block space-y-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200"><span>Manual verification note</span><textarea rows={3} maxLength={500} value={fundReviewNotes[item.id] || ''} onChange={(event) => setFundReviewNotes((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Record the transaction, amount and payment details you checked..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" /></label><p className="text-[10px] leading-5 text-emerald-800 dark:text-emerald-300">Verification is manual. This action credits the requested amount once through the existing secure RPC.</p><button type="button" onClick={() => void verifyFund(item.id)} disabled={busy || (fundReviewNotes[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-emerald-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Verifying...' : 'Confirm verification & credit'}</button></div>}
                          {action === 'reject' && <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/25"><label className="block space-y-1.5 text-xs font-bold text-rose-900 dark:text-rose-200"><span>Reason for rejection</span><textarea rows={3} maxLength={500} value={fundReasons[item.id] || ''} onChange={(event) => setFundReasons((values) => ({ ...values, [item.id]: event.target.value }))} placeholder="Explain why the deposit request is being rejected..." className="al-field w-full resize-y text-xs text-[var(--al-text)]" /></label><button type="button" onClick={() => void rejectFund(item.id)} disabled={busy || (fundReasons[item.id] || '').trim().length < 3} className="min-h-10 w-full rounded-lg bg-rose-700 px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Processing...' : 'Confirm rejection'}</button></div>}
                        </div>
                      ) : <div className="border-t border-[var(--al-border)] pt-3 text-[10px] text-[var(--al-muted)]">This deposit decision is final.</div>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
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
