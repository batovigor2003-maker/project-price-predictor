import { Pool } from 'pg';
import { expect, test } from '@playwright/test';

test('links to the legal documents below the stories', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('navigation', { name: 'Документы' });
  await expect(page.locator('script[data-cmp-ab="2"]')).toHaveCount(0);
  await expect(page.getByRole('banner').getByText('О данных и cookie')).toHaveCount(0);
  const stories = page.getByRole('region', { name: 'Сторис' });
  const bounds = await stories.boundingBox();
  expect((await footer.boundingBox())!.y).toBeGreaterThanOrEqual(bounds!.y + bounds!.height);
  const links = await footer
    .getByRole('link')
    .evaluateAll((items) => items.map((item) => item.getBoundingClientRect()));
  expect(links[1].x).toBe(links[0].x);
  expect(links[2].x).toBe(links[0].x);
  expect(links[1].y).toBeGreaterThan(links[0].y);
  expect(links[2].y).toBeGreaterThan(links[1].y);
  for (const [name, path] of [
    ['Политика конфиденциальности', '/privacy'],
    ['Пользовательское соглашение', '/terms'],
    ['О данных и cookie', '/cookies'],
  ]) {
    await expect(footer.getByRole('link', { name })).toHaveAttribute('href', path);
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    await page.goto('/');
  }
});

test('uses regular text for price check hints and values', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/');
  const fields = page.locator('form input:not([type="hidden"]), .date-fields button span.truncate');
  await expect(fields).toHaveCount(6);
  for (const field of await fields.all()) {
    await expect(field).toHaveCSS('font-weight', '400');
  }
  const airport = page.getByPlaceholder('Город или аэропорт').first();
  await airport.fill('SVO');
  await expect(airport).toHaveCSS('font-weight', '400');
  await page.getByRole('option', { name: /SVO/ }).first().click();
  await expect(page.locator('.suggestion-selected-text')).toHaveCSS('font-weight', '400');
  const price = page.getByPlaceholder('9 500 ₽');
  await price.fill('9500');
  await expect(price).toHaveCSS('font-weight', '400');
  const currencyWeights = await price.evaluate(async (input) => {
    const { fontWeight, fontSize, fontFamily } = getComputedStyle(input);
    const fonts = await document.fonts.load(`${fontWeight} ${fontSize} ${fontFamily}`, '₽');
    return fonts.map((font) => font.weight);
  });
  expect(currencyWeights).toEqual(['400']);
});

