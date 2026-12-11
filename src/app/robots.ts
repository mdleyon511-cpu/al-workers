import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/api/',
        '/dashboard',
        '/find-task',
        '/post-task',
        '/my-task',
        '/withdraw',
        '/add-fund',
        '/profile',
        '/support'
      ]
    },
    sitemap: 'https://al-workers.vercel.app/sitemap.xml'
  };
}
