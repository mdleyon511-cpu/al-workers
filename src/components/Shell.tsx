'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';
import Header from './Header';
import { createClient } from '@/lib/supabase/client';
import { useEffect } from 'react';

export default function Shell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState<any>(null);
  const pathname = usePathname();

  const publicRoutes = ['/', '/login', '/signup', '/forgot-password'];
  const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith('/auth/');

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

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
          <a href="/support" className="mt-5 inline-flex items-center justify-center rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-red-700">
            Contact Support
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      {!isPublicRoute && <Sidebar open={open} onClose={() => setOpen(false)} />}

      <div className={'flex min-h-screen min-w-0 flex-col ' + (!isPublicRoute ? 'lg:pl-[264px]' : '')}>
        <Header onMenu={() => setOpen(true)} showMenu={!isPublicRoute} />
        <main className="al-main-content flex-1">
          <div key={pathname} className="al-page-enter min-h-full">{children}</div>
        </main>
        <footer className="al-site-footer">
          <span className="font-semibold text-[var(--al-text)]">AL Workers</span>
          <span className="mx-2 text-[var(--al-border)]">•</span>
          © {new Date().getFullYear()} — Earn with microtasks (USDT, BNB Smart Chain)
        </footer>
      </div>
    </div>
  );
}
