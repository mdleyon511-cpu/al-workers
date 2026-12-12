'use client';
// Legacy navbar (replaced by Sidebar + Header). Kept as a simple auth-aware bar.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import ThemeToggle from './ThemeToggle';
import { useLang } from '@/lib/i18n';

export default function Navbar() {
  const [session, setSession] = useState<any>(null);
  const router = useRouter();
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

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  return (
    <header className="border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950">
      <div className="flex items-center gap-2 px-4 py-3">
        <Link href="/" className="font-extrabold text-blue-600 dark:text-blue-400">AL Workers</Link>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {session ? (
            <button onClick={logout} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700">{t('logout')}</button>
          ) : (
            <>
              <Link href="/login" className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700">{t('login')}</Link>
              <Link href="/signup" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white">{t('signup')}</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
