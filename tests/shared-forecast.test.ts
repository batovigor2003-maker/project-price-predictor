import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import { Pool } from 'pg';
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

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'the Moscow cutoff applies to metadata, preview, page and refresh before cleanup',
  async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const { saveSharedForecast, refreshSharedForecast, markForecastShared } =
      await import('../src/lib/shared-forecasts');
    const { getSharedForecast } = await import('../src/lib/shared-forecasts');
    const { cleanForecasts } = await import('../src/lib/history-cleanup.ts');
    const fare = {
      ...initial.fare,
      originCode: 'SVO',
      destinationCode: 'LED',
      airline: 'SU',
      amount: 9500,
      returnDate: null,
    };
    const result = { forecast: { suggestion: 'Buy' as const, dropProbability: 32 } };
    const id = (await saveSharedForecast(fare, result))!;

    try {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2027-01-03T20:59:59.999Z'));
      assert.ok(await getSharedForecast(id));
      vi.setSystemTime(new Date('2027-01-03T21:00:00Z'));
      assert.equal(await getSharedForecast(id), 'expired');
      assert.deepEqual(await refreshSharedForecast(id, null), { status: 'expired' });
      await markForecastShared(id);
      assert.equal(
        (await pool.query('SELECT shared_at FROM shared_forecasts WHERE id=$1', [id])).rows[0]
          .shared_at,
        null,
      );
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await cleanForecasts(client, '2027-01-04');
        assert.equal(
          (await client.query('SELECT id FROM shared_forecasts WHERE id=$1', [id])).rowCount,
          0,
        );
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
    } finally {
      vi.useRealTimers();
      await pool.end();
    }
  },
);
