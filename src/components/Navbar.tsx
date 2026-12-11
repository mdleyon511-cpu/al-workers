'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import ThemeToggle from './ThemeToggle';

export default function Navbar() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) { setProfile(null); return; }
    const supabase = createClient();
    supabase.from('profiles').select('username, balance, is_admin, status').eq('id', session.user.id).single()
      .then(({ data }) => setProfile(data));
  }, [session]);

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  const links = [
    { href: '/dashboard', label: 'ড্যাশবোর্ড' },
    { href: '/find-task', label: 'Find Task' },
    { href: '/post-task', label: 'Post Task' },
    { href: '/my-task', label: 'My Task' },
    { href: '/withdraw', label: 'Withdraw' },
    { href: '/add-fund', label: 'Add Fund' },
    { href: '/profile', label: 'Profile' },
    { href: '/support', label: 'Support' },
    { href: '/announcements', label: 'Announcement' },
    { href: '/rules', label: 'Rules' }
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/90 backdrop-blur dark:border-gray-800 dark:bg-gray-950/90">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-3">
        <Link href="/" className="mr-2 text-lg font-extrabold text-blue-600 dark:text-blue-400">AL Workers</Link>
        {session && profile && (
          <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-bold text-green-700 dark:bg-green-900 dark:text-green-300">
            💰 {Number(profile.balance).toFixed(2)} USDT
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {session ? (
            <>
              {profile?.is_admin && (
                <Link href="/admin" className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white">Admin</Link>
              )}
              <button onClick={logout} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700">Logout</button>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700">Login</Link>
              <Link href="/signup" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white">Create Account</Link>
            </>
          )}
        </div>
      </div>
      {session && (
        <nav className="mx-auto flex max-w-5xl flex-wrap gap-1 px-4 pb-2 text-sm">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-2 py-1 hover:bg-gray-100 dark:hover:bg-gray-800">{l.label}</Link>
          ))}
        </nav>
      )}
    </header>
  );
}
