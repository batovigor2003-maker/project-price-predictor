import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/' },
      ...['YandexAdditional', 'YandexAdditionalBot', 'OAI-SearchBot', 'PerplexityBot'].map(
        (userAgent) => ({ userAgent, disallow: '/privacy' }),
      ),
    ],
    sitemap: 'https://app.checkbilet.ru/sitemap.xml',
  };
}
