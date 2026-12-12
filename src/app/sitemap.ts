import { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://al-workers.vercel.app';
  return ['', '/login', '/signup', '/rules'].map((p) => ({
    url: base + p,
    lastModified: new Date()
  }));
}
