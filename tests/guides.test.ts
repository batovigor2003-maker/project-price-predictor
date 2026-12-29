import { expect, test } from 'vitest';
import sitemap from '../src/app/sitemap';
import { guides } from '../src/app/guides/metadata';

test.each(['when-to-buy', 'summer'] as const)('public guide %s has one indexable URL', (slug) => {
  const url = 'https://app.checkbilet.ru/guides/' + slug;
  expect(sitemap()).toContainEqual({ url });
  expect(guides[slug]).toMatchObject({
    alternates: { canonical: url },
    description: expect.any(String),
  });
  expect(guides[slug]).not.toHaveProperty('robots.index', false);
});
