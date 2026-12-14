'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import ThemeToggle from './ThemeToggle';

export default function Header({
  onMenu,
  menuOpen = false,
  showMenu = true
}: {
  onMenu: () => void;
  menuOpen?: boolean;
  showMenu?: boolean;
}) {
  const [session, setSession] = useState<any>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [tick, setTick] = useState(0);
  const { lang, setLang, t } = useLang();
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        setSession(data.session);
      } catch (error) {
        console.error('[Header] session:', error);
      }
    })();

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => subscription.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const handler = () => setTick((current) => current + 1);
    window.addEventListener('al-balance', handler);
    return () => window.removeEventListener('al-balance', handler);
  }, []);

  useEffect(() => {
    if (!session) {
      setBalance(null);
      return;
    }

    const supabase = createClient();
    let active = true;

    async function loadBalance() {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('balance')
          .eq('id', session.user.id)
          .maybeSingle();

        if (error) {
          console.error('[Header] balance:', error.message);
          return;
        }
        if (active && data) setBalance(Number(data.balance));
      } catch (error) {
        console.error('[Header] balance failed:', error);
      }
    }

    void loadBalance();
    const intervalId = setInterval(() => void loadBalance(), 15000);

    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, [session, tick]);

  useEffect(() => {
    if (!session) {
      setNotifications([]);
      setNotificationsOpen(false);
      return;
    }

    const supabase = createClient();
    let active = true;

    async function loadNotifications() {
      try {
        const { data, error } = await supabase
          .from('notifications')
          .select('id, title, message, link, is_read, created_at')
          .eq('user_id', session.user.id)
          .order('created_at', { ascending: false })
          .limit(10);

        if (error) {
          console.error('[Header] notifications:', error.message);
          return;
        }
        if (active) setNotifications(data || []);
      } catch (error) {
        console.error('[Header] notifications failed:', error);
      }
    }

    void loadNotifications();
    const intervalId = setInterval(() => void loadNotifications(), 30000);

    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, [session]);

  const unreadCount = notifications.filter((item) => !item.is_read).length;

  async function markAllNotificationsRead() {
    if (!session || unreadCount === 0 || notificationBusy) return;

    setNotificationBusy(true);
    setNotificationError('');
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', session.user.id)
        .eq('is_read', false);

      if (error) throw error;
      setNotifications((items) => items.map((item) => ({ ...item, is_read: true })));
    } catch (error: any) {
      console.error('[Header] mark all notifications read:', error?.message || error);
      setNotificationError(t('actionFailed'));
    } finally {
      setNotificationBusy(false);
    }
  }

  async function openNotification(item: any) {
    if (!item.is_read && session) {
      const supabase = createClient();
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', item.id)
        .eq('user_id', session.user.id);

      if (!error) {
        setNotifications((items) => items.map((notification) =>
          notification.id === item.id ? { ...notification, is_read: true } : notification
        ));
      }
    }

    setNotificationsOpen(false);
    router.push(item.link || '/dashboard');
  }

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  return (
    <header className="al-topbar">
      <div className="al-topbar-inner">
        <div className="flex min-w-0 items-center gap-3">
          {showMenu && (
            <button
              id="mobile-menu-trigger"
              type="button"
              onClick={onMenu}
              className="al-icon-button lg:hidden"
              aria-label="Open navigation"
              aria-expanded={menuOpen}
              aria-controls="primary-navigation"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          )}

          <Link
            href={session ? '/dashboard' : '/'}
            className={'al-topbar-brand ' + (showMenu ? 'al-topbar-brand-mobile' : '')}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" className="h-8 w-8 rounded-lg" />
            <span>AL Workers</span>
          </Link>
        </div>

        <div className="al-topbar-actions ml-auto">
          {session && (
            <Link href="/post-task" className="al-control al-control-primary hidden sm:inline-flex lg:hidden">
              <span aria-hidden="true">+</span>
              {t('postTask')}
            </Link>
          )}

          {session && balance !== null && (
            <div className="al-balance-pill" aria-label={'Balance $' + balance.toFixed(2) + ' USDT'}>
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 2.75v18.5M17 7.2c0-1.45-2.1-2.6-4.8-2.6S7.4 5.75 7.4 7.2 9.5 9.8 12.2 9.8s4.8 1.15 4.8 2.6-2.1 2.6-4.8 2.6-4.8-1.15-4.8-2.6" />
              </svg>
              <span className="al-balance-amount">{'
            </div>
          )}

          {session && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationError('');
                  setNotificationsOpen((current) => !current);
                }}
                aria-label={t('notifications')}
                aria-expanded={notificationsOpen}
                className="al-icon-button"
              >
                <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
                </svg>
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 min-w-[17px] rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold leading-[17px] text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="al-notification-menu">
                  <div className="flex items-center justify-between border-b border-[var(--al-border)] px-4 py-3">
                    <span className="text-sm font-bold">{t('notifications')}</span>
                    <button
                      type="button"
                      disabled={unreadCount === 0 || notificationBusy}
                      aria-busy={notificationBusy}
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 transition hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40 dark:text-blue-400"
                    >
                      {notificationBusy && <span className="al-button-spinner" aria-hidden="true" />}
                      {notificationBusy ? t('processing') : t('markAllRead')}
                    </button>
                  </div>

                  {notificationError && (
                    <p role="status" aria-live="polite" className="al-feedback mx-4 mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                      {notificationError}
                    </p>
                  )}

                  <div className="max-h-[min(420px,70vh)] overflow-y-auto">
                    {notifications.length === 0 && (
                      <p className="p-5 text-sm text-[var(--al-muted)]">{t('noNotifications')}</p>
                    )}
                    {notifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openNotification(item)}
                        className={'block w-full border-b border-[var(--al-border)] px-4 py-3 text-left transition hover:bg-[var(--al-surface-soft)] ' + (!item.is_read ? 'bg-blue-50/70 dark:bg-blue-950/25' : '')}
                      >
                        <span className="flex items-center gap-2 text-sm font-semibold">
                          {!item.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
                          {item.title || t('notifications')}
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-[var(--al-muted)]">{item.message}</span>
                        <span className="mt-1.5 block text-[10px] text-[var(--al-muted)]">
                          {new Date(item.created_at).toLocaleString()}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
            className="al-control"
            aria-label="Change language"
          >
            {lang === 'en' ? 'বাংলা' : 'EN'}
          </button>

          <ThemeToggle />

          {session ? (
            <button type="button" onClick={logout} className="al-control al-header-logout" aria-label={t('logout')}>
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 17l5-5-5-5M15 12H3m9-8h6a2 2 0 012 2v12a2 2 0 01-2 2h-6" />
              </svg>
              <span className="al-header-logout-label">{t('logout')}</span>
            </button>
          ) : (
            <>
              <Link href="/login" className="al-control">{t('login')}</Link>
              <Link href="/signup" className="al-control al-control-primary">{t('signup')}</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
 + balance.toFixed(2)}</span>
              <span className="al-balance-unit">USDT</span>
            </div>
          )}

          {session && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationError('');
                  setNotificationsOpen((current) => !current);
                }}
                aria-label={t('notifications')}
                aria-expanded={notificationsOpen}
                className="al-icon-button"
              >
                <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
                </svg>
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 min-w-[17px] rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold leading-[17px] text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="al-notification-menu">
                  <div className="flex items-center justify-between border-b border-[var(--al-border)] px-4 py-3">
                    <span className="text-sm font-bold">{t('notifications')}</span>
                    <button
                      type="button"
                      disabled={unreadCount === 0 || notificationBusy}
                      aria-busy={notificationBusy}
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 transition hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40 dark:text-blue-400"
                    >
                      {notificationBusy && <span className="al-button-spinner" aria-hidden="true" />}
                      {notificationBusy ? t('processing') : t('markAllRead')}
                    </button>
                  </div>

                  {notificationError && (
                    <p role="status" aria-live="polite" className="al-feedback mx-4 mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                      {notificationError}
                    </p>
                  )}

                  <div className="max-h-[min(420px,70vh)] overflow-y-auto">
                    {notifications.length === 0 && (
                      <p className="p-5 text-sm text-[var(--al-muted)]">{t('noNotifications')}</p>
                    )}
                    {notifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openNotification(item)}
                        className={'block w-full border-b border-[var(--al-border)] px-4 py-3 text-left transition hover:bg-[var(--al-surface-soft)] ' + (!item.is_read ? 'bg-blue-50/70 dark:bg-blue-950/25' : '')}
                      >
                        <span className="flex items-center gap-2 text-sm font-semibold">
                          {!item.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
                          {item.title || t('notifications')}
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-[var(--al-muted)]">{item.message}</span>
                        <span className="mt-1.5 block text-[10px] text-[var(--al-muted)]">
                          {new Date(item.created_at).toLocaleString()}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
            className="al-control"
            aria-label="Change language"
          >
            {lang === 'en' ? 'বাংলা' : 'EN'}
          </button>

          <ThemeToggle />

          {session ? (
            <button type="button" onClick={logout} className="al-control hidden sm:inline-flex">
              {t('logout')}
            </button>
          ) : (
            <>
              <Link href="/login" className="al-control">{t('login')}</Link>
              <Link href="/signup" className="al-control al-control-primary">{t('signup')}</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
