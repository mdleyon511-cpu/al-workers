import type { MetadataRoute } from 'next';

const baseUrl = 'https://al-workers.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: baseUrl,
      changeFrequency: 'weekly',
      priority: 1
    },
    {
      url: `${baseUrl}/announcements`,
      changeFrequency: 'weekly',
      priority: 0.7
    },
    {
      url: `${baseUrl}/rules`,
      changeFrequency: 'monthly',
      priority: 0.6
    },
    {
      url: `${baseUrl}/signup`,
      changeFrequency: 'yearly',
      priority: 0.5
    },
    {
      url: `${baseUrl}/login`,
      changeFrequency: 'yearly',
      priority: 0.4
    }
  ];
}
