'use client';
import { useEffect, useState } from 'react';

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.theme = next ? 'dark' : 'light';
  }

  return (
    <button onClick={toggle} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700" title="Dark / Light mode">
      {dark ? '☀️ Light' : '🌙 Dark'}
    </button>
  );
}
