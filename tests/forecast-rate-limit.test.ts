import { expect, test } from 'vitest';
import { forecastRateLimitNotice, isForecastRateLimited } from '../src/lib/forecast-rate-limit';

test('only HTTP 429 indicates the forecast request limit', () => {
  expect(isForecastRateLimited(429)).toBe(true);
  for (const status of [200, 400, 404, 500, 503]) {
    expect(isForecastRateLimited(status)).toBe(false);
  }
  expect(forecastRateLimitNotice).toBe('Слишком много запросов. Попробуйте чуть позже.');
});
