import { Pool } from 'pg';
import { expect, test } from '@playwright/test';

test('places the heading above the form and four photo covers below it', async ({ page }) => {
  await page.goto('/');
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const form = page.locator('form');
    const covers = page.getByRole('region', { name: 'Сторис' }).getByRole('button');
    await expect(covers).toHaveText(['', '', '', '']);
    expect(
      await covers
        .first()
        .locator('.story-icon')
        .evaluate((el) => getComputedStyle(el).outlineWidth),
    ).toBe('2px');
    await expect(covers.nth(1)).toHaveAccessibleName('Куда слетать?');

    const heading = await page
      .getByRole('heading', { name: 'Покупать сейчас или подождать?' })
      .boundingBox();
    const card = await form.boundingBox();
    const dates = await page
      .locator('.date-fields button')
      .evaluateAll((fields) => fields.map((field) => field.getBoundingClientRect().top));
    expect(dates[0]).toBe(dates[1]);
    const first = await covers.first().boundingBox();
    const last = await covers.last().boundingBox();
    expect(heading!.y + heading!.height).toBeLessThan(card!.y);
    expect(first!.y).toBeGreaterThan(card!.y + card!.height);
    expect(first!.y).toEqual(last!.y);
    expect(last!.x + last!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.setViewportSize({ width: 390, height: 680 });
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(680);
  await page.getByRole('button', { name: 'Куда слетать?' }).click();
  await page.getByRole('button', { name: 'Проверить цену' }).last().click();
  await expect(page.getByLabel('Куда', { exact: true })).toHaveValue(/Сочи/);
});

test('shows a single forecast card and keeps the second action below the first screen', async ({
  page,
}) => {
  if (!process.env.DATABASE_URL?.endsWith('/checkbilet_test'))
    throw new Error('Test database required');
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  const fare = {
    originCode: 'SVO',
    destinationCode: 'LED',
    airline: 'SU',
    departureDate: '2099-12-24',
    returnDate: null,
    amount: 86000,
  };
  const result = {
    forecast: { suggestion: 'Buy', dropProbability: 32 },
    historicalRange: { min: 5000, max: 10000 },
  };
  const {
    rows: [{ id }],
  } = await db.query(
    'INSERT INTO shared_forecasts(fare,original_result,latest_result) VALUES ($1,$2,$2) RETURNING id',
    [fare, result],
  );
  try {
    await page.goto('/forecast/' + id);
    const card = page.locator('.price-forecast-card');
    await expect(card).toContainText('Лучше купить сейчас');
    await expect(card).toContainText('32%');
    await expect(card.locator('.probability-track span')).toHaveCount(10);
    await expect(card).toContainText('Цена вряд ли снизится');
    await expect(card).toContainText('Дороже обычного для этого рейса');
    await expect(card).toContainText('Цена найденного билета');
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => document.fonts.ready);
      const buy = await page.getByRole('link', { name: 'Купить билет на Авиасейлс' }).boundingBox();
      const another = await page
        .getByRole('button', { name: 'Проверить другой билет' })
        .boundingBox();
      expect(buy!.y + buy!.height).toBeLessThanOrEqual(844);
      expect(another!.y).toBeGreaterThanOrEqual(844);
      expect(another!.y - buy!.y - buy!.height).toBeLessThanOrEqual(16);
      await expect(card.getByText('для этого рейса', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    const history = card.locator('.price-history-track > span');
    const historyColors = () =>
      history.evaluateAll((items) => items.map((item) => getComputedStyle(item).backgroundColor));
    const originalColors = await historyColors();
    for (const [dropProbability, color] of [
      [0, 'red'],
      [30, 'red'],
      [30.5, 'yellow'],
      [31, 'yellow'],
      [69, 'yellow'],
      [69.9, 'yellow'],
      [70, 'green'],
      [76, 'green'],
      [100, 'green'],
    ] as const) {
      for (const suggestion of ['Buy', 'Wait']) {
        await db.query('UPDATE shared_forecasts SET latest_result=$1 WHERE id=$2', [
          { ...result, forecast: { suggestion, dropProbability } },
          id,
        ]);
        await page.reload();
        await expect(card).toContainText(dropProbability + '%');
        const segments = card.locator('.probability-track span');
        const { gradients, expected } = await segments.evaluateAll(
          (items, { color, dropProbability }) => {
            const sample = document.createElement('span');
            items[0].parentElement!.append(sample);
            const expected = items.map((_, index) => {
              const percent = Math.max(
                0,
                Math.min(100, Math.round(dropProbability * 10) - index * 100),
              );
              sample.style.backgroundImage = `linear-gradient(to right, var(--check-${color}) ${percent}%, var(--check-border) ${percent}%)`;
              return getComputedStyle(sample).backgroundImage;
            });
            sample.remove();
            return {
              gradients: items.map((item) => getComputedStyle(item).backgroundImage),
              expected,
            };
          },
          { color, dropProbability },
        );
        expect(gradients).toEqual(expected);
        expect(await historyColors()).toEqual(originalColors);
      }
    }
    const wait = { suggestion: 'Wait', dropProbability: 54 };
    for (const [forecast, range, copy] of [
      [wait, { min: 90000, max: 100000 }, 'Дешевле обычного для этого рейса'],
      [wait, { min: 80000, max: 90000 }, 'Обычная цена для этого рейса'],
      [wait, undefined, 'Можно подождать'],
      [null, undefined, 'Для этого билета пока нет прогноза'],
    ] as const) {
      await db.query('UPDATE shared_forecasts SET latest_result=$1 WHERE id=$2', [
        { forecast, historicalRange: range },
        id,
      ]);
      await page.reload();
      await expect(card).toContainText(copy);
      await expect(card).toContainText('Цена найденного билета');
      await expect(card.locator('.price-history-track')).toHaveCount(range ? 1 : 0);
      await expect(card.locator('.probability-track')).toHaveCount(forecast ? 1 : 0);
      if (forecast) await expect(card).toContainText('Цена может снизиться');
    }
    await page.getByRole('button', { name: 'Проверить другой билет' }).click();
    await expect(page.getByLabel('Цена найденного билета')).toHaveValue('');
  } finally {
    await db.end();
  }
});
