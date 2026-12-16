'use client';

import { useSyncExternalStore } from 'react';

function getDarkMode() {
  return document.documentElement.classList.contains('dark');
}

function subscribeToTheme(onChange: () => void) {
  window.addEventListener('al-theme-change', onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener('al-theme-change', onChange);
    window.removeEventListener('storage', onChange);
  };
}

export default function ThemeToggle() {
  const dark = useSyncExternalStore(subscribeToTheme, getDarkMode, () => false);

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.theme = next ? 'dark' : 'light';
    } catch (error) {
      console.warn('[theme] could not save theme preference:', error);
    }
    window.dispatchEvent(new Event('al-theme-change'));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="al-icon-button al-theme-toggle"
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark}
    >
      {dark ? (
        <svg className="h-4 w-4 text-amber-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path strokeLinecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l-1.42 1.42m11.3-11.3 1.42-1.42" />
        </svg>
      ) : (
        <svg className="h-4 w-4 text-slate-600 dark:text-slate-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.5 15.2A8.5 8.5 0 018.8 3.5 8.5 8.5 0 1020.5 15.2z" />
        </svg>
      )}
    </button>
  );
}