test('places the heading above the form and four illustrated covers below it', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#yandex_rtb_R-A-20742273-1')).toHaveCount(0);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const form = page.locator('form');
    const headingStories = page.getByRole('heading', { name: 'Полезно знать', exact: true });
    await expect(headingStories).toBeVisible();
    const covers = page.getByRole('region', { name: 'Сторис' }).getByRole('button');
    await expect(covers).toHaveText([
      'Как это работает?',
      'Где взять цену?',
      'Что значит прогноз?',
      'Как купить билет?',
    ]);
    expect(
      await covers
        .first()
        .locator('.story-icon')
        .evaluate((el) => getComputedStyle(el).outlineWidth),
    ).toBe('2px');
    const headerColor = await page
      .getByRole('banner')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    for (const icon of await covers.locator('.story-icon').all()) {
      await expect(icon).toHaveCSS('outline-color', headerColor);
    }
    await expect(covers.nth(1)).toHaveAccessibleName('Где взять цену?');
    await expect(covers.locator('svg')).toHaveCount(0);
    for (const cover of await covers.all()) {
      await expect(cover.locator('img')).toHaveCSS('pointer-events', 'none');
      const menuAllowed = await cover
        .locator('.story-cover')
        .evaluate((preview) =>
          preview.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
        );
      expect(menuAllowed).toBe(false);
    }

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
    const storyTitle = await headingStories.boundingBox();
    expect(storyTitle!.y).toBeGreaterThan(card!.y + card!.height);
    expect(first!.y).toBeGreaterThan(storyTitle!.y + storyTitle!.height);
    expect(first!.y).toEqual(last!.y);
    expect(last!.x + last!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.setViewportSize({ width: 390, height: 680 });
  await page.evaluate(() => document.fonts.ready);
  const storyBounds = await page.getByRole('region', { name: 'Сторис' }).boundingBox();
  expect(storyBounds!.y + storyBounds!.height).toBeLessThanOrEqual(680);
  const price = page.getByLabel('Цена билета');
  await price.fill('5000');
  const stories = page.getByRole('region', { name: 'Сторис' });
  const dialog = page.getByRole('dialog');
  for (const [cover, firstAction, secondAction] of [
    ['Как это работает?', 'Как проверить цену', 'Ввести данные билета'],
    ['Что значит прогноз?', 'Как купить билет', 'Проверить билет'],
  ]) {
    await stories.getByRole('button', { name: cover }).click();
    await expect(dialog.getByRole('button', { name: firstAction })).toHaveCSS(
      'background-color',
      'rgb(224, 231, 252)',
    );
    await expect(dialog.getByText('ЧЕКБИЛЕТ', { exact: true })).toBeVisible();
    await expect(dialog.locator('.story-tip')).toHaveCount(0);
    if (cover === 'Как это работает?') {
      await expect(dialog.getByText('SVO → LED')).toBeVisible();
      await expect(dialog.getByText('Лучше купить сейчас')).toBeVisible();
    }
    if (cover === 'Что значит прогноз?') {
      await expect(dialog.locator('.probability-track span')).toHaveCount(10);
      await expect(dialog.locator('.price-history-marker')).toBeVisible();
    }
    await dialog.getByRole('button', { name: firstAction }).click();
    if (cover === 'Как это работает?') {
      await expect(dialog.locator('.guide-fare-example')).toContainText('9 500 ₽');
      await expect(dialog.locator('.guide-fare-example > span')).toHaveText([
        'На сайте авиакомпании',
        'В Чекбилете',
      ]);
      await expect(dialog.locator('.price-check-price-field')).toContainText('Цена билета');
    }
    await dialog.getByRole('button', { name: 'Закрыть сторис' }).click();
    await expect(stories.getByRole('button', { name: cover }).locator('.story-icon')).toHaveCSS(
      'outline-style',
      'none',
    );
    await stories.getByRole('button', { name: cover }).click();
    await dialog.getByRole('button', { name: firstAction }).click();
    if (cover === 'Что значит прогноз?') {
      await expect(dialog.getByText('Лучше купить сейчас')).toBeVisible();
      await expect(dialog.getByText('на Авиасейлс', { exact: true })).toBeVisible();
    }
    await dialog.getByRole('button', { name: secondAction }).click();
    await expect(dialog).toBeHidden();
    await expect(price).toHaveValue(/5\s?000/);
    await expect(page.getByRole('combobox', { name: 'Куда', exact: true })).toHaveValue('');
  }
});

