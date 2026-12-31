import type { MetadataRoute } from 'next';

const baseUrl = 'https://al-workers.vercel.app';
const publicContentUpdated = new Date('2026-12-31T12:30:00.000Z');

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: baseUrl, lastModified: publicContentUpdated, changeFrequency: 'weekly', priority: 1 },
    { url: baseUrl + '/about', lastModified: publicContentUpdated, changeFrequency: 'monthly', priority: 0.7 },
    { url: baseUrl + '/how-it-works', lastModified: publicContentUpdated, changeFrequency: 'monthly', priority: 0.8 },
    { url: baseUrl + '/faq', lastModified: publicContentUpdated, changeFrequency: 'monthly', priority: 0.7 },
    { url: baseUrl + '/contact', lastModified: publicContentUpdated, changeFrequency: 'monthly', priority: 0.5 },
    { url: baseUrl + '/rules', changeFrequency: 'monthly', priority: 0.5 },
    { url: baseUrl + '/announcements', changeFrequency: 'weekly', priority: 0.5 }
  ];
}
