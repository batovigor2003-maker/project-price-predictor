import { expect, test, vi } from 'vitest';
import { Pool } from 'pg';
import { parseReport } from '../src/lib/metrika-report';
import { authorized } from '../src/lib/dashboard-auth';
import { loadDashboard } from '../src/lib/dashboard';
import { previousPeriod } from '../src/app/analytics/periods';
import { parseBreakdown } from '../src/lib/metrika-report';
import { parseVisibleVisits, visibleVisits } from '../src/lib/metrika-report';

test('does not request visible advice before tracking started', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  vi.stubEnv('METRIKA_READ_TOKEN', 'test');
  try {
    expect(await visibleVisits('2026-12-01', '2026-12-29')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

test('uses unique visits with a visible recommendation and rejects incomplete reports', () => {
  expect(parseVisibleVisits({ totals: [4], sampled: false })).toBe(4);
  expect(parseVisibleVisits({ totals: [0], sampled: false })).toBe(0);
  expect(parseVisibleVisits({ totals: [4], sampled: true })).toBeNull();
  expect(parseVisibleVisits({ totals: [3.5] })).toBeNull();
});

test('compares complete Moscow periods and skips the unfinished day', () => {
  expect(previousPeriod('2026-12-01', '2026-12-07', '2026-12-08')).toEqual({
    from: '2026-11-24',
    to: '2026-11-30',
  });
  expect(previousPeriod('2026-12-01', '2026-12-08', '2026-12-08')).toBeNull();
});

test('uses target visits instead of repeated goal reaches and rejects partial reports', () => {
  const report = { data: [{ dimensions: [{ name: 'Поиск' }], metrics: [10, 4] }], total_rows: 1 };
  expect(parseBreakdown(report)).toEqual([{ name: 'Поиск', visits: 10, submitted: 4 }]);
  expect(parseBreakdown({ ...report, total_rows: 2 })).toBeNull();
  expect(parseBreakdown({ ...report, sampled: true })).toBeNull();
});
test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'uses Moscow dates, excludes QA from demand and includes all API calls',
  async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`INSERT INTO price_checks(created_at,origin_code,destination_code,airline,departure_date,amount_rub,source,outcome,utm) VALUES
('2098-01-01 21:00:00+00','SVO','AER','SU','2098-01-10',9000,'cache','advice','{}'),
('2098-01-02 00:00:00+00','SVO','AER','SU','2098-01-10',9000,'check','advice','{"utm_source":"qa","utm_campaign":"analytics"}'),
('2098-01-02 21:00:00+00','SVO','AER','SU','2098-01-10',9000,'check','advice','{}')`);
      await client.query(
        "INSERT INTO api_calls(created_at,provider,http_status) VALUES ('2098-01-02 00:00:00+00','airhint',200)",
      );
      await client.query(`INSERT INTO daily_utm_openings(day,utm,count) VALUES
        ('2098-01-02','{"utm_source":"dashboard-test"}',2),('2098-01-03','{"utm_source":"dashboard-test"}',3)`);
      await client.query(
        `UPDATE price_checks SET utm='{"utm_source":"dashboard-test"}' WHERE created_at='2098-01-01 21:00:00+00'`,
      );
      const data = await loadDashboard(client, '2098-01-02', '2098-01-02');
      expect(data.utm.filter((row) => row.utm.utm_source === 'dashboard-test')).toEqual([
        {
          utm: { utm_source: 'dashboard-test' },
          openings: 5,
          checks: 1,
          lastOpening: '2098-01-03',
        },
      ]);
      const filtered = await loadDashboard(client, '2098-01-02', '2098-01-02', {
        selected: true,
        search: 'DASHBOARD-TEST',
      });
      expect(filtered.utm[0].openings).toBe(2);
      expect(data.demand).toMatchObject({ checks: 1, cached: 1 });
      expect(data.routes).toEqual([{ route: 'SVO → AER', checks: 1 }]);
      expect(data.providers).toEqual([{ provider: 'airhint', calls: 1, errors: 0, limited: 0 }]);
      expect(data.technical.p95).toBeNull();
      await client.query(
        "INSERT INTO daily_checks (day, origin_code, destination_code, source, outcome, count) VALUES ('2098-01-02','SVO','AER','check','advice',4)",
      );
      await client.query(
        "INSERT INTO daily_events(day,event,count) VALUES ('2098-01-02','purchase_partner',3),('2098-01-02','purchase_direct',1),('2098-01-02','purchase',2)",
      );
      await client.query(
        "INSERT INTO api_calls(created_at,provider,http_status,outcome,duration_ms) VALUES ('2098-01-02 00:00:00+00','travelpayouts',200,'invalid_link',100),('2098-01-02 00:00:00+00','travelpayouts',200,'success',300)",
      );
      const combined = await loadDashboard(client, '2098-01-02', '2098-01-02');
      expect(combined.events.purchases).toBe(6);
      expect(combined.aviasales).toMatchObject({
        partner: 3,
        direct: 1,
        success: 1,
        median: 200,
        p95: 290,
      });
      expect(combined.providers).toContainEqual({
        provider: 'travelpayouts',
        calls: 2,
        errors: 1,
        limited: 0,
      });
      expect(combined.demand).toMatchObject({ checks: 5, cached: 1, advice: 5 });
      expect(combined.routes).toEqual([{ route: 'SVO → AER', checks: 5 }]);
      expect(combined.daily).toEqual([
        expect.objectContaining({ day: '2098-01-02', checks: 5, advice: 5, opens: null }),
      ]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
      await pool.end();
    }
  },
);

test('requires a configured password and rejects invalid credentials', () => {
  const header = 'Basic ' + Buffer.from('owner:test-password').toString('base64');
  expect(authorized(header, undefined, undefined)).toBe(false);
  expect(authorized(header, 'owner', 'other')).toBe(false);
  expect(authorized(header, 'owner', 'test-password')).toBe(true);
  expect(authorized('Bearer token', 'owner', 'test-password')).toBe(false);
});

test('distinguishes empty reports from missing metrics', () => {
  expect(parseReport({ totals: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })).toMatchObject({
    users: 0,
    clicks: 0,
  });
  expect(parseReport({ totals: [] })).toBeNull();
  expect(parseReport({ totals: [5, 6, 3, 2, 1, 1, 2, 50, 33.33, 16.67] })).toMatchObject({
    users: 5,
    visits: 6,
    clicks: 2,
    clickConversion: 16.67,
  });
});
