import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { CheckedFare } from '../src/lib/price-check-service';

vi.mock('@/lib/api-usage', () => ({
  recordApiUsage: vi.fn(),
  reserveAirHint: vi.fn(async () => true),
}));
const fare: CheckedFare = {
  airline: 'SU',
  originCode: 'SVO',
  destinationCode: 'AER',
  departureDate: '2027-01-18',
  returnDate: null,
  amount: 9500,
};
const threeHours = 3 * 60 * 60 * 1000;
const forecast = { suggestion: 'Buy', confidence: 31, price_range: [8000, 12000] };
const signal = new AbortController().signal;

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('AIRHINT_API_KEY', 'test-key');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

test('reuses the full forecast until three hours after receiving it', async () => {
  const { checkFareWithCache } = await import('../src/lib/price-check-service');
  const clock = vi.spyOn(Date, 'now').mockReturnValue(0);
  const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    clock.mockReturnValue(Date.now() + 1000);
    return Response.json(forecast);
  });

  const first = await checkFareWithCache(fare, signal, '192.0.2.1');
  expect(first).toEqual({
    forecast: { suggestion: 'Buy', dropProbability: 31 },
    historicalRange: { min: 8000, max: 12000 },
  });
  clock.mockReturnValue(1000 + threeHours - 1);
  expect(await checkFareWithCache(fare, signal, '192.0.2.1')).toEqual(first);
  expect(request).toHaveBeenCalledTimes(1);

  clock.mockReturnValue(1000 + threeHours);
  expect(await checkFareWithCache(fare, signal, '192.0.2.1')).toEqual(first);
  expect(request).toHaveBeenCalledTimes(2);
});

test.each<Partial<CheckedFare>>([
  { originCode: 'VKO' },
  { destinationCode: 'KZN' },
  { airline: 'S7' },
  { departureDate: '2027-01-19' },
  { returnDate: '2027-01-25' },
  { amount: 9501 },
])('requests a fresh forecast when fare parameters change: %o', async (changes) => {
  const { checkFareWithCache } = await import('../src/lib/price-check-service');
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json(forecast));

  await checkFareWithCache(fare, signal, '192.0.2.1');
  await checkFareWithCache({ ...fare, ...changes }, signal, '192.0.2.1');

  expect(request).toHaveBeenCalledTimes(2);
});

test('evicts the oldest entry when the cache reaches its capacity', async () => {
  const { checkFareWithCache } = await import('../src/lib/price-check-service');
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json(forecast));

  for (let index = 0; index <= 1000; index += 1) {
    await checkFareWithCache({ ...fare, amount: fare.amount + index }, signal, '192.0.2.1');
  }
  await checkFareWithCache({ ...fare, amount: fare.amount + 1000 }, signal, '192.0.2.1');
  expect(request).toHaveBeenCalledTimes(1001);

  await checkFareWithCache(fare, signal, '192.0.2.1');
  expect(request).toHaveBeenCalledTimes(1002);
});

test.each([
  () => Response.json({ suggestion: 'None', price_range: [8000, 12000] }),
  () => new Response(null, { status: 503 }),
  () => new Response(null, { status: 429 }),
])('retries when the previous provider reply had no usable forecast', async (reply) => {
  const { checkFareWithCache } = await import('../src/lib/price-check-service');
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(reply())
    .mockResolvedValueOnce(Response.json(forecast));

  await checkFareWithCache(fare, signal, '192.0.2.1');
  if (request.mock.results.length && reply().status === 429) {
    const { recordApiUsage } = await import('@/lib/api-usage');
    expect(recordApiUsage).toHaveBeenCalledWith('airhint', '429');
  }
  expect(await checkFareWithCache(fare, signal, '192.0.2.1')).toMatchObject({
    forecast: {
      suggestion: 'Buy',
      dropProbability: 31,
    },
  });
  expect(request).toHaveBeenCalledTimes(2);
});
test('cache bypasses reservations and database failure blocks new calls', async () => {
  const { reserveAirHint } = await import('@/lib/api-usage');
  const { checkFareWithCache } = await import('@/lib/price-check-service');
  const request = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(forecast));
  const first = await checkFareWithCache(fare, signal, '192.0.2.1');
  vi.mocked(reserveAirHint).mockRejectedValueOnce(new Error('database unavailable'));
  expect(await checkFareWithCache(fare, signal, '192.0.2.1')).toEqual(first);
  expect(await checkFareWithCache({ ...fare, amount: 20000 }, signal, '192.0.2.1')).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

test('a timeout consumes a slot and cannot be retried after exhaustion', async () => {
  const { reserveAirHint } = await import('@/lib/api-usage');
  const { checkFareWithCache } = await import('@/lib/price-check-service');
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new DOMException('timeout', 'TimeoutError'));
  vi.mocked(reserveAirHint).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await checkFareWithCache(fare, signal, '192.0.2.1');
  await checkFareWithCache(fare, signal, '192.0.2.1');
  expect(request).toHaveBeenCalledTimes(1);
  vi.mocked(reserveAirHint).mockClear();
  expect(await checkFareWithCache(fare, AbortSignal.abort(), '192.0.2.1')).toBeNull();
  expect(reserveAirHint).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
});
