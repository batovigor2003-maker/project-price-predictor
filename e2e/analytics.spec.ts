import { expect, test } from '@playwright/test';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
test.use({ httpCredentials: { username: 'test', password: 'test-only-password' } });
test('a concurrent delivery retry is counted once in PostgreSQL and on the dashboard', async ({
  page,
}) => {
  if (!process.env.DATABASE_URL?.endsWith('/checkbilet_test'))
    throw new Error('Test database required');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const tag = 'retry-' + randomUUID().slice(0, 6);
  try {
    await page.goto('/');
    const responses = await page.evaluate(
      async ({ key, tag }) => {
        const post = () =>
          fetch('/api/statistics', {
            method: 'POST',
            headers: { 'x-delivery-key': key },
            body: JSON.stringify({
              utm_source: 'vk',
              utm_content: tag,
              journey: true,
              funnel: true,
            }),
          });
        return (await Promise.all([post(), post()])).map((r) => r.status);
      },
      { key: randomUUID(), tag },
    );
    expect(responses).toEqual([204, 204]);
    const { rows } = await pool.query(
      "SELECT count FROM daily_utm_openings WHERE utm->>'utm_content'=$1",
      [tag],
    );
    expect(rows).toEqual([{ count: 1 }]);
    await page.goto('/analytics#product');
    const table = page.locator('section:visible .sources');
    await table.getByText('Социальные сети', { exact: true }).click();
    await table.getByText('VK', { exact: true }).click();
    await expect(page.getByRole('row').filter({ hasText: tag })).toContainText('1');
  } finally {
    await pool.end();
  }
});
test('internal QA visits do not enter product statistics', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/statistics')) sent.push(request.postData() ?? '');
  });
  await page.goto('/?utm_source=qa&utm_campaign=analytics');
  await page.getByRole('button', { name: 'Только основные' }).click();
  await page.getByLabel('Цена билета').fill('9500');
  await expect(page.getByLabel('Цена билета')).toHaveValue('9 500 ₽');
  expect(sent).toEqual([]);
});

test('switches reports and keeps the selected report when changing dates', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/analytics');
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
  await expect(page.locator('section:visible')).toHaveCount(1);
  await expect(page.locator('nav a')).toHaveCount(4);
  await expect(page.locator('section[aria-labelledby=overview]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Проверки · Чекбилет' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Визиты · Метрика' })).toBeVisible();
  await expect(
    page.getByText('Визиты с советом после собственной проверки', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Продукт', exact: true }).click();
  await expect(page.locator('section[aria-labelledby=product]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Воронка приложения · Чекбилет' })).toBeVisible();
  await expect(page.locator('section:visible .sources tfoot')).toBeVisible();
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
  await expect(page.getByRole('heading', { name: 'Средняя загрузка CPU по дням' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Дольше всего выше порога/ })).toBeVisible();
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
    if (!(await page.locator('header form').isVisible()))
      await page.locator('header summary').click();
    await page.getByRole('button', { name: label }).click();
    await page.locator('header summary').click();
    await expect(page.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true');
    expect(Date.parse(await to.inputValue()) - Date.parse(await from.inputValue())).toBe(
      (days - 1) * 86400000,
    );
  }
  await page.goto('/analytics?from=2025-01-01&to=2025-01-10#service');
  await page.locator('header summary').click();
  await page.getByRole('button', { name: 'Начало периода' }).click();
  await page.locator('[data-date="2025-01-01"]').click();
  await page.locator('[data-date="2025-01-10"]').click();
  await expect(page.locator('[data-date="2025-01-10"]')).toBeVisible();
  await expect(page.locator('[data-date="2025-01-05"]').locator('..')).toHaveAttribute(
    'data-from',
    'true',
  );
  await page.getByRole('button', { name: 'Показать' }).click();
  await expect(page.locator('section[aria-labelledby=service]')).toBeVisible();
  await expect(from).toHaveValue('2025-01-01');
  await expect(to).toHaveValue('2025-01-10');
});

test('selects a past day on a small screen and keeps future dates disabled', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/analytics?from=2025-01-01&to=2025-01-10');
  await page.locator('header summary').click();
  await page.getByRole('button', { name: 'Начало периода' }).click();
  await page.locator('[data-date="2025-01-05"]').click();
  await page.getByRole('button', { name: 'Показать' }).click();
  await expect(page.locator('header [name=from]')).toHaveValue('2025-01-05');
  await expect(page.locator('header [name=to]')).toHaveValue('2025-01-05');
  await page.locator('header summary').click();
  await page.getByRole('button', { name: 'Конец периода' }).click();
  await expect(page.locator('[data-date="2025-01-04"]')).toBeDisabled();
  for (let i = 0; i < 12; i++) await page.getByRole('button', { name: 'Следующий месяц' }).click();
  await expect(page.locator('[data-date="2026-01-06"]')).toBeDisabled();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);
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
  const opening = page.waitForResponse((response) => response.url().endsWith('/api/statistics'));
  await page.goto('/', { referer: 'https://www.google.com/search?q=private' });
  const response = await opening;
  expect(response.status()).toBe(204);
  expect(response.request().postDataJSON()).toEqual({
    source: 'google',
    sourceCoverage: true,
    funnel: true,
    journey: true,
    revised: true,
  });
  for (let count = 0; count < 2; count++) {
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/statistics'));
    await page.goto('/?utm_source=vk&utm_content=' + tag);
    expect((await saved).status()).toBe(204);
    expect(await page.evaluate(() => sessionStorage.getItem('checkbilet.campaign'))).toBeNull();
  }
  await page.goto('/analytics');
  await page.getByRole('link', { name: 'Продукт', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Google' })).toBeVisible();
  const table = page.locator('section:visible .sources');
  await table.getByText('Социальные сети', { exact: true }).click();
  const details = table.getByText('VK', { exact: true });
  const campaign = table.getByRole('row', { includeHidden: true }).filter({ hasText: tag });
  await expect(campaign).toBeHidden();
  await details.click();
  await expect(campaign).toBeVisible();
  await details.click();
  await expect(campaign).toBeHidden();
  const traffic = page.locator('article').filter({ hasText: 'Источники трафика' });
  await expect(traffic.getByRole('radio')).toHaveCount(0);
  await expect(traffic).not.toContainText('Метрика');
  await expect(table.getByRole('columnheader')).toHaveText([
    'Канал и площадка',
    'Открытия',
    'С отправкой',
    'Конверсия',
    'Доля',
  ]);
  await expect(traffic.getByRole('searchbox')).toHaveCount(0);
  await expect(traffic).not.toContainText('Поиск по меткам');
  await details.click();
  const row = page.getByRole('row').filter({ hasText: tag });
  await expect(
    page.locator('article').filter({ hasText: 'Источники трафика' }).locator('table'),
  ).toHaveCount(1);
  await expect(row.getByRole('cell')).toHaveText(['2', '0', '0 % · 2 из 2', /%/]);
});
