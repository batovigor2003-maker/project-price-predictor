import assert from 'node:assert/strict';
import { test } from 'vitest';
import { sharedForecastTiming } from '../src/lib/shared-forecast-status.ts';

const initial = {
  fare: { departureDate: '2027-01-03' },
  createdAt: new Date('2027-01-01T04:00:00Z'),
  sharedAt: new Date('2027-01-01T12:00:00Z'),
  refreshedAt: null,
};

test('shared forecast is refreshed at 24 hours after sharing or the last refresh', () => {
  assert.equal(
    sharedForecastTiming(initial, new Date('2027-01-02T11:59:59.999Z')).needsRefresh,
    false,
  );
  assert.equal(sharedForecastTiming(initial, new Date('2027-01-02T12:00:00Z')).needsRefresh, true);

  const refreshed = { ...initial, refreshedAt: new Date('2027-01-02T12:10:00Z') };
  assert.equal(
    sharedForecastTiming(refreshed, new Date('2027-01-03T12:09:59.999Z')).needsRefresh,
    false,
  );
  assert.equal(
    sharedForecastTiming(refreshed, new Date('2027-01-03T12:10:00Z')).needsRefresh,
    true,
  );
  assert.equal(sharedForecastTiming(refreshed).calculatedAt, '2027-01-02T12:10:00.000Z');
});

test('a flight remains eligible until the end of its Moscow departure date', () => {
  assert.equal(sharedForecastTiming(initial, new Date('2027-01-03T20:59:59.999Z')).expired, false);
  assert.equal(sharedForecastTiming(initial, new Date('2027-01-03T21:00:00Z')).expired, true);
});
