import './globals.css';
import type { Metadata } from 'next';
import Shell from '@/components/Shell';
import { LanguageProvider } from '@/lib/i18n';

const siteTitle = 'AL Workers — Microtask Marketplace';
const siteDescription = 'Find microtasks, earn USDT, and launch campaigns with AL Workers.';
const siteUrl = 'https://al-workers.vercel.app/';

export const metadata: Metadata = {
  title: siteTitle,
  description: siteDescription,
  applicationName: 'AL Workers',
  openGraph: {
    type: 'website',
    siteName: 'AL Workers',
    title: siteTitle,
    description: siteDescription,
    url: siteUrl
  },
  icons: {
    icon: '/icon.png',
    shortcut: '/icon.png',
    apple: '/logo.png'
  }
};

const websiteStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'AL Workers',
  alternateName: ['AL Workers Microtask Marketplace', 'al-workers.vercel.app'],
  url: siteUrl
};

const themeScript = "try{if(localStorage.theme==='dark'||(!('theme' in localStorage)&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}else{document.documentElement.classList.remove('dark')}}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteStructuredData) }} />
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
