import type { Metadata } from 'next';
import { FaqContent } from '@/components/PublicPages';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions',
  description: 'Answers about AL Workers, worker tasks, advertiser campaigns, proof review, wallet activity and support.',
  alternates: { canonical: '/faq' },
  robots: { index: true, follow: true },
  openGraph: { type: 'website', title: 'AL Workers FAQ', description: 'Find answers about using the AL Workers task marketplace.', url: 'https://al-workers.vercel.app/faq', images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AL Workers — Your Digital Task Workspace' }] },
  twitter: { card: 'summary_large_image', title: 'AL Workers FAQ', description: 'Find answers about using the AL Workers task marketplace.', images: ['/twitter-image'] }
};
export default function FaqPage() { return <FaqContent />; }
