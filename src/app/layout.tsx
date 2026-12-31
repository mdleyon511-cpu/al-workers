import './globals.css';
import type { Metadata } from 'next';
import Shell from '@/components/Shell';
import { LanguageProvider } from '@/lib/i18n';

const siteUrl = 'https://al-workers.vercel.app/';
const siteTitle = 'AL Workers — Your Digital Task Workspace';
const siteDescription = 'AL Workers is an online microtask marketplace. Advertisers publish tasks with clear instructions, and workers complete them, submit proof and track approved rewards in their account.';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: siteTitle, template: '%s | AL Workers' },
  description: siteDescription,
  applicationName: 'AL Workers',
  alternates: { canonical: '/' },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } },
  openGraph: { type: 'website', locale: 'en_US', siteName: 'AL Workers', title: siteTitle, description: siteDescription, url: siteUrl, images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AL Workers — Your Digital Task Workspace' }] },
  twitter: { card: 'summary_large_image', title: siteTitle, description: siteDescription, images: ['/twitter-image'] },
  icons: { icon: '/icon.png', shortcut: '/icon.png', apple: '/logo.png' }
};

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': siteUrl + '#organization', name: 'AL Workers', url: siteUrl, logo: siteUrl + 'logo.png' },
    { '@type': 'WebSite', '@id': siteUrl + '#website', name: 'AL Workers', url: siteUrl, publisher: { '@id': siteUrl + '#organization' } }
  ]
};
const themeScript = "try{if(localStorage.theme==='dark'||(!('theme' in localStorage)&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}else{document.documentElement.classList.remove('dark')}}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning>
    <head>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <script dangerouslySetInnerHTML={{ __html: themeScript }} />
    </head>
    <body className="min-h-screen antialiased"><LanguageProvider><Shell>{children}</Shell></LanguageProvider></body>
  </html>;
}
