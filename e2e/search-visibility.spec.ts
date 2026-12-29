import { expect, test } from '@playwright/test';

test('public metadata belongs to the home page and its reset variants only', async ({ page }) => {
  for (const path of ['/', '/?new=1', '/?new=1&expired=1']) {
    await page.goto(path);
    const html = await (await page.request.get(path)).text();
    const json = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/);
    expect(json).not.toBeNull();
    const graph = JSON.parse(json![1])['@graph'];
    const app = graph.find((item: { '@type': string }) => item['@type'] === 'WebApplication');
    expect(app.url).toBe('https://app.checkbilet.ru/');
    expect(app.description).toBe(
      await page.locator('meta[name="description"]').getAttribute('content'),
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://app.checkbilet.ru/',
    );
    await expect(page.locator('meta[name="yandex-verification"]')).toHaveCount(1);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      'https://app.checkbilet.ru/checkbilet.png',
    );
  }
  await page.goto('/privacy');
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
});
