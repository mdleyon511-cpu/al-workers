'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';
import Header from './Header';
import { createClient } from '@/lib/supabase/client';
import { WorkModeProvider } from '@/lib/work-mode';
import { PublicFooter } from '@/components/PublicPages';
import TelegramCommunity from '@/components/TelegramCommunity';

export default function Shell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState<any>(null);
  const pathname = usePathname();

  const publicRoutes = ['/', '/login', '/signup', '/forgot-password', '/about', '/how-it-works', '/faq', '/contact'];
  const isMarketingPage = ['/', '/about', '/how-it-works', '/faq', '/contact'].includes(pathname);
  const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith('/auth/');

  useEffect(() => {
    // Public pages do not need account-status lookups. Skipping this request
    // avoids competing with the homepage's initial session restoration.
    if (isPublicRoute) return;

    const supabase = createClient();
    let active = true;

    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || !active) return;

        const { data, error } = await supabase
          .from('profiles')
          .select('status, status_reason')
          .eq('id', user.id)
          .maybeSingle();

        if (error) {
          console.error('[Shell] status check:', error.message);
          return;
        }
        if (active && data?.status === 'suspended') setBlocked(data);
      } catch (error) {
        console.error('[Shell]', error);
      }
    })();

    return () => {
      active = false;
    };
  }, [isPublicRoute]);

  // Close the mobile drawer after navigation.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previousOverscroll = document.body.style.overscrollBehavior;
    const sidebar = document.querySelector<HTMLElement>('.al-app-sidebar');
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    document.body.classList.add('al-mobile-navigation-open');

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !sidebar) return;
      const focusable = Array.from(sidebar.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'))
        .filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const closeOnDesktop = () => {
      if (window.matchMedia('(min-width: 1024px)').matches) setOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', closeOnDesktop);
    sidebar?.querySelector<HTMLElement>('a[href], button:not([disabled])')?.focus({ preventScroll: true });

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', closeOnDesktop);
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousOverscroll;
      document.body.classList.remove('al-mobile-navigation-open');
      const trigger = document.getElementById('mobile-menu-trigger');
      if (trigger instanceof HTMLElement && trigger.getClientRects().length > 0) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  if (blocked) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-red-300 bg-red-50 p-8 text-center shadow-sm dark:border-red-800 dark:bg-red-950">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-2xl dark:bg-red-900">!</div>
          <h1 className="mt-4 text-2xl font-bold text-red-700 dark:text-red-300">Account Suspended</h1>
          <p className="mt-2 text-sm leading-relaxed text-red-600 dark:text-red-300">
            {blocked.status_reason ? 'Reason: ' + blocked.status_reason : 'Your account has been suspended by admin.'}
          </p>
          <p className="mt-3 text-xs leading-relaxed text-red-500 dark:text-red-400">
            If you believe this is a mistake, contact support via a ticket on another account or email the admin.
          </p>
          <Link href="/support" className="mt-5 inline-flex items-center justify-center rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-red-700">
            Contact Support
          </Link>
        </div>
      </div>
    );
  }

  return (
    <WorkModeProvider>
      <div className="min-h-screen">
        {!isPublicRoute && <Sidebar open={open} onClose={() => setOpen(false)} />}

        <div className={'flex min-h-screen min-w-0 flex-col ' + (!isPublicRoute ? 'lg:pl-[264px]' : '')}>
          {!isMarketingPage && <Header onMenu={() => setOpen(true)} menuOpen={open} showMenu={!isPublicRoute} />}
          <main className="al-main-content flex-1">
            <div key={pathname} className="al-page-enter min-h-full">{children}</div>
          </main>
          {isMarketingPage ? <PublicFooter /> : (
            <footer className="al-site-footer">
              <div className="al-site-footer-copy">
                <span className="font-semibold text-[var(--al-text)]">AL Workers</span>
                <span className="mx-2 text-[var(--al-border)]">•</span>
                © {new Date().getFullYear()} — Earn with microtasks (USDT, BNB Smart Chain)
              </div>
              <TelegramCommunity variant="compact" />
            </footer>
          )}
        </div>
      </div>
    </WorkModeProvider>
  );
}
