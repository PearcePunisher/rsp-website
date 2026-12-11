import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/portal', '/api/portal'] }],
    sitemap: 'https://www.roguesalad.co/sitemap.xml',
  };
}
