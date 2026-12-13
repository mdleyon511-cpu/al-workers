'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import ThemeToggle from './ThemeToggle';

export default function Header({ onMenu }: { onMenu: () => void }) {
  const [session, setSession] = useState<any>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const { lang, setLang, t } = useLang();
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        setSession(data.session);
      } catch (e) { console.error(e); }
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Global event: any page that changes a balance fires 'al-balance'
  useEffect(() => {
    const handler = () => setTick((x) => x + 1);
    window.addEventListener('al-balance', handler);
    return () => window.removeEventListener('al-balance', handler);
  }, []);

  useEffect(() => {
    if (!session) { setBalance(null); return; }
    const supabase = createClient();
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.from('profiles').select('balance').eq('id', session.user.id).maybeSingle();
        if (error) { console.error('[Header] balance:', error.message); return; }
        if (active && data) setBalance(Number(data.balance));
      } catch (e) { console.error('[Header] balance failed:', e); }
    }
    load();
    const iv = setInterval(load, 15000);
    return () => { active = false; clearInterval(iv); };
  }, [session, tick]);

  useEffect(() => {
    if (!session) { setNotifications([]); setNotificationsOpen(false); return; }
    const supabase = createClient();
    let active = true;
    async function loadNotifications() {
      try {
        const { data, error } = await supabase.from('notifications')
          .select('id, title, message, link, is_read, created_at')
          .eq('user_id', session.user.id).order('created_at', { ascending: false }).limit(10);
        if (error) { console.error('[Header] notifications:', error.message); return; }
        if (active) setNotifications(data || []);
      } catch (error) { console.error('[Header] notifications failed:', error); }
    }
    void loadNotifications();
    const intervalId = setInterval(() => { void loadNotifications(); }, 30000);
    return () => { active = false; clearInterval(intervalId); };
  }, [session]);

  const unreadCount = notifications.filter((item) => !item.is_read).length;

  async function markAllNotificationsRead() {
    if (!session || unreadCount === 0) return;
    const supabase = createClient();
    const { error } = await supabase.from('notifications').update({ is_read: true })
      .eq('user_id', session.user.id).eq('is_read', false);
    if (error) { console.error('[Header] mark all notifications read:', error.message); return; }
    setNotifications((items) => items.map((item) => ({ ...item, is_read: true })));
  }

  async function openNotification(item: any) {
    if (!item.is_read && session) {
      const supabase = createClient();
      const { error } = await supabase.from('notifications').update({ is_read: true })
        .eq('id', item.id).eq('user_id', session.user.id);
      if (!error) setNotifications((items) => items.map((notification) =>
        notification.id === item.id ? { ...notification, is_read: true } : notification
      ));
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
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/90 backdrop-blur dark:border-gray-800 dark:bg-gray-950/90">
      <div className="flex items-center gap-2 px-4 py-3">
        <button onClick={onMenu} className="rounded-lg border border-gray-300 p-2 lg:hidden dark:border-gray-700" aria-label="Menu">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {session ? (
            <>
              <Link href="/post-task" className="hidden rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-3 py-1.5 text-sm font-bold text-white shadow transition hover:opacity-90 sm:block">
                + {t('postTask')}
              </Link>
              {balance !== null && (
                <span className="rounded-full bg-green-100 px-3 py-1.5 text-sm font-bold text-green-700 dark:bg-green-900 dark:text-green-300">
                  {'
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold dark:border-gray-700">
                {lang === 'en' ? 'বাংলা' : 'EN'}
              </button>
              <ThemeToggle />
              <button onClick={logout} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700">{t('logout')}</button>
            </>
          ) : (
            <>
              <button onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold dark:border-gray-700">
                {lang === 'en' ? 'বাংলা' : 'EN'}
              </button>
              <ThemeToggle />
              <Link href="/login" className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700">{t('login')}</Link>
              <Link href="/signup" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white">{t('signup')}</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
 + balance.toFixed(2) + ' USDT'}
                </span>
              )}
              <div className="relative">
                <button type="button" onClick={() => setNotificationsOpen((value) => !value)}
                  aria-label={t('notifications')} aria-expanded={notificationsOpen}
                  className="relative rounded-lg border border-gray-300 p-2 dark:border-gray-700">
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
                  </svg>
                  {unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4 text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
                </button>
                {notificationsOpen && (
                  <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900">
                    <div className="flex items-center justify-between border-b border-gray-200 px-3 py-3 dark:border-gray-700">
                      <span className="font-bold">{t('notifications')}</span>
                      <button type="button" disabled={unreadCount === 0} onClick={markAllNotificationsRead}
                        className="text-xs font-semibold text-blue-600 disabled:opacity-40 dark:text-blue-400">{t('markAllRead')}</button>
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                      {notifications.length === 0 && <p className="p-4 text-sm text-gray-500">{t('noNotifications')}</p>}
                      {notifications.map((item) => (
                        <button key={item.id} type="button" onClick={() => openNotification(item)}
                          className={'block w-full border-b border-gray-100 px-3 py-3 text-left transition hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-800 ' + (!item.is_read ? 'bg-blue-50/70 dark:bg-blue-950/30' : '')}>
                          <span className="flex items-center gap-2 text-sm font-semibold">{!item.is_read && <span className="h-2 w-2 rounded-full bg-blue-600" />}{item.title || t('notifications')}</span>
                          <span className="mt-1 block text-xs text-gray-600 dark:text-gray-400">{item.message}</span>
                          <span className="mt-1 block text-[10px] text-gray-400">{new Date(item.created_at).toLocaleString()}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <button onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold dark:border-gray-700">
                {lang === 'en' ? 'বাংলা' : 'EN'}
              </button>
              <ThemeToggle />
              <button onClick={logout} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700">{t('logout')}</button>
            </>
          ) : (
            <>
              <button onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold dark:border-gray-700">
                {lang === 'en' ? 'বাংলা' : 'EN'}
              </button>
              <ThemeToggle />
              <Link href="/login" className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700">{t('login')}</Link>
              <Link href="/signup" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white">{t('signup')}</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
