import { expect, test } from '@playwright/test';

for (const path of ['/', '/flights']) {
  test('feedback preserves search on ' + path, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 680 });
    await page.goto(path);
    const button = page.getByRole('button', { name: 'Обратная связь', exact: true });
    const price = page.getByLabel('Цена найденного билета');
    if (path === '/') await price.fill('5000');
    await button.click();
    const sheet = page.getByRole('dialog', { name: 'Обратная связь' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('0 из 500')).toBeVisible();
    const send = sheet.getByRole('button', { name: 'Отправить отзыв' });
    await expect(send).toBeDisabled();
    await sheet.getByRole('button', { name: 'Да', exact: true }).click();
    await expect(send).toBeEnabled();
    const text = sheet.getByRole('textbox');
    await text.fill('а'.repeat(501));
    await expect(text).toHaveValue('а'.repeat(500));
    await sheet.getByText('Сбросить').click();
    await expect(sheet.getByText('500 из 500')).toBeVisible();
    await expect(send).toBeEnabled();
    await page.setViewportSize({ width: 320, height: 310 });
    await text.press('End');
    await expect(text).toBeInViewport({ ratio: 1 });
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
