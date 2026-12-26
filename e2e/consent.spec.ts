import { expect, test } from '@playwright/test';
import { Pool } from 'pg';
import { consentVersion, settingsVersion } from '../src/lib/consent';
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
      return [
        (await post('purchase')).status,
        (await post('purchase?utm_source=example')).status,
        (await post('purchase_partner')).status,
        (await post('purchase_direct')).status,
      ];
    });
    expect(result).toEqual([204, 400, 204, 204]);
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
  await expect(banner).toContainText(
    'Нажимая «Принять все», вы даёте согласие на обработку персональных данных и cookie для аналитики и персонализированной рекламы',
  );
  const submit = page.getByRole('button', { name: 'Проверить цену' });
  const button = (await submit.boundingBox())!;
  expect((await banner.boundingBox())!.y).toBeGreaterThanOrEqual(button.y + button.height);
  await expect(submit).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 320, height: 680 });
  const initial = await banner.boundingBox();
  await page.evaluate(() => window.scrollTo({ top: 160, behavior: 'instant' }));
  await expect(banner).toBeInViewport({ ratio: 1 });
  expect((await banner.boundingBox())!.y).toBeCloseTo(initial!.y);
  await page.getByRole('button', { name: 'Проверить цену' }).click({ trial: true, timeout: 1500 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(banner).toBeInViewport({ ratio: 1 });
  expect((await banner.boundingBox())!.y).toBeCloseTo(initial!.y);
  await page.setViewportSize({ width: 320, height: 568 });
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
  await expect(page.getByRole('link', { name: 'Отозвать согласие по email' })).toHaveCount(0);
  await expect(page.getByText(/в том же браузере/)).toBeVisible();
  await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('switch', { name: 'Рекламные' })).toBeChecked();
  await sheet.getByRole('button', { name: 'Отозвать согласие' }).click();
  await sheet.getByRole('button', { name: 'Подтвердить отзыв' }).click();
  await expect(page.getByText('Аналитика и реклама отключены', { exact: true })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Настройки cookie' })).toBeHidden();
});

test('only an active consent permits detailed check history', async ({ page }) => {
  if (!process.env.DATABASE_URL?.endsWith('/checkbilet_test'))
    throw new Error('Test database required');
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  const campaign = 'test-' + randomUUID().replace(/\d/g, 'x');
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
    const daily = async () =>
      Number(
        (
          await db.query(
            "SELECT sum(count) AS total FROM daily_checks WHERE origin_code='SVO' AND destination_code='LED' AND outcome='daily_limit'",
          )
        ).rows[0].total,
      );
    const initial = await daily();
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
    await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
    await page.getByRole('switch', { name: 'Аналитические' }).click();
    await page.getByRole('button', { name: 'Сохранить настройки' }).click();
    await expect(page.getByText('Разрешена только реклама', { exact: true })).toBeVisible();
    await check();
    expect(await details()).toEqual([{ amount_rub: 9500 }]);
    await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('switch', { name: 'Рекламные' })).toBeChecked();
    await sheet.getByRole('button', { name: 'Отозвать согласие' }).click();
    await sheet.getByRole('button', { name: 'Подтвердить отзыв' }).click();
    await expect(page.getByText('Аналитика и реклама отключены', { exact: true })).toBeVisible();
    await check();
    expect(await daily()).toBeGreaterThanOrEqual(initial + 3);
    await page.context().addCookies([grant]);
    await check();
    expect(await details()).toEqual([{ amount_rub: 9500 }]);
    await page.goto('/');
    await expect(page.getByRole('region', { name: 'Настройки cookie' })).toBeVisible();
  } finally {
    await db.end();
  }
});