test.use({ hasTouch: true });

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
    const note = page.getByText(
      'Прогноз носит рекомендательный характер, не гарантирует изменения цены.',
      { exact: true },
    );
    await expect(note).toBeVisible();
    await expect(card).toContainText('Лучше купить сейчас');
    const purchaseLink = page.getByRole('link', { name: 'Купить билет на Авиасейлс' });
    await expect(purchaseLink.locator('span > span')).toHaveText(['Купить билет', 'на Авиасейлс']);
    await expect(purchaseLink.locator('svg')).toHaveCount(0);
    await expect(purchaseLink).toHaveAttribute('data-tooltip-ignore', 'true');
    await expect(purchaseLink).toHaveAttribute(
      'href',
      'https://www.aviasales.ru/search/SVO2412LED1',
    );
    const badge = card.locator('.purchase-badge');
    await expect(badge.locator('i')).toHaveCount(12);
    const animations = () =>
      badge.evaluate((element) => element.getAnimations({ subtree: true }).length);
    expect(await animations()).toBe(13);
    const transitions = () =>
      page.evaluate(() =>
        document
          .getAnimations()
          .filter(
            (animation) =>
              animation instanceof CSSAnimation && animation.animationName === 'forecast-reveal',
          )
          .map((animation) => {
            const { delay, duration } = animation.effect!.getTiming();
            return [delay ?? 0, duration];
          })
          .sort((a, b) => Number(a[0]) - Number(b[0])),
      );
    expect(await transitions()).toEqual([
      [0, 220],
      [60, 220],
      [120, 220],
      [180, 220],
      [180, 220],
    ]);
    const title = card.getByRole('heading', { name: 'Лучше купить сейчас' });
    const textPosition = await title.evaluate((el) => (el as HTMLElement).offsetTop);
    await badge.evaluate(async (element) => {
      await Promise.all(
        element.getAnimations({ subtree: true }).map((animation) => animation.finished),
      );
    });
    expect(await title.evaluate((el) => (el as HTMLElement).offsetTop)).toEqual(textPosition);
    expect(await animations()).toBe(0);
    await page.reload();
    await expect(title).toBeVisible();
    expect(await transitions()).toEqual([]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await expect(title).toBeVisible();
    expect(await animations()).toBe(0);
    await page.getByRole('button', { name: 'Обратная связь', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Обратная связь' })).toBeVisible();
    await page.getByRole('button', { name: 'Закрыть обратную связь' }).click();
    await expect(page.getByRole('dialog', { name: 'Обратная связь' })).toBeHidden();
    await expect(card).toContainText('32%');
    await expect(card.locator('.probability-track span')).toHaveCount(10);
    await expect(card).toContainText('Цена вряд ли снизится');
    await expect(card).toContainText('Дороже обычного для этого рейса');
    await expect(card).toContainText('Цена найденного билета');
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      const buyLink = page.getByRole('link', { name: 'Купить билет на Авиасейлс' });
      await expect(buyLink).toHaveAttribute('data-tooltip-ignore', 'true');
      const buy = await buyLink.boundingBox();
      const share = await page.getByRole('button', { name: 'Поделиться прогнозом' }).boundingBox();
      expect(buy!.height).toEqual(share!.height);
      expect(buy!.y).toEqual(share!.y);
      expect(await buyLink.evaluate((link) => link.scrollWidth <= link.clientWidth)).toBe(true);
      const another = await page
        .getByRole('button', { name: 'Проверить другой билет' })
        .boundingBox();
      const radius = (el: Element) => getComputedStyle(el).borderTopLeftRadius;
      expect(await buyLink.evaluate(radius)).toBe(
        await page.getByRole('button', { name: 'Проверить другой билет' }).evaluate(radius),
      );
      expect(await buyLink.evaluate(radius)).toBe('16px');
      expect(buy!.y + buy!.height).toBeLessThanOrEqual(844);
      expect(another!.y).toBeGreaterThanOrEqual(844);
      const disclosure = page.getByText('Реклама. Go Travel Un Limited. ИНН 9909520797');
      await expect(disclosure).toHaveCount(1);
      await expect(page.locator('.tp-advertiser-info')).toHaveCount(1);
      const label = await disclosure.boundingBox();
      const caption = await note.boundingBox();
      const bounds = await card.boundingBox();
      expect(caption!.y).toBeGreaterThanOrEqual(bounds!.y + bounds!.height);
      expect(caption!.y + caption!.height).toBeLessThanOrEqual(buy!.y);
      for (const property of ['color', 'font-size', 'line-height', 'text-align']) {
        await expect(note).toHaveCSS(
          property,
          await disclosure.evaluate(
            (el, key) => getComputedStyle(el).getPropertyValue(key),
            property,
          ),
        );
      }
      expect(label!.y).toBeGreaterThanOrEqual(buy!.y + buy!.height);
      expect(another!.y - label!.y - label!.height).toBeLessThanOrEqual(12);
      expect(label!.y - buy!.y - buy!.height).toBeLessThanOrEqual(8);
      await expect(card.getByText('для этого рейса', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    const banner = page.locator('#yandex_rtb_R-A-20742273-1');
    await expect(page.locator('html')).toHaveAttribute('data-forecast-ads', 'off');
    await expect(banner).toBeHidden();
    await expect(banner).toHaveCount(1);
    await expect(page.locator('script[src*="yandex.ru/ads/"]')).toHaveCount(0);
    await banner.evaluate((slot) => slot.classList.add('forecast-ad-active'));
    for (const [width, height] of [
      [360, 640],
      [360, 740],
      [390, 844],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(
        ([width, height]) => matchMedia(`(width: ${width}px) and (height: ${height}px)`).matches,
        [width, height],
      );
      await expect(banner).toBeInViewport({ ratio: 1 });
      const bounds = (await banner.boundingBox())!;
      const label = (await page.locator('.purchase-disclosure').boundingBox())!;
      expect(bounds.y).toBeGreaterThan(label.y + label.height);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
    }
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('button', { name: 'Поделиться прогнозом' })).toBeVisible();
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const beforeFailure = await purchaseLink.boundingBox();
    await banner.evaluate((slot) => slot.classList.add('forecast-ad-failed'));
    await expect(banner).toBeHidden();
    expect(await purchaseLink.boundingBox()).toEqual(beforeFailure);
    await banner.evaluate((slot) =>
      slot.classList.remove('forecast-ad-active', 'forecast-ad-failed'),
    );
    const advertiser = page.locator('.tp-advertiser-info');
    await advertiser.evaluate((el) => {
      el.textContent = 'Реклама. Go Travel Un Limited, ИНН: 9909520797';
    });
    await expect(page.locator('.purchase-disclosure p')).toBeHidden();
    await expect(advertiser).toBeVisible();
    await advertiser.evaluate((el) => {
      el.textContent = '';
    });
    await expect(page.locator('.purchase-disclosure p')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 760 });
    await page.waitForFunction(() => window.innerHeight === 760);
    const layout = page.locator('.price-check-result-viewport');
    const gaps = () =>
      layout.evaluate(async (grid) => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const [ticket, forecast, purchase] = Array.from(grid.children, (item) =>
          item.getBoundingClientRect(),
        );
        return [forecast.top - ticket.bottom, purchase.top - forecast.bottom];
      });
    const initial = await gaps();
    expect(Math.abs(initial[0] - initial[1])).toBeLessThanOrEqual(1);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    expect(await gaps()).toEqual(initial);

    // Desktop browsers resize both viewport units. Hold the small viewport at its original height.
    await layout.evaluate((grid) => {
      const rule = Array.from(document.styleSheets)
        .flatMap((sheet) => Array.from(sheet.cssRules))
        .find(
          (rule) =>
            rule instanceof CSSStyleRule && rule.selectorText === '.price-check-result-viewport',
        );
      if (!(rule instanceof CSSStyleRule)) throw new Error('Missing forecast grid styles');
      (grid as HTMLElement).style.minHeight = rule.style.minHeight.replace(
        '100svh',
        window.innerHeight + 'px',
      );
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => window.innerHeight === 844);
    expect(await gaps()).toEqual(initial);
    await layout.evaluate((grid) => (grid as HTMLElement).style.removeProperty('min-height'));
    await page.setViewportSize({ width: 320, height: 500 });
    expect(Math.min(...(await gaps()))).toBeGreaterThanOrEqual(0);
    await page.getByRole('button', { name: 'Проверить другой билет' }).scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: 'Проверить другой билет' })).toBeInViewport();
    await page.setViewportSize({ width: 390, height: 844 });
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
      await expect(note).toHaveCount(forecast ? 1 : 0);
      await expect(card).toContainText('Цена найденного билета');
      await expect(card.locator('.price-history-track')).toHaveCount(range ? 1 : 0);
      await expect(card.locator('.probability-track')).toHaveCount(forecast ? 1 : 0);
      if (forecast) {
        await expect(card).toContainText('Цена может снизиться');
        await expect(card.locator('i')).toHaveCount(0);
      }
    }
    const header = page.locator('.price-check-result-viewport > header');
    for (const target of [
      header.locator('p').first(),
      header.locator('h1'),
      header.locator('p').last(),
      header,
    ]) {
      await target.scrollIntoViewIfNeeded();
      const box = (await target.boundingBox())!;
      const offset = target === header ? 5 : 10;
      await page.touchscreen.tap(box.x + offset, box.y + offset);
      await expect(page.getByLabel('Цена билета')).toHaveValue(/86\s?000/, {
        timeout: 5000,
      });
      await page.goto('/forecast/' + id);
    }
    await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Настройки cookie' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('link', { name: 'Купить билет на Авиасейлс' })).toBeVisible();
    await page.getByRole('button', { name: 'Проверить другой билет' }).click();
    await expect(page.getByLabel('Цена билета')).toHaveValue('');
    await expect(banner).toHaveCount(0);
    await db.query('UPDATE shared_forecasts SET latest_result=$1 WHERE id=$2', [result, id]);
    await page.goto('/');
    await page.evaluate(
      ({ id, result }) => {
        sessionStorage.setItem(
          'checkbilet:price-check-result:v1',
          JSON.stringify({
            origin: { code: 'SVO', label: 'Москва' },
            destination: { code: 'LED', label: 'Санкт-Петербург' },
            airline: { code: 'SU', label: 'Аэрофлот' },
            dates: { departureDate: '2099-12-24', returnDate: null },
            price: '86 000',
            result: { ...result, sharePath: '/forecast/' + id },
          }),
        );
      },
      { id, result },
    );
    const openings: string[] = [];
    page.on('request', (request) => {
      if (!request.url().endsWith('/api/statistics')) return;
      const body = request.postData();
      if (body?.startsWith('{') && JSON.parse(body).journey && !JSON.parse(body).event)
        openings.push(JSON.parse(body).source);
    });
    await page.reload();
    const searchPath = '/forecast/' + id;
    await expect(page).toHaveURL(searchPath);
    await expect(page.locator('.consent-banner p').first()).toHaveCSS('font-size', '15.5px');
    await expect(purchaseLink).toHaveAccessibleName('Купить билет на Авиасейлс');
    const route = (await header.locator('h1').boundingBox())!;
    await page.touchscreen.tap(route.x + 10, route.y + 10);
    await expect(page).toHaveURL('/');
    await expect(page.getByLabel('Цена билета')).toBeVisible();
    expect(openings).toEqual(['unknown']);
    await page.goto('/search/SVO-LED-2099-12-24-SU-86000/' + id);
    await expect(page).toHaveURL(searchPath);
    await page.reload();
    await expect.poll(() => openings.length).toBe(3);
    expect(openings.slice(1)).toEqual(['shared_forecast', 'shared_forecast']);
    await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Настройки cookie' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('link', { name: 'Купить билет на Авиасейлс' })).toBeVisible();

    await expect(page.locator('.price-forecast-card')).toContainText('Лучше купить сейчас');
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  } finally {
    await db.end();
  }
});

