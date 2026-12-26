import { expect, test } from 'vitest';
import { Pool } from 'pg';
import { parseReport } from '../src/lib/metrika-report';
import { authorized } from '../src/lib/dashboard-auth';
import { loadDashboard } from '../src/lib/dashboard';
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
      const data = await loadDashboard(client, '2098-01-02', '2098-01-02');
      expect(data.demand).toMatchObject({ checks: 1, cached: 1 });
      expect(data.routes).toEqual([{ route: 'SVO → AER', checks: 1 }]);
      expect(data.providers).toEqual([{ provider: 'airhint', calls: 1, errors: 0, limited: 0 }]);
      expect(data.technical.p95).toBeNull();
      await client.query(
        "INSERT INTO daily_checks (day, origin_code, destination_code, source, outcome, count) VALUES ('2098-01-02','SVO','AER','check','advice',4)",
      );
      const combined = await loadDashboard(client, '2098-01-02', '2098-01-02');
      expect(combined.demand).toMatchObject({ checks: 5, cached: 1, advice: 5 });
      expect(combined.routes).toEqual([{ route: 'SVO → AER', checks: 5 }]);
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
