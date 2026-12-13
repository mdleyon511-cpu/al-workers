'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { isSuperAdminEmail } from '@/lib/profile';

const icons: Record<string, string> = {
  dashboard: 'M3 12l9-9 9 9M5 10v10h14V10',
  find: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35',
  mytask: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  withdraw: 'M12 19V5M5 12l7 7 7-7',
  addfund: 'M12 5v14M5 12h14',
  profile: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  referral: 'M17 20h5v-2a3 3 0 00-5.36-1.86M17 20H7m10 0v-2c0-.66-.13-1.3-.36-1.86M7 20H2v-2a3 3 0 015.36-1.86M7 20v-2c0-.66.13-1.3.36-1.86m0 0a5 5 0 019.28 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  support: 'M18.36 5.64a9 9 0 11-12.73 0M12 3v9',
  announcement: 'M11 5L6 9H2v6h4l5 4V5zM19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07',
  posttask: 'M12 4v16m8-8H4',
  rules: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  admin: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z'
};

function Icon({ path, className = 'h-5 w-5' }: { path: string; className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>
  );
}

export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const pathname = usePathname();
  const { t } = useLang();

  useEffect(() => {
    const supabase = createClient();
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        setSession(data.session);
      } catch (e) { console.error(e); }
    })();
  }, []);

  useEffect(() => {
    if (!session) { setProfile(null); return; }
    const supabase = createClient();
    (async () => {
      try {
        const { data, error } = await supabase.from('profiles').select('is_admin, admin_permissions').eq('id', session.user.id).maybeSingle();
        if (error) console.error('[Sidebar] profile fetch:', error.message);
        setProfile(data || null);
      } catch (e) { console.error('[Sidebar] profile fetch failed:', e); setProfile(null); }
    })();
  }, [session]);

  const isAdmin =
    isSuperAdminEmail(session?.user?.email) ||
    !!profile && (profile.is_admin || (Array.isArray(profile.admin_permissions) && profile.admin_permissions.length > 0));

  const main = [
    { href: '/dashboard', label: t('dashboard'), icon: icons.dashboard },
    { href: '/find-task', label: t('findTask'), icon: icons.find },
    { href: '/my-task', label: t('myTask'), icon: icons.mytask },
    { href: '/withdraw', label: t('withdraw'), icon: icons.withdraw },
    { href: '/add-fund', label: t('addFund'), icon: icons.addfund },
    { href: '/profile', label: t('profile'), icon: icons.profile },
    { href: '/referral', label: t('referral'), icon: icons.referral },
    { href: '/support', label: t('support'), icon: icons.support },
    { href: '/announcements', label: t('announcement'), icon: icons.announcement }
  ];

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={onClose} />}
      <aside className={'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-gray-200 bg-white transition-transform duration-200 dark:border-gray-800 dark:bg-gray-950 lg:translate-x-0 ' + (open ? 'translate-x-0' : '-translate-x-full')}>
        <div className="flex items-center gap-2 px-5 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="AL Workers" className="h-9 w-9 rounded-lg" />
          <span className="bg-gradient-to-r from-blue-600 to-cyan-500 bg-clip-text text-lg font-extrabold text-transparent">AL Workers</span>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {session && main.map((item) => (
            <Link key={item.href} href={item.href} onClick={onClose}
              className={'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ' + (pathname === item.href ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-700 dark:text-gray-300 dark:hover:bg-gray-800')}>
              <Icon path={item.icon} />
              {item.label}
            </Link>
          ))}
          {session && <div className="my-3 border-t border-gray-200 dark:border-gray-800" />}
          {session && (
            <Link href="/post-task" onClick={onClose}
              className={'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-bold transition-colors ' + (pathname === '/post-task' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow' : 'bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300')}>
              <Icon path={icons.posttask} />
              {t('postTask')}
            </Link>
          )}
          {session && (
            <Link href="/rules" onClick={onClose}
              className={'mt-auto flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ' + (pathname === '/rules' ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-700 dark:text-gray-300 dark:hover:bg-gray-800')}>
              <Icon path={icons.rules} />
              {t('rules')}
            </Link>
          )}
          {isAdmin && (
            <Link href="/admin" onClick={onClose}
              className={'mt-2 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-bold transition-colors ' + (pathname === '/admin' ? 'bg-red-600 text-white' : 'text-red-600 hover:bg-red-50 dark:hover:bg-red-950')}>
              <Icon path={icons.admin} />
              {t('adminPanel')}
            </Link>
          )}
        </nav>
      </aside>
    </>
  );
}