test('expired forecasts expose no metadata or preview before cleanup', async ({ page }) => {
  if (!process.env.DATABASE_URL?.endsWith('/checkbilet_test'))
    throw new Error('Test database required');
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const {
      rows: [{ id }],
    } = await db.query(
      'INSERT INTO shared_forecasts(fare,original_result,latest_result) VALUES ($1,$2,$2) RETURNING id',
      [
        {
          originCode: 'SVO',
          destinationCode: 'LED',
          airline: 'SU',
          departureDate: '2000-01-01',
          returnDate: null,
          amount: 86000,
        },
        { forecast: { suggestion: 'Buy', dropProbability: 32 } },
      ],
    );
    const path = '/forecast/' + id;
    const response = await page.request.get(path, { maxRedirects: 0 });
    expect(await response.text()).not.toContain('og:image');
    expect((await page.request.get(path + '/preview')).status()).toBe(404);
    await page.goto(path);
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: 'Проверить цену' })).toBeVisible();
    const refresh = await page.request.patch('/api/shared-forecasts/' + id);
    expect(await refresh.json()).toEqual({ status: 'expired' });
  } finally {
    await db.end();
  }
});

test('price help works for both trip types without changing the amount', async ({ page }) => {
  await page.goto('/');
  const price = page.getByLabel('Цена билета');
  const help = page.getByRole('button', { name: 'Какую цену указать' });
  const hint = page.getByText(
    'Укажите цену с сайта авиакомпании или агрегатора за одного взрослого в экономе. Туда-обратно — укажите общую цену за оба перелёта.',
    { exact: true },
  );
  await price.fill('9500');
  for (const returnDate of [null, '2099-12-26']) {
    await page.evaluate((returnDate) => {
      const key = 'checkbilet:price-check-draft:v1';
      const draft = JSON.parse(sessionStorage.getItem(key)!);
      draft.dates.returnDate = returnDate;
      sessionStorage.setItem(key, JSON.stringify(draft));
    }, returnDate);
    await page.reload();
    await expect(price).toHaveValue('9 500 ₽');
    await help.click();
    await expect(hint).toBeVisible();
    await expect(hint).toHaveCSS('position', 'absolute');
    await expect(hint.locator('span')).toHaveCSS('margin-top', '4px');
    await expect(hint).toHaveCSS('transition-duration', '0.16s, 0.16s');
    await expect(hint).toBeHidden({ timeout: 5000 });
    await help.click();
    await help.press('Escape');
    await expect(hint).toBeHidden();
    await help.press('Enter');
    await expect(hint).toBeVisible();
    await help.click();
    await expect(hint).toBeHidden();
    await help.click();
    await price.click();
    await expect(hint).toBeHidden();
    await expect(price).toHaveValue('9 500 ₽');
  }
});

