import { expect, test } from '@playwright/test';
import { Pool } from 'pg';
import { createHash, randomUUID } from 'node:crypto';

test('counts anonymous events without a choice or identifying fields', async ({ page }) => {
  if (!process.env.DATABASE_URL?.endsWith('/checkbilet_test'))
    throw new Error('Test database required');
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await page.goto('/?utm_source=example');
    await expect(page.getByRole('region', { name: 'Настройки cookie' })).toBeVisible();
    const result = await page.evaluate(async () => {
      const post = (body: string) => fetch('/api/statistics', { method: 'POST', body });
      return [(await post('purchase')).status, (await post('purchase?utm_source=example')).status];
    });
    expect(result).toEqual([204, 400]);
    await expect
      .poll(async () => {
        const { rows } = await db.query(
          "SELECT * FROM daily_events WHERE day = (now() AT TIME ZONE 'Europe/Moscow')::date",
        );
        return (
          rows.some((row) => row.event === 'open' && row.count > 0) &&
          rows.some((row) => row.event === 'purchase' && row.count > 0)
        );
      })
      .toBe(true);
    expect(await page.evaluate(() => sessionStorage.getItem('checkbilet.campaign'))).toBeNull();
  } finally {
    await db.end();
  }
});

test('keeps the form usable and remembers refusal across visits', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  const banner = page.getByRole('region', { name: 'Настройки cookie' });
  await expect(banner).toBeVisible();
  const initial = await banner.boundingBox();
  await page.evaluate(() => window.scrollTo({ top: 160, behavior: 'instant' }));
  await expect(banner).toBeInViewport({ ratio: 1 });
  expect((await banner.boundingBox())!.y).toBeCloseTo(initial!.y);
  await page.getByRole('button', { name: 'Проверить цену' }).click({ trial: true, timeout: 1500 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(banner).toBeInViewport({ ratio: 1 });
  expect((await banner.boundingBox())!.y).toBeCloseTo(initial!.y);
  await page.getByLabel('Цена найденного билета').fill('9500');
  await page.getByLabel('Цена найденного билета').blur();
  await expect(banner.getByRole('link', { name: 'Подробнее' })).toHaveAttribute('href', '/consent');
  await expect(banner.getByRole('link', { name: 'Подробнее' })).toHaveCSS('font-weight', '400');
  await banner.getByRole('button', { name: 'Только основные' }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(banner).toBeHidden();
  await expect(page.getByLabel('Цена найденного билета')).toHaveValue(/9\s?500/);
  await page.getByRole('link', { name: 'О данных и cookie' }).click();
  await expect(page.getByText('Аналитика и реклама отключены', { exact: true })).toBeVisible();
});

test('accepts and revokes consent from the cookie page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Принять все' }).click();
  await expect(page.getByRole('region', { name: 'Настройки cookie' })).toBeHidden();
  const consent = (await page.context().cookies()).find(
    (item) => item.name === 'checkbilet-consent',
  );
  expect(consent?.httpOnly).toBe(true);
  expect(Math.round((consent!.expires - Date.now() / 1000) / 86400)).toBe(365);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Настройки cookie' })).toBeHidden();
  await page.getByRole('link', { name: 'О данных и cookie' }).click();
  await page.getByRole('button', { name: 'Отозвать согласие' }).click();
  await expect(page.getByText('Аналитика и реклама отключены', { exact: true })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Настройки cookie' })).toBeHidden();
});

test('only an active consent permits detailed check history', async ({ page }) => {
  if (!process.env.DATABASE_URL?.endsWith('/checkbilet_test'))
    throw new Error('Test database required');
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  const campaign = randomUUID();
  const address = '192.0.2.251';
  const client = createHash('sha256').update(address).digest('hex');
  try {
    await db.query(
      "INSERT INTO airhint_usage (client, day, attempts) VALUES ($1, (now() AT TIME ZONE 'Europe/Moscow')::date, 20) ON CONFLICT (client,day) DO UPDATE SET attempts=20",
      [client],
    );
    await page.goto('/');
    const check = async () => {
      const response = await page.request.post('/api/price-check', {
        headers: { x_checkbilet_forecast_client: address },
        data: {
          originCode: 'SVO',
          destinationCode: 'LED',
          airline: 'SU',
          departureDate: '2099-12-24',
          returnDate: null,
          price: '9500',
          utm: { utm_campaign: campaign },
        },
      });
      expect(response.status()).toBe(503);
      expect(await response.json()).toEqual({ code: 'daily_limit' });
    };
    const details = async () => {
      const result = await db.query(
        "SELECT amount_rub FROM price_checks WHERE utm->>'utm_campaign' = $1",
        [campaign],
      );
      return result.rows;
    };
    await check();
    expect(await details()).toEqual([]);
    await page.getByRole('button', { name: 'Принять все' }).click();
    await expect(page.getByRole('region', { name: 'Настройки cookie' })).toBeHidden();
    await check();
    expect(await details()).toEqual([{ amount_rub: 9500 }]);
    const grant = (await page.context().cookies()).find(
      (item) => item.name === 'checkbilet-consent',
    )!;
    await page.goto('/cookies');
    await page.getByRole('button', { name: 'Отозвать согласие' }).click();
    await expect(page.getByText('Аналитика и реклама отключены', { exact: true })).toBeVisible();
    await page.context().addCookies([grant]);
    await check();
    expect(await details()).toEqual([{ amount_rub: 9500 }]);
    await page.goto('/');
    await expect(page.getByRole('region', { name: 'Настройки cookie' })).toBeVisible();
  } finally {
    await db.end();
  }
});
