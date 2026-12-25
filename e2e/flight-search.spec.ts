import { expect, test } from '@playwright/test';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('searches and shows a forecast using the seeded PostgreSQL catalog', async ({ page }) => {
  const catalog = await page.request.get('/api/tickets');
  expect(catalog.ok()).toBe(true);
  expect(await catalog.json()).toMatchObject({
    source: 'database',
    tickets: expect.arrayContaining([expect.objectContaining({ originCode: 'MOW' })]),
  });

  await page.goto('/flights');
  const popularRoutes = page.getByRole('region', { name: 'Что ищут другие 👀' });
  const sochiRoute = popularRoutes.getByRole('button', { name: 'Москва — Сочи' });
  await expect(sochiRoute.getByText('🇷🇺', { exact: true })).toBeVisible();
  const forecast = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/forecast' &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Узнать прогноз' }).click();
  const response = await forecast;
  expect(response.ok()).toBe(true);
  const { forecasts } = await response.json();
  expect(Object.keys(forecasts)).toEqual(
    expect.arrayContaining([expect.stringMatching(/^database-/)]),
  );
  await expect(page.getByRole('heading', { name: /Москва.*Сочи/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Найдено 3 билета' })).toBeVisible();
  const heading = page.getByRole('heading', { name: /Москва.*Сочи/ });
  const box = (await heading.boundingBox())!;
  await page.touchscreen.tap(box.x + 10, box.y + 10);
  await expect(page.getByRole('button', { name: 'Узнать прогноз' })).toBeVisible({ timeout: 3000 });
});
