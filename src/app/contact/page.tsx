import type { Metadata } from 'next';
import { ContactContent } from '@/components/PublicPages';

export const metadata: Metadata = {
  title: 'Contact AL Workers Support',
  description: 'Find out how to contact AL Workers support through the account-based support ticket system.',
  alternates: { canonical: '/contact' },
  robots: { index: true, follow: true },
  openGraph: { type: 'website', title: 'Contact AL Workers', description: 'Contact AL Workers support through your account.', url: 'https://al-workers.vercel.app/contact', images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AL Workers — Your Digital Task Workspace' }] },
  twitter: { card: 'summary_large_image', title: 'Contact AL Workers', description: 'Contact AL Workers support through your account.', images: ['/twitter-image'] }
};
export default function ContactPage() { return <ContactContent />; }
