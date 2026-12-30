import { expect, test } from '@playwright/test';
import { randomInt, createHash } from 'node:crypto';
import { Pool } from 'pg';

test('a full daily allowance blocks a new price check', async ({ page }) => {
  if (!process.env.DATABASE_URL?.endsWith('/checkbilet_test'))
    throw new Error('Test database required');
  const address = '192.0.2.' + randomInt(1, 255);
  const client = createHash('sha256').update(address).digest('hex');
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await db.query(
      "insert into airhint_usage (client,day,attempts) values ($1,(clock_timestamp() at time zone 'Europe/Moscow')::date,20) on conflict (client,day) do update set attempts=20",
      [client],
    );
    await page.setExtraHTTPHeaders({ x_checkbilet_forecast_client: address });
    const tag = 'limit-' + Date.now().toString(36);
    await page.goto('/?utm_source=vk&utm_content=' + tag);
    await page.getByRole('button', { name: 'Только основные' }).click();
    for (const code of ['SVO', 'AER']) {
      const field = page.getByPlaceholder('Город или аэропорт').nth(code === 'SVO' ? 0 : 1);
      await field.fill(code);
      await page
        .getByRole('option', { name: new RegExp(code) })
        .first()
        .click();
    }
    await page.keyboard.press('Escape');
    await page.getByPlaceholder('Название или код').click();
    await page.getByPlaceholder('Название или код').fill('SU');
    await page.getByRole('option', { name: /SU/ }).first().click();
    await page.getByLabel('Цена билета').fill('9500');
    await page.evaluate(() => {
      const shown = document.createElement('meta');
      shown.name = 'loader-seen';
      const observer = new MutationObserver(() => {
        if (
          document.querySelector('[role="status"] .forecast-plane') &&
          document.querySelectorAll('.forecast-dots i').length === 3
        ) {
          document.head.append(shown);
          observer.disconnect();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    const sent = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/statistics') &&
        response.request().postData()?.includes('"event":"submit"') === true,
    );
    await page.locator('form button[type=submit]').click();
    expect((await sent).status()).toBe(204);
    await expect(page.getByText('Прогноз временно недоступен', { exact: true })).toBeVisible();
    await expect(page.locator('meta[name=loader-seen]')).toHaveCount(1);
    await expect(page.getByLabel('Цена билета')).toHaveValue('9 500 ₽');
    await page.locator('form button[type=submit]').click();
    await expect(page.getByText('Прогноз временно недоступен', { exact: true })).toBeVisible();
    const { rows } = await db.query('SELECT count FROM daily_events WHERE event=$1', [
      'submit_utm:' + JSON.stringify({ utm_source: 'vk', utm_content: tag }),
    ]);
    expect(rows).toEqual([{ count: 1 }]);
    const restoredTag = 'restored-' + Date.now().toString(36);
    await page.goto('/?utm_source=google&utm_medium=cpc&utm_content=' + restoredTag);
    await expect(page.getByLabel('Цена билета')).toHaveValue('9 500 ₽');
    const submitted = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/statistics') &&
        response.request().postData()?.includes('"event":"submit"') === true,
    );
    await page.locator('form button[type=submit]').click();
    const response = await submitted;
    expect(response.status()).toBe(204);
    expect(response.request().postDataJSON()).toMatchObject({
      journey: true,
      prefilled: true,
      utm_source: 'google',
      utm_medium: 'cpc',
    });
    const saved = await db.query('SELECT count FROM daily_events WHERE event=$1', [
      'submit_utm:' +
        JSON.stringify({ utm_source: 'google', utm_medium: 'cpc', utm_content: restoredTag }),
    ]);
    expect(saved.rows).toEqual([{ count: 1 }]);
  } finally {
    await db.end();
  }
});