test('legacy deadline, separate permissions and stale updates', async ({ page }) => {
  if (!process.env.DATABASE_URL?.endsWith('/checkbilet_test'))
    throw new Error('Test database required');
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  const id = randomUUID();
  const expires = new Date(Date.now() + 86400000);
  const headers = { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' };
  const read = async () => (await page.request.get('/api/consent')).json();
  const save = (data: object) =>
    page.request.post('/api/consent', {
      headers,
      data: { version: settingsVersion, ...data },
    });
  try {
    await db.query('INSERT INTO analytics_consents (id,version,expires_at) VALUES ($1,$3,$2)', [
      id,
      expires,
      consentVersion,
    ]);
    await page
      .context()
      .addCookies([{ url: 'http://127.0.0.1:3101', name: 'checkbilet-consent', value: id }]);
    const old = await read();
    expect(old).toMatchObject({
      choice: 'accepted',
      analyticsUntil: expires.toISOString(),
      adsUntil: expires.toISOString(),
    });
    const unchanged = await save({ analytics: true, revision: old.revision });
    expect(await unchanged.json()).toEqual(old);
    const changed = await save({ analytics: false, revision: old.revision });
    expect(await changed.json()).toMatchObject({
      choice: 'declined',
      analyticsUntil: null,
      adsUntil: expires.toISOString(),
    });
    expect((await save({ analytics: true, revision: old.revision })).status()).toBe(409);
    const partial = await read();
    const updated = await save({ analytics: true, revision: partial.revision });
    expect(await updated.json()).toMatchObject({
      choice: 'declined',
      adsUntil: expires.toISOString(),
    });
    const current = await read();
    expect(current.analyticsUntil).toBeTruthy();
    expect((await save({ choice: 'declined' })).ok()).toBe(true);
    expect((await save({ analytics: true, revision: current.revision })).status()).toBe(409);
    expect(await read()).toMatchObject({
      choice: 'declined',
      analyticsUntil: null,
      adsUntil: null,
    });
    expect((await save({ choice: 'accepted', version: consentVersion })).ok()).toBe(true);
    expect((await read()).choice).toBe('accepted');
    const before = await read();
    const results = await Promise.all([
      save({ analytics: false, revision: before.revision }),
      save({ analytics: false, revision: before.revision }),
    ]);
    expect(results.map((r) => r.status()).sort()).toEqual([200, 409]);
  } finally {
    await db.end();
  }
});

for (const width of [320, 390, 1280]) {
  test('cookie settings keep the ticket and focus at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 568 });
    await page.goto('/');
    const price = page.getByLabel('Цена найденного билета');
    await price.fill('9500');
    await price.blur();
    const settings = page.getByRole('button', { name: 'Настройки cookie', exact: true });
    await settings.focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: 'Настройки cookie' });
    await expect(sheet.getByRole('link', { name: 'Подробнее' })).toHaveAttribute(
      'href',
      '/consent',
    );
    const analytics = sheet.getByRole('switch', { name: 'Аналитические' });
    const ads = sheet.getByRole('switch', { name: 'Рекламные' });
    await expect(analytics).not.toBeChecked();
    await expect(ads).not.toBeChecked();
    await expect(ads).toBeDisabled();
    await expect(sheet.getByText('РСЯ пока выключена')).toBeVisible();
    expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    await analytics.click();
    await page.keyboard.press('Escape');
    await expect(settings).toBeFocused();
    await settings.click();
    await expect(analytics).not.toBeChecked();
    await analytics.click();
    await sheet.getByRole('button', { name: 'Сохранить настройки' }).click();
    await expect(sheet).toBeHidden();
    await expect(price).toHaveValue(/9\s?500/);
    await page.reload();
    await settings.click();
    await expect(analytics).toBeChecked();
    await expect(ads).not.toBeChecked();
    await sheet.getByRole('button', { name: 'Отозвать согласие' }).click();
    await sheet.getByRole('button', { name: 'Отмена' }).click();
    await expect(analytics).toBeChecked();
  });
}

test('syncs partial settings and withdrawal across tabs', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/cookies');
  await page.goto('/?utm_source=example');
  await page.getByRole('button', { name: 'Принять все' }).click();
  await expect(other.getByText('Аналитика и реклама разрешены', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
  await page.getByRole('switch', { name: 'Аналитические' }).click();
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(other.getByText('Разрешена только реклама', { exact: true })).toBeVisible();
  await other.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
  await other.getByRole('button', { name: 'Отозвать согласие' }).click();
  await other.getByRole('button', { name: 'Подтвердить отзыв' }).click();
  await expect(other.getByText('Аналитика и реклама отключены', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Рекламные' })).not.toBeChecked();
});

test('keeps unsaved settings on a network failure and retries', async ({ page, context }) => {
  await page.goto('/cookies');
  await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('switch', { name: 'Аналитические' }).click();
  const save = sheet.getByRole('button', { name: 'Сохранить настройки' });
  await context.setOffline(true);
  await save.click();
  await expect(sheet.getByRole('alert')).toBeVisible();
  await expect(sheet.getByRole('switch', { name: 'Аналитические' })).toBeChecked();
  await context.setOffline(false);
  await save.click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText('Разрешена только аналитика', { exact: true })).toBeVisible();
});

test('rechecks the grant on return and clears only analytics storage when validation fails', async ({
  page,
  context,
}) => {
  await page.goto('/cookies');
  await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
  await page.getByRole('switch', { name: 'Аналитические' }).click();
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.getByText('Разрешена только аналитика', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    document.cookie = '_ym_uid=123; path=/';
    localStorage.setItem('_ym_uid', '123');
    sessionStorage.setItem('checkbilet.campaign', '{}');
    sessionStorage.setItem('checkbilet:price-check-draft:v1', '{}');
  });
  await context.setOffline(true);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('checkbilet.campaign')))
    .toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('_ym_uid'))).toBeNull();
  expect(await page.evaluate(() => document.cookie)).not.toContain('_ym_uid');
  expect(await page.evaluate(() => sessionStorage.getItem('checkbilet:price-check-draft:v1'))).toBe(
    '{}',
  );
  await context.setOffline(false);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Разрешена только аналитика', { exact: true })).toBeVisible();
});

