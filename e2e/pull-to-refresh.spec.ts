import { Pool } from 'pg';
import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

async function pull(page: Page, distance = 100) {
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 180, y: 120 }],
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: 180, y: 120 + distance }],
  });
  return () => session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('only pulls on supported pages outside open dialogs', async ({ page }) => {
  for (const [path, trigger] of [
    ['/', '.story-trigger'],
    ['/', '.date-control'],
    ['/flights', '.passenger-trigger'],
  ]) {
    await page.goto(path);
    await page.locator(trigger).first().tap();
    await expect(page.locator('dialog[open]')).toBeVisible();
    const release = await pull(page);
    await expect(page.locator('.pull-refresh')).toBeHidden();
    await release();
    if (trigger === '.story-trigger') await expect(page.locator('dialog[open]')).toHaveCount(0);
    else await expect(page.locator('dialog[open]')).toBeVisible();
  }
  await page.goto('/privacy');
  const release = await pull(page);
  await expect(page.locator('.pull-refresh')).toBeHidden();
  await release();
  for (const path of ['/', '/flights']) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('data-pull-refresh', 'enabled');
    const finish = await pull(page);
    await expect(page.locator('.pull-refresh')).toBeVisible();
    await Promise.all([page.waitForEvent('load'), finish()]);
  }
});

test('follows the pull and returns the form to its original position and respects reduced motion', async ({
  page,
}) => {
  await page.goto('/');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-pull-refresh', 'enabled');
  const form = page.locator('form').first();
  const before = await form.boundingBox();
  const release = await pull(page);
  const indicator = page.locator('.pull-refresh');
  await expect(indicator).toBeVisible();
  expect(await indicator.boundingBox()).toMatchObject({ x: 173, width: 44, height: 44 });
  const ring = indicator.locator('.pull-refresh-ring');
  await expect(ring).toHaveCSS('width', '26px');
  await expect(ring).toHaveCSS('height', '26px');
  await expect(ring).toHaveCSS('border-top-width', '3px');
  await expect(ring).toHaveCSS('animation-duration', '0.8s');
  await expect(ring).toHaveCSS('animation-timing-function', 'linear');
  await expect(ring).toHaveCSS('animation-iteration-count', 'infinite');
  expect((await form.boundingBox())!.y).toBeGreaterThan(before!.y + 44);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(ring).toHaveCSS('animation-name', 'none');
  await expect(form.locator('xpath=ancestor::*[contains(@class,"app-shell")]')).toHaveCSS(
    'translate',
    'none',
  );
  await release();
  await expect(root).toHaveAttribute('data-pull-refresh', 'success');
  await expect(indicator).toBeVisible();
  await expect(indicator).toBeHidden();
  expect(await form.boundingBox()).toEqual(before);
});

test('a swipe restores the same page and data as a browser reload', async ({ page }) => {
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
  try {
    const {
      rows: [{ id }],
    } = await db.query(
      'INSERT INTO shared_forecasts(fare,original_result,latest_result) VALUES ($1,$2,$2) RETURNING id',
      [fare, result],
    );
    for (const path of ['/?q=1', '/flights?q=1', '/forecast/' + id]) {
      await page.goto(path);
      const root = page.locator('html');
      const price = page.getByLabel('Цена найденного билета');
      const screen = page
        .locator(path.startsWith('/forecast') ? '.price-forecast-card' : 'form')
        .first();
      await expect(root).toHaveAttribute('data-pull-refresh', 'enabled');
      if (path.startsWith('/?')) await price.fill('5000');
      await page.reload();
      await expect(root).toHaveAttribute('data-pull-refresh', 'enabled');
      await expect(screen).toBeVisible();
      if (path.startsWith('/?')) await expect(price).toHaveValue(/5\s?000/);
      const expected = await screen.innerText();
      const url = page.url();
      let navigations = 0;
      const count = () => {
        navigations++;
      };
      page.on('domcontentloaded', count);
      const release = await pull(page);
      await expect(page.locator('.pull-refresh')).toBeVisible();
      await release();
      await expect(root).toHaveAttribute('data-pull-refresh', 'success');
      await expect(root).toHaveAttribute('data-pull-refresh', 'enabled');
      page.off('domcontentloaded', count);
      expect(navigations).toBe(1);
      expect(page.url()).toBe(url);
      expect(await screen.innerText()).toBe(expected);
      if (path.startsWith('/?')) await expect(price).toHaveValue(/5\s?000/);
    }
  } finally {
    await db.end();
  }
});

test('a short pull moves the page and returns without reloading', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-pull-refresh', 'enabled');
  const form = page.locator('form').first();
  const before = await form.boundingBox();
  const release = await pull(page, 40);
  await expect(page.locator('.pull-refresh')).toBeVisible();
  expect((await form.boundingBox())!.y).toBeGreaterThan(before!.y);
  await release();
  await expect(page.locator('.pull-refresh')).toBeHidden();
  await expect.poll(async () => (await form.boundingBox())!.y).toBe(before!.y);
  expect(
    await page.evaluate(() => performance.getEntriesByType('navigation')[0].toJSON().type),
  ).toBe('navigate');
});

test('keeps the form on one layer and skips empty fields during draft restoration', async ({
  page,
}) => {
  await page.goto('/');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-pull-refresh', 'enabled');
  const price = page.getByLabel('Цена найденного билета');
  await price.fill('5000');
  await price.blur();
  await page.addInitScript(() => {
    const frames: string[] = [];
    Object.assign(window, { priceFrames: frames });
    function sample() {
      const field = document.querySelector<HTMLInputElement>('.price-check-price-field input');
      if (field && getComputedStyle(field).visibility === 'visible') frames.push(field.value);
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const release = await pull(page);
  await expect(price).toHaveValue(/5\s?000/);
  await release();
  await expect(root).toHaveAttribute('data-pull-refresh', 'success');
  await expect(price).toHaveValue(/5\s?000/);
  const frames = await page.evaluate(
    () => (window as Window & { priceFrames?: string[] }).priceFrames,
  );
  expect(frames?.length).toBeGreaterThan(0);
  expect(frames).not.toContain('');
  await expect(page.locator('.app-shell')).toHaveCSS('will-change', 'translate');
});
