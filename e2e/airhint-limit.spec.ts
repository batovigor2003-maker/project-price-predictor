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
    await page.goto('/');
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
    await page.getByLabel('Цена найденного билета').fill('9500');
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
    await page.locator('form button[type=submit]').click();
    await expect(page.getByText('Прогноз временно недоступен', { exact: true })).toBeVisible();
    await expect(page.locator('meta[name=loader-seen]')).toHaveCount(1);
    await expect(page.getByLabel('Цена найденного билета')).toHaveValue('9 500 ₽');
  } finally {
    await db.end();
  }
});