test('documents and withdrawal dialog explain the same deletion deadline', async ({ page }) => {
  for (const path of ['/privacy', '/consent', '/cookies']) {
    await page.goto(path);
    await expect(page.getByText(/до 30 дней/)).toBeVisible();
  }
  await page.goto('/');
  await page.getByRole('button', { name: 'Принять все' }).click();
  await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click();
  await page.getByRole('button', { name: 'Отозвать согласие', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('до 30 дней');
  await expect(page.getByRole('dialog')).not.toContainText('Чтобы запросить удаление');
});

test('the agreement and policy explain forecast expiry and external copies', async ({ page }) => {
  for (const path of ['/privacy', '/terms']) {
    await page.goto(path);
    await expect(page.getByText(/после даты вылета по московскому времени/i)).toBeVisible();
    await expect(page.getByText(/копии.*мессенджер/i)).toBeVisible();
  }
  await page.goto('/consent');
  await expect(page.getByText(/ссылку на прогноз с его идентификатором/)).toHaveCount(2);
});

test('legal pages describe forecast requests and distinguish analytics from advertising', async ({
  page,
}) => {
  for (const path of ['/privacy', '/terms', '/consent', '/cookies']) {
    await page.goto(path);
    const document = page.getByRole('main');
    await expect(document).not.toContainText(/airhint/i);
    if (path === '/privacy') {
      await expect(document).toContainText(
        'маршрут, даты поездки, код авиакомпании, цену и валюту',
      );
      await expect(document).toContainText('Travelpayouts');
      await expect(document).toContainText('15 минут');
      await expect(document).toContainText('три года');
    }
    if (path === '/terms') {
      await expect(document).toContainText('данные внешнего поставщика');
      await expect(document).toContainText('одного взрослого в экономе');
    }
    if (path === '/consent') {
      await expect(document).toContainText('самостоятельный оператор');
      await expect(document).toContainText('https://app.checkbilet.ru/forecast');
    }
    if (path === '/cookies') {
      await expect(document).toContainText('Подтвердить отзыв');
    }
  }
});

test('the previous refusal survives a new consent edition without extending the cookie', async ({
  page,
}) => {
  const expires = Math.floor(Date.now() / 1000) + 3600;
  await page.context().addCookies([
    {
      url: 'http://127.0.0.1:3101',
      name: 'checkbilet-consent',
      value: 'declined-2026-12-26',
      expires,
    },
  ]);
  await page.goto('/cookies');
  await expect(page.getByText('Аналитика и реклама отключены')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Настройки cookie' })).not.toBeVisible();
  expect(
    (await page.context().cookies()).find((cookie) => cookie.name === 'checkbilet-consent')
      ?.expires,
  ).toBe(expires);
});

for (const version of ['2026-12-26', '2026-12-26-settings']) {
  test('requests a fresh choice for ' + version, async ({ page }) => {
    if (!process.env.DATABASE_URL?.endsWith('/checkbilet_test'))
      throw new Error('Test database required');
    const db = new Pool({ connectionString: process.env.DATABASE_URL });
    const id = randomUUID();
    try {
      await db.query(
        "INSERT INTO analytics_consents (id,version,expires_at,analytics_until,ads_until) VALUES ($1,$2,now()+interval '1 day',now()+interval '1 day',now()+interval '1 day')",
        [id, version],
      );
      await page
        .context()
        .addCookies([{ url: 'http://127.0.0.1:3101', name: 'checkbilet-consent', value: id }]);
      await page.goto('/');
      const banner = page.getByRole('region', { name: 'Настройки cookie' });
      await expect(banner).toBeVisible();
      expect(await (await page.request.get('/api/consent')).json()).toMatchObject({
        choice: null,
        analyticsUntil: null,
        adsUntil: null,
      });
      await banner.getByRole('button', { name: 'Принять все' }).click();
      await expect(banner).not.toBeVisible();
      await page.reload();
      expect(await (await page.request.get('/api/consent')).json()).toMatchObject({
        choice: 'accepted',
      });
      await expect(banner).not.toBeVisible();
    } finally {
      await db.end();
    }
  });
}
