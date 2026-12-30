import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import robots from '../src/app/robots';
import sitemap from '../src/app/sitemap';
import { landingLink } from '../price-predictor-landing/src/landing-link';
import { FORECASTS } from '../price-predictor-landing/src/data/forecast';
import config from '../next.config.mjs';

test('only the public application home and both guides are listed', () => {
  const home = 'https://app.checkbilet.ru/';
  expect(sitemap()).toEqual([
    { url: home },
    { url: home + 'guides/when-to-buy' },
    { url: home + 'guides/summer' },
  ]);
  expect(robots()).toEqual({
    rules: [
      { userAgent: '*', allow: '/' },
      ...['YandexAdditional', 'YandexAdditionalBot', 'OAI-SearchBot', 'PerplexityBot'].map(
        (userAgent) => ({ userAgent, disallow: '/privacy' }),
      ),
    ],
    sitemap: home + 'sitemap.xml',
  });
});

test('the public privacy policy can be crawled for its noindex directive', async () => {
  const rules = await config.headers();
  expect(rules).toContainEqual({
    source: '/privacy',
    headers: [{ key: 'X-Robots-Tag', value: 'noindex' }],
  });
  expect(readFileSync('src/components/legal-footer.tsx', 'utf8')).toContain('href="/privacy"');
  expect(readFileSync('price-predictor-landing/src/components/Footer.astro', 'utf8')).toContain(
    '"/privacy"',
  );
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

test('landing examples show probabilities and only supported advice', () => {
  expect(FORECASTS.map((example) => [example.probability, example.advice])).toEqual([
    ['78%', 'Можно подождать'],
    ['26%', 'Лучше купить сейчас'],
  ]);
  for (const example of FORECASTS) {
    expect(example.probability).toMatch(/^(100|[1-9]?[0-9])%$/);
    expect(['Можно подождать', 'Лучше купить сейчас']).toContain(example.advice);
  }
});

test('landing links identify direct visits and preserve valid campaign tags', () => {
  const app = 'https://app.checkbilet.ru/';
  const direct = 'utm_source=checkbilet&utm_medium=internal&utm_campaign=landing';
  expect(landingLink(app)).toBe(app + '?' + direct);
  expect(landingLink(app, '', 'https://www.google.com/search?q=private')).toBe(
    app + '?utm_source=google&utm_medium=organic&utm_campaign=landing',
  );
  expect(landingLink(app, '', 'https://private.example/path')).toBe(app + '?' + direct);
  expect(landingLink(app, '?utm_source=vk', 'https://google.com/')).toBe(app + '?utm_source=vk');
  expect(landingLink(app, '?utm_source=12345678&token=private')).toBe(app + '?' + direct);
  expect(landingLink(app, '?utm_source=vk&utm_campaign=summer&token=private')).toBe(
    app + '?utm_source=vk&utm_campaign=summer',
  );
});
