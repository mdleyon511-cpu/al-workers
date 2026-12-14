import './globals.css';
import Shell from '@/components/Shell';
import { LanguageProvider } from '@/lib/i18n';

export const metadata = {
  title: 'AL Workers — Microtask Marketplace',
  description: 'Find microtasks, earn USDT, and launch campaigns with AL Workers.',
  applicationName: 'AL Workers',
  icons: { icon: '/icon.png' }
};

const themeScript = "try{if(localStorage.theme==='dark'||(!('theme' in localStorage)&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}else{document.documentElement.classList.remove('dark')}}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <LanguageProvider>
          <Shell>{children}</Shell>
        </LanguageProvider>
      </body>
    </html>
  );
}