test('swap moves selected airports and search text and clears the old fare', async ({ page }) => {
  await page.goto('/');
  const from = page.getByRole('combobox', { name: 'Откуда', exact: true });
  const to = page.getByRole('combobox', { name: 'Куда', exact: true });
  const swap = page.getByRole('button', { name: 'Поменять направление' });
  const price = page.getByLabel('Цена билета');
  await expect(swap).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await from.fill('Моск');
  await swap.click();
  await expect(to).toHaveValue('Моск');
  await expect(from).toHaveValue('');
  await to.fill('SVO');
  await page.getByRole('option', { name: /SVO/ }).first().click();
  await page.keyboard.press('Escape');
  await swap.click();
  await expect(from).toHaveValue(/SVO/);
  await expect(to).toHaveValue('');
  await to.fill('AER');
  await page.getByRole('option', { name: /AER/ }).first().click();
  await page.getByRole('button', { name: 'Туда и обратно' }).click();
  await page.locator('.flight-date-days button:not(:disabled)').last().click();
  await page.getByRole('button', { name: 'Готово' }).click();
  const airline = page.getByRole('combobox', { name: 'Авиакомпания', exact: true });
  await airline.fill('SU');
  await page.getByRole('option', { name: /SU/ }).first().click();
  await price.fill('9500');
  const dates = page.locator('.date-fields button');
  const selectedDates = await dates.allTextContents();
  await swap.click();
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await expect(from).toHaveValue(/AER/);
    await expect(to).toHaveValue(/SVO/);
    await expect(price).toHaveValue('');
    await expect(airline).toHaveValue(/Аэрофлот/);
    await expect(dates).toHaveText(selectedDates);
  }
});

test('form labels, required fields and compact controls fit the screen', async ({ page }) => {
  await page.goto('/');
  const labels = page.locator('form .text-xs');
  await expect(labels).toHaveCount(6);
  for (const label of await labels.all()) await expect(label).toHaveCSS('font-weight', '400');
  await expect(labels.filter({ hasText: '*' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Туда.*обязательное/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Обратно.*обязательное/ })).toHaveCount(0);
  await expect(page.locator('form input[aria-required=true]')).toHaveCount(4);
  const feedback = page.getByRole('button', { name: 'Обратная связь', exact: true });
  await expect(feedback).toHaveCSS('height', '32px');
  await expect(feedback).toHaveCSS('width', '32px');
  const consent = page.locator('.consent-banner p').first();
  for (const width of [320, 390, 640, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(consent).toHaveCSS('font-size', '12.5px');
    await expect(consent.locator('a')).toHaveCSS('font-size', '12.5px');
    await expect(page.getByRole('button', { name: 'Поменять направление' })).toBeVisible();
  }
});
