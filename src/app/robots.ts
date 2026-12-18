import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/api/',
        '/auth/',
        '/dashboard',
        '/profile',
        '/wallet',
        '/withdraw',
        '/add-fund',
        '/my-task',
        '/post-task',
        '/find-task',
        '/support',
        '/reset-password',
        '/advertiser',
        '/referral'
      ]
    },
    sitemap: 'https://al-workers.vercel.app/sitemap.xml'
  };
}
