import { expect, test } from '@playwright/test';
test.use({ httpCredentials: { username: 'test', password: 'test-only-password' } });
test('switches reports and keeps the selected report when changing dates', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/analytics');
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
  await expect(page.locator('section:visible')).toHaveCount(1);
  await expect(page.locator('section[aria-labelledby=product]')).toBeVisible();
  await page.getByRole('link', { name: 'Бизнес' }).click();
  await expect(page.locator('section[aria-labelledby=business]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby=product]')).toBeHidden();
  await page.getByRole('button', { name: 'Вчера' }).click();
  await expect(page.locator('section[aria-labelledby=business]')).toBeVisible();
  const from = page.locator('[name=from]');
  const to = page.locator('[name=to]');
  await expect(from).toHaveValue(await to.inputValue());
  await page.getByRole('link', { name: 'Сервис' }).click();
  await expect(page.locator('section[aria-labelledby=service]')).toBeVisible();
  await page.getByRole('button', { name: 'Неделя' }).click();
  await expect(page.locator('section[aria-labelledby=service]')).toBeVisible();
  expect(Date.parse(await to.inputValue()) - Date.parse(await from.inputValue())).toBe(
    6 * 86400000,
  );
  await page.goBack();
  await expect(page.locator('section[aria-labelledby=service]')).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 900 });
  for (const [label, days] of [
    ['Сегодня', 1],
    ['Месяц', 30],
    ['Квартал', 90],
  ] as const) {
    await page.getByRole('button', { name: label }).click();
    await expect(page.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true');
    expect(Date.parse(await to.inputValue()) - Date.parse(await from.inputValue())).toBe(
      (days - 1) * 86400000,
    );
  }
  await from.fill('2025-01-01');
  await to.fill('2025-01-10');
  await page.getByRole('button', { name: 'Показать' }).click();
  await expect(page.locator('section[aria-labelledby=service]')).toBeVisible();
  await expect(from).toHaveValue('2025-01-01');
});
