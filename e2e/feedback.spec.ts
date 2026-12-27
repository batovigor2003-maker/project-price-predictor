import { expect, test } from '@playwright/test';

for (const path of ['/', '/flights']) {
  test('feedback preserves search on ' + path, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 680 });
    await page.goto(path);
    const button = page.getByRole('button', { name: 'Обратная связь', exact: true });
    const price = page.getByLabel('Цена найденного билета');
    if (path === '/') await price.fill('5000');
    if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await button.tap();
    else await button.click();
    const sheet = page.getByRole('dialog', { name: 'Обратная связь' });
    await expect(sheet).toBeVisible();
    await expect(sheet).toBeInViewport({ ratio: 1 });
    await expect(sheet.getByRole('heading', { name: 'Обратная связь' })).toBeInViewport({
      ratio: 1,
    });
    await expect(sheet.getByRole('textbox')).toBeInViewport({ ratio: 1 });
    await expect(sheet.getByText('0 из 500')).toBeVisible();
    const send = sheet.getByRole('button', { name: 'Отправить отзыв' });
    await expect(send).toBeDisabled();
    await sheet.getByRole('button', { name: 'Да', exact: true }).click();
    await expect(send).toBeEnabled();
    const text = sheet.getByRole('textbox');
    const initialTop = (await sheet.boundingBox())!.y;
    if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await text.tap();
    else await text.click();
    await expect(text).toBeFocused();
    await expect(sheet).toBeInViewport({ ratio: 1 });
    expect(Math.abs((await sheet.boundingBox())!.y - initialTop)).toBeLessThan(2);
    const warning = sheet.getByText('Достигнут лимит в 500 символов');
    await text.fill('а'.repeat(500));
    await text.press('End');
    await expect(warning).toBeHidden();
    await text.press('x');
    await expect(warning).toBeVisible();
    await expect(warning).toHaveClass(/price-check-toast/);
    await expect(warning).toHaveCSS('background-color', 'rgb(179, 58, 58)');
    const label = sheet.getByText('Что можно улучшить?');
    const counter = sheet.getByText('500 из 500');
    expect((await counter.boundingBox())!.y).toBeLessThan((await label.boundingBox())!.y + 12);
    await text.press('Backspace');
    await expect(warning).toBeHidden();
    await text.fill('а'.repeat(501));
    await expect(warning).toBeVisible();
    await expect(text).toHaveValue('а'.repeat(500));
    await sheet.getByText('Сбросить').click();
    await expect(sheet.getByText('500 из 500')).toBeVisible();
    await expect(send).toBeEnabled();
    const originalHeight = (await sheet.boundingBox())!.height;
    await page.setViewportSize({ width: 320, height: 310 });
    await expect.poll(async () => (await sheet.boundingBox())!.height).toBe(originalHeight);
    await text.press('End');
    await expect(text).toBeInViewport({ ratio: 1 });
    const grip = sheet.locator('.flight-sheet-handle');
    await expect(grip).toBeInViewport({ ratio: 1 });
    await expect
      .poll(async () => {
        const field = (await text.boundingBox())!;
        return 310 - field.y - field.height;
      })
      .toBeGreaterThanOrEqual(48);
    await page.setViewportSize({ width: 320, height: 680 });
    await text.blur();
    await expect(sheet.getByText('Был ли полезен прогноз?')).toBeInViewport({ ratio: 1 });
    await text.focus();
    await page.setViewportSize({ width: 320, height: 310 });
    await expect(text).toBeInViewport({ ratio: 1 });
    await text.blur();
    await page.setViewportSize({ width: 320, height: 680 });
    await expect(sheet.getByText('Был ли полезен прогноз?')).toBeInViewport({ ratio: 1 });
    await sheet.getByRole('button', { name: 'Закрыть обратную связь' }).click();
    await expect(sheet).toBeHidden();
    await expect(button).toBeFocused();
    if (path === '/') await expect(price).toHaveValue(/5\s?000/);
  });
}

test('keeps the draft on delivery failure and blocks duplicate clicks', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Обратная связь', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Обратная связь' });
  await sheet.getByRole('textbox').fill('Отзыв');
  const requests: string[] = [];
  page.on('request', (req) => {
    if (req.url().endsWith('/api/feedback')) requests.push(req.method());
  });
  await sheet.getByRole('button', { name: 'Отправить отзыв' }).evaluate((button) => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect(sheet.getByRole('alert')).toBeVisible();
  expect(requests).toEqual(['POST']);
  await expect(sheet.getByRole('textbox')).toHaveValue('Отзыв');
  await expect(sheet.getByRole('button', { name: 'Отправить отзыв' })).toBeEnabled();
});
