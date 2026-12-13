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
                  {'$' + balance.toFixed(2) + ' USDT'}
                </span>
              )}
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
