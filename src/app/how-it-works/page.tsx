import type { Metadata } from 'next';
import { HowItWorksContent } from '@/components/PublicPages';

export const metadata: Metadata = {
  title: 'How AL Workers Works',
  description: 'See the separate steps workers follow to complete tasks and advertisers use to publish tasks and review submissions.',
  alternates: { canonical: '/how-it-works' },
  robots: { index: true, follow: true },
  openGraph: { type: 'website', title: 'How AL Workers Works', description: 'Understand the worker and advertiser workflows.', url: 'https://al-workers.vercel.app/how-it-works', images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AL Workers — Your Digital Task Workspace' }] },
  twitter: { card: 'summary_large_image', title: 'How AL Workers Works', description: 'Understand the worker and advertiser workflows.', images: ['/twitter-image'] }
};
export default function HowItWorksPage() { return <HowItWorksContent />; }
