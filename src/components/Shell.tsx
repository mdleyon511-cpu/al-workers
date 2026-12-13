'use client';
import { useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import { createClient } from '@/lib/supabase/client';

export default function Shell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState<any>(null);

  useEffect(() => {
    const supabase = createClient();
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data, error } = await supabase.from('profiles').select('status, status_reason').eq('id', user.id).maybeSingle();
        if (error) { console.error('[Shell] status check:', error.message); return; }
        if (data && data.status === 'suspended') setBlocked(data);
      } catch (e) { console.error('[Shell]', e); }
    })();
  }, []);

  if (blocked) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-red-300 bg-red-50 p-8 text-center dark:border-red-800 dark:bg-red-950">
          <div className="text-4xl">⛔</div>
          <h1 className="mt-3 text-2xl font-bold text-red-700 dark:text-red-300">Account Suspended</h1>
          <p className="mt-2 text-sm text-red-600 dark:text-red-300">
            {blocked.status_reason ? 'Reason: ' + blocked.status_reason : 'Your account has been suspended by admin.'}
          </p>
          <p className="mt-2 text-xs text-red-500 dark:text-red-400">If you believe this is a mistake, contact support via a ticket on another account or email the admin.</p>
          <a href="/support" className="mt-4 inline-block rounded-lg bg-red-600 px-5 py-2 text-sm font-bold text-white">Contact Support</a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="lg:pl-64">
        <Header onMenu={() => setOpen(true)} />
        <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
        <footer className="border-t border-gray-200 py-6 text-center text-sm text-gray-500 dark:border-gray-800">
          AL Workers © 2026 — Earn with microtasks (USDT, BNB Smart Chain)
        </footer>
      </div>
    </div>
  );
}
