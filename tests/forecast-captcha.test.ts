import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const client = '192.0.2.10';
const signal = new AbortController().signal;

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('SMARTCAPTCHA_SITE_KEY', 'example-site-key');
  vi.stubEnv('SMARTCAPTCHA_SERVER_KEY', 'example-server-key');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

test('requires confirmation only for the address that exceeded the limit and until the mark expires', async () => {
  const { requireForecastCaptcha, verifyForecastCaptcha } =
    await import('../src/lib/forecast-captcha-server');
  const request = vi.spyOn(globalThis, 'fetch');
  const clock = vi.spyOn(Date, 'now').mockReturnValue(0);
  expect(await verifyForecastCaptcha(client, undefined, signal)).toBe('allowed');
  requireForecastCaptcha(client);
  expect(await verifyForecastCaptcha(client, undefined, signal)).toBe('required');
  expect(await verifyForecastCaptcha('192.0.2.11', undefined, signal)).toBe('allowed');
  clock.mockReturnValue(15 * 60 * 1000);
  expect(await verifyForecastCaptcha(client, undefined, signal)).toBe('allowed');
  expect(request).not.toHaveBeenCalled();
});

test.each([
  { status: 'failed', host: 'app.checkbilet.ru' },
  { status: 'ok', host: 'other.example' },
  { status: 'ok', host: '' },
])('rejects invalid confirmation and keeps the requirement: %o', async (reply) => {
  const { requireForecastCaptcha, verifyForecastCaptcha } =
    await import('../src/lib/forecast-captcha-server');
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(reply));
  requireForecastCaptcha(client);
  expect(await verifyForecastCaptcha(client, 'example-token', signal)).toBe('required');
  expect(await verifyForecastCaptcha(client, undefined, signal)).toBe('required');
});

test('fails closed for a marked client if SmartCaptcha is unavailable', async () => {
  const { requireForecastCaptcha, verifyForecastCaptcha } =
    await import('../src/lib/forecast-captcha-server');
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockRejectedValueOnce(new Error('Unavailable'))
    .mockResolvedValueOnce(new Response(null, { status: 502 }));
  requireForecastCaptcha(client);
  expect(await verifyForecastCaptcha(client, 'example-token', signal)).toBe('unavailable');
  expect(await verifyForecastCaptcha(client, 'example-token', signal)).toBe('unavailable');
  expect(await verifyForecastCaptcha(client, undefined, signal)).toBe('required');
  expect(request).toHaveBeenCalledTimes(2);
});

test('a successful verification cannot clear a newer limit event', async () => {
  const { requireForecastCaptcha, verifyForecastCaptcha } =
    await import('../src/lib/forecast-captcha-server');
  let finish!: (response: Response) => void;
  vi.spyOn(globalThis, 'fetch')
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValueOnce(Response.json({ status: 'ok', host: 'app.checkbilet.ru' }));
  requireForecastCaptcha(client);
  const first = verifyForecastCaptcha(client, 'first-token', signal);
  requireForecastCaptcha(client);
  finish(Response.json({ status: 'ok', host: 'app.checkbilet.ru' }));
  expect(await first).toBe('required');
  expect(await verifyForecastCaptcha(client, undefined, signal)).toBe('required');
  expect(await verifyForecastCaptcha(client, 'second-token', signal)).toBe('allowed');
  expect(await verifyForecastCaptcha(client, undefined, signal)).toBe('allowed');
});

vi.mock('../src/lib/captcha-consent-server', () => ({
  consumeCaptchaConsent: vi.fn().mockResolvedValue(false),
  registerCaptchaConsent: vi.fn().mockResolvedValue('receipt'),
}));

vi.mock('@/lib/api-usage', () => ({
  recordApiUsage: vi.fn(),
  reserveAirHint: vi.fn(async () => true),
}));
vi.mock('../src/lib/shared-forecasts', () => ({
  saveSharedForecast: vi.fn().mockResolvedValue('test-link'),
}));

test('the price endpoint checks the trusted client before returning a cached or fresh forecast', async () => {
  const { POST } = await import('../src/app/api/price-check/route');
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({ status: 'ok', host: 'app.checkbilet.ru' }))
    .mockResolvedValueOnce(Response.json({ suggestion: 'Buy', confidence: 35 }));
  vi.stubEnv('AIRHINT_API_KEY', 'example-airhint-key');
  const fare = {
    originCode: 'SVO',
    destinationCode: 'AER',
    airline: 'SU',
    price: '9500',
    returnDate: null,
    departureDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  };
  const check = (headers: Record<string, string>, captchaToken?: string, captchaConsent?: string) =>
    POST(
      new Request('https://app.checkbilet.ru/api/price-check', {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...fare, captchaToken, captchaConsent }),
      }),
    );
  const fromProxy = { x_checkbilet_forecast_client: client };
  expect((await check({})).status).toBe(503);
  const rejected = await check({ ...fromProxy, x_checkbilet_forecast_rejected: '1' });
  expect(rejected.status).toBe(429);
  expect(rejected.headers.get('Retry-After')).toBe('5');
  expect(await rejected.json()).toEqual({
    code: 'rate_limited',
    captchaSiteKey: 'example-site-key',
  });
  expect((await check(fromProxy)).status).toBe(403);
  expect(request).not.toHaveBeenCalled();
  const consent = (accepted: boolean) =>
    POST(
      new Request('https://app.checkbilet.ru/api/price-check', {
        method: 'POST',
        headers: {
          ...fromProxy,
          'content-type': 'application/json',
          'sec-fetch-site': 'same-origin',
        },
        body: JSON.stringify({ action: 'captcha_consent', version: '2026-12-27', accepted }),
      }),
    );
  expect((await consent(false)).status).toBe(400);
  expect(await (await consent(true)).json()).toEqual({ id: 'receipt' });
  expect((await check(fromProxy, 'example-token')).status).toBe(403);
  expect(request).not.toHaveBeenCalled();
  const { consumeCaptchaConsent } = await import('../src/lib/captcha-consent-server');
  vi.mocked(consumeCaptchaConsent).mockResolvedValueOnce(true);
  expect((await check(fromProxy, 'example-token', 'receipt')).status).toBe(200);
  expect(request).toHaveBeenCalledTimes(2);
  expect((await consent(true)).status).toBe(409);
  expect((await check(fromProxy)).status).toBe(200);
  expect(request).toHaveBeenCalledTimes(2);
});

test('only the development server accepts a localhost verification', async () => {
  const { requireForecastCaptcha, verifyForecastCaptcha } =
    await import('../src/lib/forecast-captcha-server');
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json({ status: 'ok', host: 'localhost:3112' }),
  );
  requireForecastCaptcha(client);
  expect(await verifyForecastCaptcha(client, 'token', signal)).toBe('required');
  vi.stubEnv('NODE_ENV', 'development');
  expect(await verifyForecastCaptcha(client, 'token', signal)).toBe('allowed');
});
test('counts successful validations and provider throttling only', async () => {
  const { recordApiUsage } = await import('@/lib/api-usage');
  const { requireForecastCaptcha, verifyForecastCaptcha } =
    await import('@/lib/forecast-captcha-server');
  vi.mocked(recordApiUsage).mockClear();
  requireForecastCaptcha(client);
  vi.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({ status: 'failed' }))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ status: 'ok', host: 'app.checkbilet.ru' }));
  for (let i = 0; i < 3; i++) await verifyForecastCaptcha(client, 'token', signal);
  expect(vi.mocked(recordApiUsage).mock.calls).toEqual([
    ['smartcaptcha', '429'],
    ['smartcaptcha', 'ok'],
  ]);
});
