import { expect, test } from 'vitest';
import { Pool } from 'pg';
import { migrateLegacyRecords } from '../src/lib/legacy-cleanup.ts';

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'the approved batch preserves totals, leaves active records untouched and restores aggregates',
  async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL TIME ZONE 'Europe/Moscow'");
      for (const table of [
        'price_checks',
        'daily_checks',
        'shared_forecasts',
        'airhint_usage',
        'destruction_log',
      ]) {
        await client.query(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL)`);
      }
      await client.query(`INSERT INTO price_checks
        (origin_code, destination_code, airline, departure_date, amount_rub, source, outcome, utm)
        SELECT 'SVO','LED','SU',current_date,1000,'check','advice',
          CASE WHEN n = 1 THEN '{"utm_source":"qa","utm_campaign":"analytics"}'::jsonb ELSE '{}'::jsonb END
        FROM generate_series(1,67) n`);
      await client.query(
        `INSERT INTO daily_checks VALUES (current_date,'SVO','LED','check','advice',3)`,
      );
      await client.query(`INSERT INTO shared_forecasts (fare,original_result,latest_result,managed_cleanup)
        SELECT jsonb_build_object('departureDate',current_date+n), '{}','{}',false
        FROM generate_series(-4,0) n`);
      await client.query(`INSERT INTO airhint_usage (client,day,attempts,managed_cleanup)
        SELECT n::text,current_date+n,1,false FROM generate_series(-2,0) n`);
      const expected = { checks: 67, forecasts: 4, limits: 2 };
      await expect(migrateLegacyRecords(client, { ...expected, checks: 66 })).rejects.toThrow();
      expect((await client.query('SELECT count(*) FROM price_checks')).rows[0].count).toBe('67');
      const result = await migrateLegacyRecords(client, expected);
      expect(result).toEqual(expected);
      expect((await client.query('SELECT count(*) FROM price_checks')).rows[0].count).toBe('0');
      expect((await client.query('SELECT count(*) FROM shared_forecasts')).rows[0].count).toBe('1');
      expect((await client.query('SELECT count(*) FROM airhint_usage')).rows[0].count).toBe('1');
      expect((await client.query('SELECT sum(count) FROM daily_checks')).rows[0].sum).toBe('70');
      expect(
        (await client.query("SELECT sum(count) FROM daily_checks WHERE source='check'")).rows[0]
          .sum,
      ).toBe('69');
      expect((await client.query('SELECT count(*) FROM destruction_log')).rows[0].count).toBe('73');
      const totals = await client.query(
        'SELECT day::text, origin_code, destination_code, source, outcome, count FROM daily_checks ORDER BY day, source',
      );
      await client.query('CREATE TEMP TABLE restored (LIKE daily_checks INCLUDING ALL)');
      await client.query(
        'INSERT INTO restored SELECT * FROM jsonb_populate_recordset(NULL::daily_checks,$1::jsonb)',
        [JSON.stringify(totals.rows)],
      );
      expect(
        (
          await client.query(
            'SELECT day::text, origin_code, destination_code, source, outcome, count FROM restored ORDER BY day, source',
          )
        ).rows,
      ).toEqual(totals.rows);
      await expect(migrateLegacyRecords(client, expected)).rejects.toThrow();
    } finally {
      await client.query('ROLLBACK');
      client.release();
      await pool.end();
    }
  },
);
