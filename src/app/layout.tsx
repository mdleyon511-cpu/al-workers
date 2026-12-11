import './globals.css';
import Navbar from '@/components/Navbar';

export const metadata = {
  title: 'AL Workers - Microtask Earning',
  description: 'AL Workers: USDT microtask earning platform'
};

const themeScript = "try{if(localStorage.theme==='dark'||(!('theme' in localStorage)&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}else{document.documentElement.classList.remove('dark')}}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100">
        <Navbar />
        <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
        <footer className="border-t border-gray-200 py-6 text-center text-sm text-gray-500 dark:border-gray-800">
          AL Workers © 2026 — Earn with microtasks (USDT, BNB Smart Chain)
        </footer>
      </body>
    </html>
  );
}
