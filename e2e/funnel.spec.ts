import { expect, test } from '@playwright/test';

test.use({ httpCredentials: { username: 'test', password: 'test-only-password' } });

for (const consent of [false, true]) {
  test(
    'landing entry with app analytics ' + (consent ? 'accepted' : 'declined'),
    async ({ page }) => {
      test.skip(process.env.ENABLE_FUNNEL !== '1', 'Run with ENABLE_FUNNEL=1');
      if (!process.env.DATABASE_URL?.endsWith('/checkbilet_test'))
        throw new Error('Test database required');
      const landing = 'https://checkbilet.ru';
      const segment = 'vk.cpc.landing';
      const post = (event: string) =>
        page.request.post('/api/funnel', {
          headers: { origin: landing, 'sec-fetch-site': 'same-site', 'content-type': 'text/plain' },
          data: JSON.stringify({ event, segment }),
        });
      const view = await post('view');
      expect(view.status()).toBe(204);
      expect(view.headers()['set-cookie']).toBeUndefined();
      expect((await post('click')).status()).toBe(204);
      if (consent) expect((await post('link')).status()).toBe(204);
      const opened = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/funnel') &&
          response.request().postDataJSON().event === 'open',
      );
      await page.goto('/?utm_source=vk&utm_medium=cpc&utm_campaign=landing', {
        referer: landing + '/',
      });
      const response = await opened;
      expect(response.status()).toBe(204);
      expect((await response.request().allHeaders()).cookie).toBeUndefined();
      if (consent) {
        const linked = page.waitForResponse(
          (r) =>
            r.url().endsWith('/api/funnel') && r.request().postDataJSON().event === 'linked_open',
        );
        await page.getByRole('button', { name: 'Принять все' }).click();
        expect((await linked).status()).toBe(204);
      } else {
        await page.getByRole('button', { name: 'Только основные' }).click();
        expect((await page.context().cookies()).some((c) => c.name.includes('funnel'))).toBe(false);
      }
      await page.goto('/analytics#product');
      const report = page.locator('article').filter({ hasText: 'Воронка по источникам' });
      await expect(report).toContainText('VK');
      await expect(report).toContainText('Переходы с согласием');
      await expect(report).toContainText('Первые данные с');
    },
  );
}
