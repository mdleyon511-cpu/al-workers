'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { isSuperAdminEmail } from '@/lib/profile';

const icons: Record<string, string> = {
  dashboard: 'M3 12l9-9 9 9M5 10v10h14V10',
  advertiser: 'M3 4h18v16H3zM7 8h10M7 12h4m-4 4h10',
  find: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35',
  mytask: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  wallet: 'M3 7.5A2.5 2.5 0 015.5 5H20v14H5.5A2.5 2.5 0 013 16.5zM3 9h17M16 13h.01',
  withdraw: 'M12 19V5M5 12l7 7 7-7',
  addfund: 'M12 5v14M5 12h14',
  profile: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  referral: 'M17 20h5v-2a3 3 0 00-5.36-1.86M17 20H7m10 0v-2c0-.66-.13-1.3-.36-1.86M7 20H2v-2a3 3 0 015.36-1.86M7 20v-2c0-.66.13-1.3.36-1.86m0 0a5 5 0 019.28 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  support: 'M18.36 5.64a9 9 0 11-12.73 0M12 3v9',
  announcement: 'M11 5L6 9H2v6h4l5 4V5zM19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07',
  posttask: 'M12 4v16m8-8H4',
  rules: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a2 2 0 01.707.293l5.414 5.414a2 2 0 01.293.707V19a2 2 0 01-2 2z',
  admin: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z'
};

function Icon({ path, className = 'h-5 w-5' }: { path: string; className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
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
    let active = true;

    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (active) setSession(data.session);
      } catch (error) {
        console.error('[Sidebar] session:', error);
      }
    })();

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setProfile(null);
      return;
    }

    const supabase = createClient();
    let active = true;

    (async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('is_admin, admin_permissions')
          .eq('id', session.user.id)
          .maybeSingle();

        if (error) console.error('[Sidebar] profile fetch:', error.message);
        if (active) setProfile(data || null);
      } catch (error) {
        console.error('[Sidebar] profile fetch failed:', error);
        if (active) setProfile(null);
      }
    })();

    return () => {
      active = false;
    };
  }, [session]);

  const isAdmin =
    isSuperAdminEmail(session?.user?.email) ||
    (!!profile && (profile.is_admin || (Array.isArray(profile.admin_permissions) && profile.admin_permissions.length > 0)));

  const main = [
    { href: '/dashboard', label: t('dashboard'), icon: icons.dashboard },
    { href: '/find-task', label: t('findTask'), icon: icons.find },
    { href: '/advertiser', label: t('advertiserDashboard'), icon: icons.advertiser },
    { href: '/my-task', label: t('myTask'), icon: icons.mytask },
    { href: '/wallet', label: t('wallet'), icon: icons.wallet },
    { href: '/withdraw', label: t('withdraw'), icon: icons.withdraw },
    { href: '/add-fund', label: t('addFund'), icon: icons.addfund },
    { href: '/profile', label: t('profile'), icon: icons.profile },
    { href: '/referral', label: t('referral'), icon: icons.referral },
    { href: '/support', label: t('support'), icon: icons.support },
    { href: '/announcements', label: t('announcement'), icon: icons.announcement }
  ];

  function isActive(href: string) {
    if (href === '/admin') return pathname === href || pathname.startsWith('/admin/');
    return pathname === href || pathname.startsWith(href + '/');
  }

  const linkClass = (href: string) =>
    'al-sidebar-link' + (isActive(href) ? ' al-sidebar-link-active' : '');

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          className="al-sidebar-backdrop fixed inset-0 z-40 cursor-default bg-slate-950/55 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
        />
      )}

      <aside role={open ? 'dialog' : undefined} aria-modal={open ? true : undefined} aria-label={open ? 'Mobile navigation' : undefined} className={'al-app-sidebar transform ' + (open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0')}>
        <div className="al-sidebar-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="AL Workers" className="h-10 w-10 rounded-xl object-cover shadow-sm" />
          <div className="min-w-0">
            <span className="al-sidebar-brand-name">AL Workers</span>
            <span className="al-sidebar-brand-caption">MICROTASK MARKETPLACE</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Close navigation" className="al-icon-button ml-auto lg:hidden">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {session && (
          <nav id="primary-navigation" aria-label="Main navigation" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3 pt-5">
            <div className="space-y-1">
              {main.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  aria-current={isActive(item.href) ? 'page' : undefined}
                  className={linkClass(item.href)}
                >
                  <Icon path={item.icon} className="h-[18px] w-[18px] shrink-0" />
                  <span className="min-w-0 flex-1">{item.label}</span>
                  {isActive(item.href) && <span className="h-1.5 w-1.5 rounded-full bg-white/90" />}
                </Link>
              ))}
            </div>

            <div className="al-sidebar-bottom mt-auto">
              <Link
                href="/post-task"
                onClick={onClose}
                aria-current={isActive('/post-task') ? 'page' : undefined}
                className={isActive('/post-task') ? 'al-sidebar-link al-sidebar-link-active' : 'al-sidebar-action'}
              >
                <Icon path={icons.posttask} className="h-[18px] w-[18px] shrink-0" />
                <span>{t('postTask')}</span>
              </Link>

              <Link
                href="/rules"
                onClick={onClose}
                aria-current={isActive('/rules') ? 'page' : undefined}
                className={linkClass('/rules')}
              >
                <Icon path={icons.rules} className="h-[18px] w-[18px] shrink-0" />
                <span>{t('rules')}</span>
              </Link>

              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={onClose}
                  aria-current={isActive('/admin') ? 'page' : undefined}
                  className={linkClass('/admin')}
                >
                  <Icon path={icons.admin} className="h-[18px] w-[18px] shrink-0" />
                  <span>{t('adminPanel')}</span>
                </Link>
              )}
            </div>
          </nav>
        )}

        {!session && <div className="flex-1" />}
      </aside>
    </>
  );
}
