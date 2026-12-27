import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import robots from '../src/app/robots';
import sitemap from '../src/app/sitemap';
import config from '../next.config.mjs';

test('only the public application home is listed and canonical for reset links', () => {
  const home = 'https://app.checkbilet.ru/';
  expect(sitemap()).toEqual([{ url: home }]);
  expect(robots()).toEqual({
    rules: { userAgent: '*', allow: '/' },
    sitemap: home + 'sitemap.xml',
  });
});

test('technical and shared responses remain crawlable but carry noindex', async () => {
  const rules = await config.headers();
  for (const source of ['/api/:path*', '/health', '/forecast/:path*', '/search/:path*']) {
    expect(rules).toContainEqual({
      source,
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    });
  }
});

test('landing discovery files belong to the landing host only', () => {
  const path = 'price-predictor-landing/public/';
  expect(readFileSync(path + 'robots.txt', 'utf8')).toContain(
    'Sitemap: https://checkbilet.ru/sitemap.xml',
  );
  const xml = readFileSync(path + 'sitemap.xml', 'utf8');
  expect(xml.match(/<loc>[^<]+<\/loc>/g)).toEqual(['<loc>https://checkbilet.ru/</loc>']);
});

test('the release image includes the Next.js header configuration', () => {
  expect(readFileSync('.dockerignore', 'utf8').split(/\r?\n/)).toContain('!next.config.mjs');
});
