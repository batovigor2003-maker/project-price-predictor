import type { MetadataRoute } from 'next';

import { guides } from './guides/metadata';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: 'https://app.checkbilet.ru/' },
    ...Object.values(guides).map(({ alternates }) => ({ url: alternates.canonical })),
  ];
}
