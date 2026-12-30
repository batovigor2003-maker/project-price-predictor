import { afterEach, expect, test, vi } from 'vitest';
import {
  waitForForecastDisplay,
  createPriceCheckRequester,
} from '../src/lib/forecast-captcha-client';
import { forecastRateLimitNotice } from '../src/lib/forecast-rate-limit';

const fare = {
  originCode: 'SVO',
  destinationCode: 'AER',
  airline: 'SU',
  price: '9500',
  departureDate: '2027-01-18',
  returnDate: null,
};
const signal = new AbortController().signal;
const result = {
  forecast: { suggestion: 'Buy', dropProbability: 31 },
  sharePath: '/forecast/example',
};
const limited = () =>
  Response.json(
    { code: 'rate_limited', captchaSiteKey: 'example-site' },
    {
      status: 429,
      headers: { 'Retry-After': '5' },
    },
  );

afterEach(() => vi.restoreAllMocks());

test('the first submission and the ready share link need no challenge', async () => {
  const verify = vi.fn().mockResolvedValue('token');
  const check = createPriceCheckRequester(verify, async () => 'receipt');
  const request = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(result));
  expect(await check(fare, signal)).toEqual({ result });
  expect(verify).not.toHaveBeenCalled();
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual(fare);
});

test('waits after 429 and sends a new token only on a manual retry', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(0);
  const verify = vi.fn().mockResolvedValue('new-token');
  const check = createPriceCheckRequester(verify, async () => 'receipt');
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(limited())
    .mockResolvedValueOnce(Response.json(result))
    .mockResolvedValueOnce(Response.json(result));
  expect(await check(fare, signal)).toEqual({ notice: forecastRateLimitNotice });
  clock.mockReturnValue(4999);
  expect(await check(fare, signal)).toEqual({ notice: forecastRateLimitNotice });
  expect(request).toHaveBeenCalledTimes(1);
  expect(verify).not.toHaveBeenCalled();
  clock.mockReturnValue(5000);
  expect(await check(fare, signal)).toEqual({ result });
  expect(verify).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({
    ...fare,
    captchaToken: 'new-token',
    captchaConsent: 'receipt',
  });
  expect(await check(fare, signal)).toEqual({ result });
  expect(verify).toHaveBeenCalledTimes(1);
});

test('a refusal stays distinct from a failed verification', async () => {
  const check = createPriceCheckRequester(vi.fn(), async () => false);
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      Response.json({ code: 'captcha_required', captchaSiteKey: 'site' }, { status: 403 }),
    );
  await check(fare, signal);
  expect(await check(fare, signal)).toEqual({
    notice: 'Проверку можно повторить позже.',
    declined: true,
  });
  expect(request).toHaveBeenCalledOnce();
});

test('a rejected or unavailable verification keeps the fare for a new attempt', async () => {
  const verify = vi.fn().mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValue('token');
  const check = createPriceCheckRequester(verify, async () => 'receipt');
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      Response.json({ code: 'captcha_required', captchaSiteKey: 'site' }, { status: 403 }),
    )
    .mockResolvedValueOnce(
      Response.json({ code: 'captcha_unavailable', captchaSiteKey: 'site' }, { status: 503 }),
    )
    .mockResolvedValueOnce(Response.json(result));
  expect(await check(fare, signal)).toHaveProperty('notice');
  expect(await check(fare, signal)).toHaveProperty('notice');
  expect(request).toHaveBeenCalledTimes(1);
  expect(await check(fare, signal)).toHaveProperty('notice');
  expect(await check(fare, signal)).toEqual({ result });
  expect(verify).toHaveBeenCalledTimes(3);
});

test('a form or card can retry after the mark expires without loading the widget', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(0);
  const verify = vi.fn().mockResolvedValue('token');
  const check = createPriceCheckRequester(verify, async () => 'receipt');
  vi.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(limited())
    .mockResolvedValueOnce(Response.json(result));
  await check(fare, signal);
  clock.mockReturnValue(15 * 60 * 1000);
  expect(await check(fare, signal)).toEqual({ result });
  expect(verify).not.toHaveBeenCalled();
});
test('daily exhaustion shows a notice without a captcha', async () => {
  const verify = vi.fn();
  const check = createPriceCheckRequester(verify, async () => 'receipt');
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json({ code: 'daily_limit' }, { status: 503 }),
  );
  for (let i = 0; i < 2; i++)
    expect(await check(fare, signal)).toEqual({ notice: 'Прогноз временно недоступен' });
  expect(verify).not.toHaveBeenCalled();
});

test('waits only for the remaining part of the two-second forecast preview', async () => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  try {
    const controller = new AbortController();
    const start = performance.now();
    await vi.advanceTimersByTimeAsync(500);
    const ready = vi.fn();
    const pending = waitForForecastDisplay(start, controller.signal).then(ready);
    await vi.advanceTimersByTimeAsync(1499);
    expect(ready).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(ready).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(500);
    await waitForForecastDisplay(start, controller.signal);
    const cancelled = waitForForecastDisplay(performance.now(), controller.signal);
    controller.abort();
    await cancelled;
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

test('declining a challenge preserves the fare and makes no widget or forecast request', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(0);
  const verify = vi.fn();
  const ask = vi.fn().mockResolvedValue(null);
  const check = createPriceCheckRequester(verify, ask);
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(limited())
    .mockResolvedValueOnce(Response.json(result));
  await check(fare, signal);
  expect(ask).not.toHaveBeenCalled();
  clock.mockReturnValue(5000);
  expect(await check(fare, signal)).toHaveProperty('notice');
  expect(ask).toHaveBeenCalledOnce();
  expect(verify).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledOnce();
  clock.mockReturnValue(15 * 60 * 1000);
  expect(await check(fare, signal)).toEqual({ result });
  expect(ask).toHaveBeenCalledOnce();
});

test('a failed or cancelled confirmation never loads the widget', async () => {
  const verify = vi.fn();
  const controller = new AbortController();
  const ask = vi
    .fn()
    .mockRejectedValueOnce(new Error('Unavailable'))
    .mockImplementationOnce(async () => {
      controller.abort();
      return 'receipt';
    });
  const check = createPriceCheckRequester(verify, ask);
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      Response.json({ code: 'captcha_required', captchaSiteKey: 'site' }, { status: 403 }),
    );
  await check(fare, signal);
  expect(await check(fare, signal)).toHaveProperty('notice');
  expect(await check(fare, controller.signal)).toHaveProperty('notice');
  expect(verify).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledOnce();
});
