'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { SkeletonPage } from '@/components/Skeleton';
import AutoTranslate from '@/components/AutoTranslate';

type NotificationItem = {
  id: string;
  title: string | null;
  message: string | null;
  link: string | null;
  is_read: boolean;
  created_at: string;
};
type NotificationFilter = 'all' | 'unread';
const PAGE_SIZE = 25;

function safeNotificationLink(link: string | null) {
  return typeof link === 'string' && link.startsWith('/') && !link.startsWith('//') ? link : '/dashboard';
}
function notificationDate(value: string, language: string) {
  return new Date(value).toLocaleString(language === 'bn' ? 'bn-BD' : language, {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'
  });
}

export default function NotificationsPage() {
  const [userId, setUserId] = useState('');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [unreadCount, setUnreadCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const { t, lang } = useLang();
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    void supabase.auth.getUser().then(({ data, error: authError }) => {
      if (!active) return;
      if (authError || !data.user) { router.replace('/login'); return; }
      setUserId(data.user.id);
    });
    return () => { active = false; };
  }, [router]);

  const refreshNotifications = useCallback(async (silent = false) => {
    if (!userId) return;
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      let listQuery = supabase.from('notifications')
        .select('id, title, message, link, is_read, created_at', { count: 'exact' })
        .eq('user_id', userId);
      if (filter === 'unread') listQuery = listQuery.eq('is_read', false);

      const [listResult, unreadResult] = await Promise.all([
        listQuery.order('created_at', { ascending: false }).range(0, PAGE_SIZE - 1),
        supabase.from('notifications').select('id', { count: 'exact', head: true })
          .eq('user_id', userId).eq('is_read', false)
      ]);
      if (listResult.error) throw listResult.error;
      if (unreadResult.error) throw unreadResult.error;

      const nextItems = (listResult.data || []) as NotificationItem[];
      const total = listResult.count || 0;
      setItems(nextItems);
      setTotalCount(total);
      setUnreadCount(unreadResult.count || 0);
      setHasMore(total > nextItems.length);
    } catch (loadError: any) {
      console.error('[notifications] load:', loadError?.message || loadError);
      setError(t('notificationLoadError'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter, t, userId]);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    const initialRefreshTimer = window.setTimeout(() => { void refreshNotifications(); }, 0);
    const channel = supabase.channel('notification-center-' + userId)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + userId
      }, () => { void refreshNotifications(true); })
      .subscribe();
    const syncWhenVisible = () => { if (!document.hidden) void refreshNotifications(true); };
    const intervalId = window.setInterval(syncWhenVisible, 60000);
    window.addEventListener('focus', syncWhenVisible);
    return () => {
      window.clearTimeout(initialRefreshTimer);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncWhenVisible);
      void supabase.removeChannel(channel);
    };
  }, [refreshNotifications, userId]);

  async function markAsRead(notificationId: string) {
    const item = items.find((notification) => notification.id === notificationId);
    if (!item || item.is_read) return true;
    if (!userId || busyId) return false;
    setBusyId(notificationId);
    setError('');
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.from('notifications').update({ is_read: true })
        .eq('id', notificationId).eq('user_id', userId);
      if (updateError) throw updateError;
      setItems((current) => filter === 'unread'
        ? current.filter((notification) => notification.id !== notificationId)
        : current.map((notification) => notification.id === notificationId
          ? { ...notification, is_read: true } : notification));
      setUnreadCount((count) => Math.max(0, count - 1));
      if (filter === 'unread') setTotalCount((count) => Math.max(0, count - 1));
      return true;
    } catch (updateError: any) {
      console.error('[notifications] mark read:', updateError?.message || updateError);
      setError(t('actionFailed'));
      return false;
    } finally {
      setBusyId('');
    }
  }

  async function openNotification(item: NotificationItem) {
    const marked = item.is_read || await markAsRead(item.id);
    if (marked) router.push(safeNotificationLink(item.link));
  }

  async function markAllAsRead() {
    if (!userId || unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    setError('');
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.from('notifications').update({ is_read: true })
        .eq('user_id', userId).eq('is_read', false);
      if (updateError) throw updateError;
      setUnreadCount(0);
      if (filter === 'unread') {
        setItems([]);
        setTotalCount(0);
        setHasMore(false);
      } else {
        setItems((current) => current.map((item) => ({ ...item, is_read: true })));
      }
    } catch (updateError: any) {
      console.error('[notifications] mark all read:', updateError?.message || updateError);
      setError(t('actionFailed'));
    } finally {
      setMarkingAll(false);
    }
  }

  async function loadMore() {
    if (!userId || !hasMore || loadingMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const supabase = createClient();
      let query = supabase.from('notifications')
        .select('id, title, message, link, is_read, created_at', { count: 'exact' })
        .eq('user_id', userId);
      if (filter === 'unread') query = query.eq('is_read', false);
      const { data, error: queryError, count } = await query
        .order('created_at', { ascending: false }).range(items.length, items.length + PAGE_SIZE - 1);
      if (queryError) throw queryError;
      const nextItems = (data || []) as NotificationItem[];
      setItems((current) => [...current, ...nextItems]);
      setHasMore((count || 0) > items.length + nextItems.length);
    } catch (loadError: any) {
      console.error('[notifications] load more:', loadError?.message || loadError);
      setError(t('notificationLoadError'));
    } finally {
      setLoadingMore(false);
    }
  }

  if (loading && !items.length) return <SkeletonPage />;

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <section className="al-ambient-hero relative overflow-hidden rounded-3xl p-6 text-white shadow-sm sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-200">{t('notifications')}</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{t('notifications')}</h1>
            <p className="mt-3 text-sm leading-6 text-slate-200">{t('notificationIntro')}</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100">{t('notificationUnread')}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{unreadCount}</p>
          </div>
        </div>
      </section>

      <section className="al-card space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}
              className={'rounded-full border px-4 py-2 text-xs font-bold transition ' + (filter === 'all'
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-[var(--al-border)] bg-[var(--al-surface)] text-[var(--al-muted)] hover:border-blue-300')}>
              {t('notificationAll')} <span className="ml-1 opacity-75">{filter === 'all' ? totalCount : ''}</span>
            </button>
            <button type="button" aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}
              className={'rounded-full border px-4 py-2 text-xs font-bold transition ' + (filter === 'unread'
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-[var(--al-border)] bg-[var(--al-surface)] text-[var(--al-muted)] hover:border-blue-300')}>
              {t('notificationUnread')} <span className="ml-1 opacity-75">{unreadCount}</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void refreshNotifications(true)} disabled={refreshing}
              className="al-control min-h-9 rounded-lg px-3 text-xs disabled:opacity-50">
              {refreshing ? t('processing') : t('refresh')}
            </button>
            <button type="button" onClick={() => void markAllAsRead()} disabled={unreadCount === 0 || markingAll}
              className="al-control al-control-primary min-h-9 rounded-lg px-3 text-xs disabled:opacity-50">
              {markingAll ? t('processing') : t('markAllRead')}
            </button>
          </div>
        </div>
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
            <span>{error}</span>
            <button type="button" onClick={() => void refreshNotifications(true)} className="ml-2 font-bold underline">{t('retry')}</button>
          </div>
        )}
        <p className="text-[10px] text-[var(--al-muted)]">{String(totalCount)} · {filter === 'all' ? t('notifications') : t('notificationUnread')}</p>
      </section>

      {items.length === 0 ? (
        <section className="al-card px-5 py-14 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
            </svg>
          </span>
          <h2 className="mt-4 text-base font-extrabold">{filter === 'unread' ? t('notificationEmptyUnread') : t('notificationEmptyAll')}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--al-muted)]">{t('noNotifications')}</p>
        </section>
      ) : (
        <section className="space-y-2">
          {items.map((item) => (
            <article key={item.id} className={'al-card min-w-0 overflow-hidden ' + (!item.is_read ? 'border-blue-200 dark:border-blue-900' : '')}>
              <div className="flex min-w-0 items-start gap-3 p-3 sm:gap-4 sm:p-4">
                <span className={'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' + (!item.is_read
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)]')}>
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
                  </svg>
                </span>
                <button type="button" onClick={() => void openNotification(item)} className="min-w-0 flex-1 text-left">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="break-words text-sm font-extrabold"><AutoTranslate text={item.title || t('notifications')} /></span>
                    {!item.is_read && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[9px] font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">{t('notificationUnread')}</span>}
                  </span>
                  {item.message && (
                    <span className="mt-1.5 block whitespace-pre-wrap break-words text-xs leading-5 text-[var(--al-muted)]">
                      <AutoTranslate text={item.message} />
                    </span>
                  )}
                  <span className="mt-2 block text-[10px] font-medium text-[var(--al-muted)]">{notificationDate(item.created_at, lang)}</span>
                </button>
                {!item.is_read && (
                  <button type="button" disabled={busyId === item.id} onClick={() => void markAsRead(item.id)}
                    className="shrink-0 rounded-lg border border-[var(--al-border)] px-2.5 py-2 text-[10px] font-bold text-blue-700 transition hover:bg-blue-50 disabled:opacity-50 dark:text-blue-300 dark:hover:bg-blue-950/40 sm:px-3">
                    {busyId === item.id ? '…' : t('notificationMarkRead')}
                  </button>
                )}
              </div>
            </article>
          ))}
          {hasMore && (
            <div className="flex justify-center pt-3">
              <button type="button" onClick={() => void loadMore()} disabled={loadingMore}
                className="al-control min-h-10 rounded-xl px-5 text-xs font-bold disabled:opacity-50">
                {loadingMore ? t('processing') : t('notificationLoadMore')}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
