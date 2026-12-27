import type { Pool, PoolClient } from 'pg';
import type { MonitorEvent } from './monitoring.ts';
import { formatReport, moscowDay, reportCutoff, type DailyReport } from './daily-report.ts';

export async function recordSample(
  pool: Pool,
  at: Date,
  healthy: boolean | null,
  usage: { cpu: number | null; ram: number | null; disk: number | null },
) {
  await pool.query(
    `INSERT INTO monitor_samples (minute, healthy, cpu, ram, disk)
     VALUES (date_trunc('minute', $1::timestamptz), $2, $3, $4, $5)
     ON CONFLICT (minute) DO NOTHING`,
    [at, healthy, usage.cpu, usage.ram, usage.disk],
  );
}

export async function recordRequest(
  pool: Pool,
  event: Extract<MonitorEvent, { type: 'request' }>,
  at: Date,
) {
  if (
    !['price', 'refresh'].includes(event.route) ||
    !Number.isInteger(event.status) ||
    event.status < 100 ||
    event.status > 599 ||
    !Number.isInteger(event.duration) ||
    event.duration < 0 ||
    event.duration > 2147483647
  )
    return;
  await pool.query(
    'INSERT INTO monitor_requests (recorded_at, route, status, duration) VALUES ($1, $2, $3, $4)',
    [at, event.route, event.status, event.duration],
  );
}

export async function loadReport(client: PoolClient | Pool, day: string) {
  const { rows } = await client.query<DailyReport>(
    `WITH bounds AS (
       SELECT $1::date::timestamp AT TIME ZONE 'Europe/Moscow' AS start_at,
              ($1::date + 1)::timestamp AT TIME ZONE 'Europe/Moscow' AS end_at
     ), samples AS (
       SELECT count(healthy)::int AS checks, count(*) FILTER (WHERE NOT healthy)::int AS failures,
              avg(cpu) AS "cpuMean", max(cpu) AS "cpuPeak", avg(ram) AS "ramMean", max(ram) AS "ramPeak",
              (array_agg(disk ORDER BY minute DESC) FILTER (WHERE disk IS NOT NULL))[1] AS disk
       FROM monitor_samples, bounds WHERE minute >= start_at AND minute < end_at
     ), traffic AS (
       SELECT count(*) FILTER (WHERE route = 'price')::int AS prices,
              count(*) FILTER (WHERE route = 'refresh')::int AS refreshes,
              percentile_disc(0.95) WITHIN GROUP (ORDER BY duration) AS p95,
              count(*) FILTER (WHERE status BETWEEN 500 AND 599)::int AS errors,
              count(*) FILTER (WHERE status = 429)::int AS blocked
       FROM monitor_requests, bounds WHERE recorded_at >= start_at AND recorded_at < end_at
     ), airhint AS (
       SELECT coalesce(sum(attempts), 0)::int AS attempts,
              count(*) FILTER (WHERE attempts >= 20)::int AS limited
       FROM airhint_usage WHERE day = $1::date
     )
     SELECT samples.*, traffic.*, airhint.*, coalesce(captcha, 0) AS captcha, coalesce(captcha_429, 0) AS "captcha429",
            coalesce((SELECT total FROM api_usage WHERE provider = 'airhint'
                      AND kind = '429' AND period = $1::date), 0) AS "airhint429"
     FROM samples, traffic, airhint LEFT JOIN report_days ON day = $1::date`,
    [day],
  );
  return formatReport(day, rows[0]);
}

export async function sendDueReports(
  pool: Pool,
  now: Date,
  send: (message: string) => Promise<void>,
) {
  const cutoff = reportCutoff(now);
  const client = await pool.connect();
  try {
    await client.query(
      `INSERT INTO report_days (day)
       SELECT generate_series(
         coalesce((SELECT max(day) + 1 FROM report_days WHERE sent_at IS NOT NULL),
                  (SELECT (min(minute) AT TIME ZONE 'Europe/Moscow')::date FROM monitor_samples)),
         $1::date, interval '1 day'
       )::date ON CONFLICT (day) DO NOTHING`,
      [cutoff],
    );
    while (true) {
      await client.query('BEGIN');
      const { rows } = await client.query<{ day: string }>(
        `SELECT day::text AS day FROM report_days WHERE sent_at IS NULL AND day <= $1::date
         ORDER BY day LIMIT 1 FOR UPDATE`,
        [cutoff],
      );
      if (!rows.length) {
        await client.query('COMMIT');
        return;
      }
      const { day } = rows[0];
      await send(await loadReport(client, day));
      await client.query(
        'UPDATE report_days SET sent_at = clock_timestamp() WHERE day = $1::date',
        [day],
      );
      await client.query('COMMIT');
    }
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

const airHintThresholds = [4000, 4500, 4800];
const airHintQuota = 5000;
const formatCount = (value: number) => value.toLocaleString('ru-RU').replaceAll('\u00a0', ' ');

export async function sendAirHintAlerts(
  pool: Pool,
  now: Date,
  send: (message: string) => Promise<void>,
) {
  const period = moscowDay(now).slice(0, 7) + '-01';
  const client = await pool.connect();
  try {
    const { rows } = await client.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM api_calls
       WHERE provider = 'airhint'
         AND created_at >= ($1::date::timestamp AT TIME ZONE 'Europe/Moscow')
         AND created_at < (($1::date + interval '1 month') AT TIME ZONE 'Europe/Moscow')`,
      [period],
    );
    const total = rows[0].total;
    const month = now
      .toLocaleDateString('ru-RU', {
        timeZone: 'Europe/Moscow',
        month: 'long',
        year: 'numeric',
      })
      .replace(/ г\.$/, '');
    for (const threshold of airHintThresholds) {
      if (total < threshold) break;
      await client.query('BEGIN');
      const claimed = await client.query(
        `INSERT INTO api_alerts (provider, period, kind) VALUES ('airhint', $1::date, $2)
         ON CONFLICT DO NOTHING`,
        [period, String(threshold)],
      );
      if (claimed.rowCount) {
        const remaining = Math.max(0, airHintQuota - total);
        await send(
          `Чекбилет. AirHint за ${month}: достигнут порог ${formatCount(threshold)}. ` +
            `Использовано ${formatCount(total)} из ${formatCount(airHintQuota)}, осталось ${formatCount(remaining)}.`,
        );
      }
      await client.query('COMMIT');
    }
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
