import type { MetadataRoute } from 'next';

const baseUrl = 'https://al-workers.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  const publicPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified,
      changeFrequency: 'daily',
      priority: 1.0
    },
    {
      url: `${baseUrl}/announcements`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.8
    },
    {
      url: `${baseUrl}/rules`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.6
    },
    {
      url: `${baseUrl}/login`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.5
    },
    {
      url: `${baseUrl}/signup`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.6
    },
    {
      url: `${baseUrl}/forgot-password`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.3
    }
  ];

  return publicPages;
}
