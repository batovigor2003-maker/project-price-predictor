import { afterEach, expect, test, vi } from 'vitest';
import { POST } from '../src/app/api/price-check/route';
import { saveSharedForecast } from '../src/lib/shared-forecasts';

vi.mock('../src/lib/shared-forecasts', () => ({ saveSharedForecast: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

test('price checks reuse a provider forecast and save separate share links', async () => {
  vi.stubEnv('AIRHINT_API_KEY', 'test-key');
  vi.mocked(saveSharedForecast)
    .mockResolvedValueOnce('first')
    .mockResolvedValueOnce('second')
    .mockResolvedValueOnce('third');
  const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const price = new URL(String(input)).searchParams.get('price');
    return Response.json(
      price === '9500'
        ? { suggestion: 'Buy', confidence: 31 }
        : { suggestion: 'Wait', confidence: 62 },
    );
  });
  const fare = {
    originCode: 'SVO',
    destinationCode: 'AER',
    airline: 'SU',
    departureDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    returnDate: null,
  };
  const check = (price: string) =>
    POST(
      new Request('https://app.checkbilet.ru/api/price-check', {
        method: 'POST',
        body: JSON.stringify({ ...fare, price }),
      }),
    );

  const first = await check('9 500');
  const second = await check('9500');
  expect(first.status).toBe(200);
  expect(second.status).toBe(200);
  const cachedForecast = { suggestion: 'Buy', dropProbability: 31 };
  expect(await first.json()).toEqual({ forecast: cachedForecast, sharePath: '/forecast/first' });
  expect(await second.json()).toEqual({ forecast: cachedForecast, sharePath: '/forecast/second' });
  expect(request).toHaveBeenCalledTimes(1);

  const third = await check('9600');
  expect(third.status).toBe(200);
  expect(await third.json()).toEqual({
    forecast: { suggestion: 'Wait', dropProbability: 62 },
    sharePath: '/forecast/third',
  });
  expect(request).toHaveBeenCalledTimes(2);
  expect(saveSharedForecast).toHaveBeenCalledTimes(3);
});
