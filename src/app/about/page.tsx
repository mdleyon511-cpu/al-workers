import type { Metadata } from 'next';
import { AboutContent } from '@/components/PublicPages';

export const metadata: Metadata = {
  title: 'About AL Workers',
  description: 'Learn about AL Workers, the online microtask marketplace connecting workers and advertisers through task publishing, proof submission and review.',
  alternates: { canonical: '/about' },
  robots: { index: true, follow: true },
  openGraph: { type: 'website', title: 'About AL Workers', description: 'Learn about the AL Workers online task marketplace.', url: 'https://al-workers.vercel.app/about', images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AL Workers — Your Digital Task Workspace' }] },
  twitter: { card: 'summary_large_image', title: 'About AL Workers', description: 'Learn about the AL Workers online task marketplace.', images: ['/twitter-image'] }
};
export default function AboutPage() { return <AboutContent />; }
