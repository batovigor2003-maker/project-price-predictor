import { expect, test } from '@playwright/test';
test.use({ httpCredentials: { username: 'test', password: 'test-only-password' } });
test('switches reports and keeps the selected report when changing dates', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/analytics');
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
  await expect(page.locator('section:visible')).toHaveCount(1);
  await expect(page.locator('nav a')).toHaveCount(4);
  await expect(page.locator('section[aria-labelledby=overview]')).toBeVisible();
  await expect(
    page.getByText('Визиты с советом после собственной проверки', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Продукт', exact: true }).click();
  await expect(page.locator('section[aria-labelledby=product]')).toBeVisible();
  await page.getByRole('link', { name: 'Бизнес' }).click();
  await expect(page.locator('section[aria-labelledby=business]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Travelpayouts · Авиасейлс' })).toBeVisible();
  await expect(page.getByText('Статистика Travelpayouts недоступна.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'РСЯ · Чекбилет' })).toBeVisible();
  await expect(page.getByText('Статистика РСЯ недоступна.')).toBeVisible();
  await expect(page.getByText('Показ баннера отключён.')).toBeVisible();
  await expect(page.getByText('Доход РСЯ', { exact: true })).toBeVisible();
  await expect(page.getByText('Запросы к API', { exact: true })).toBeHidden();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
  await expect(page.locator('section[aria-labelledby=product]')).toBeHidden();
  await page.locator('header summary').click();
  await page.getByRole('button', { name: 'Вчера' }).click();
  await expect(page.locator('section[aria-labelledby=business]')).toBeVisible();
  const from = page.locator('header [name=from]');
  const to = page.locator('header [name=to]');
  await expect(from).toHaveValue(await to.inputValue());
  await page.getByRole('link', { name: 'Сервис' }).click();
  await expect(page.locator('section[aria-labelledby=service]')).toBeVisible();
  await expect(page.getByText('Запросы к API', { exact: false })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Генерация ссылок Travelpayouts' })).toBeVisible();
  await page.locator('header summary').click();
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
    if (!(await from.isVisible())) await page.locator('header summary').click();
    await page.getByRole('button', { name: label }).click();
    await page.locator('header summary').click();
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

test('keeps the header and report aligned across tabs', async ({ page }) => {
  for (const width of [1350, 390]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto('/analytics');
    await page.evaluate(() => document.fonts.ready);
    const layout = () =>
      page.evaluate(() => {
        const top = (selector: string) =>
          document.querySelector(selector)!.getBoundingClientRect().top;
        return {
          heading: top('h1'),
          nav: top('nav'),
          report: Array.from(document.querySelectorAll('section'))
            .find((section) => section.offsetHeight)!
            .getBoundingClientRect().top,
        };
      });
    const before = await layout();
    await page.locator('header summary').click();
    const gap = await page.evaluate(
      () =>
        document.querySelector('form')!.getBoundingClientRect().top -
        document.querySelector('nav')!.getBoundingClientRect().bottom,
    );
    expect(gap).toBeGreaterThanOrEqual(16);
    await page.locator('header summary').click();
    for (const label of ['Бизнес', 'Сервис', 'Продукт']) {
      await page.getByRole('link', { name: label }).click();
      expect(await layout()).toEqual(before);
    }
  }
});

test('reports repeated tagged openings after refusing analytics', async ({ page }) => {
  const tag = 'campaign-' + Date.now().toString(36);
  await page.goto('/');
  await page.getByRole('button', { name: 'Только основные' }).click();
  await expect(page.getByRole('region', { name: 'Настройки cookie' })).toBeHidden();
  for (let count = 0; count < 2; count++) {
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/statistics'));
    await page.goto('/?utm_source=vk&utm_content=' + tag);
    expect((await saved).status()).toBe(204);
    expect(await page.evaluate(() => sessionStorage.getItem('checkbilet.campaign'))).toBeNull();
  }
  await page.goto('/analytics');
  await page.getByRole('link', { name: 'Продукт', exact: true }).click();
  await page.getByRole('searchbox').fill(tag);
  await page.getByRole('button', { name: 'Найти' }).click();
  const row = page.getByRole('row').filter({ hasText: tag });
  await expect(row.getByRole('cell')).toHaveText(['2', '0', /\d{2}\.\d{2}\.\d{4}/]);
});
