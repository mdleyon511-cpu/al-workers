'use client';
import { useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';

export default function Shell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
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
