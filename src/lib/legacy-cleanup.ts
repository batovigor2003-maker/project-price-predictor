import type { PoolClient } from 'pg';

type Batch = { checks: number; forecasts: number; limits: number };

const cutoff = "(now() AT TIME ZONE 'Europe/Moscow')::date";

export async function legacyCounts(client: PoolClient): Promise<Batch> {
  const { rows } = await client.query<Batch>(`
    SELECT
      (SELECT count(*)::int FROM price_checks WHERE history_key IS NULL) AS checks,
      (SELECT count(*)::int FROM shared_forecasts
       WHERE NOT managed_cleanup AND fare->>'departureDate' < ${cutoff}::text) AS forecasts,
      (SELECT count(*)::int FROM airhint_usage
       WHERE NOT managed_cleanup AND day < ${cutoff}) AS limits
  `);
  return rows[0];
}

async function totalChecks(client: PoolClient) {
  const { rows } = await client.query<{ total: string }>(
    'SELECT coalesce(sum(count),0) AS total FROM daily_checks',
  );
  return Number(rows[0].total);
}

export async function migrateLegacyRecords(client: PoolClient, expected: Batch) {
  await client.query(
    'LOCK TABLE price_checks, daily_checks, shared_forecasts, airhint_usage IN SHARE ROW EXCLUSIVE MODE',
  );
  const actual = await legacyCounts(client);
  if (
    actual.checks !== expected.checks ||
    actual.forecasts !== expected.forecasts ||
    actual.limits !== expected.limits
  )
    throw new Error('Legacy records differ from the approved batch');

  const before = await totalChecks(client);
  await client.query(`
    INSERT INTO daily_checks (day, origin_code, destination_code, source, outcome, count)
    SELECT (created_at AT TIME ZONE 'Europe/Moscow')::date, origin_code, destination_code,
      CASE WHEN utm @> '{"utm_source":"qa","utm_campaign":"analytics"}' THEN 'qa' ELSE source END,
      outcome, count(*)::int
    FROM price_checks WHERE history_key IS NULL
    GROUP BY 1,2,3,4,5
    ON CONFLICT (day,origin_code,destination_code,source,outcome)
    DO UPDATE SET count = daily_checks.count + excluded.count
  `);
  if ((await totalChecks(client)) !== before + expected.checks)
    throw new Error('Daily totals do not match the approved batch');

  const checks = await client.query(`
    WITH removed AS (DELETE FROM price_checks WHERE history_key IS NULL RETURNING id)
    INSERT INTO destruction_log (subject_ref, category, reason)
    SELECT gen_random_uuid(), 'История проверок и UTM, запись № ' || id,
      'Переход к дневным итогам' FROM removed
  `);
  const forecasts = await client.query(`
    WITH removed AS (
      DELETE FROM shared_forecasts
      WHERE NOT managed_cleanup AND fare->>'departureDate' < ${cutoff}::text RETURNING id
    )
    INSERT INTO destruction_log (subject_ref, category, reason)
    SELECT id, 'Параметры билета и прогноз', 'Дата вылета прошла' FROM removed
  `);
  const limits = await client.query(`
    WITH removed AS (
      DELETE FROM airhint_usage WHERE NOT managed_cleanup AND day < ${cutoff} RETURNING day
    )
    INSERT INTO destruction_log (subject_ref, category, reason)
    SELECT gen_random_uuid(), 'Суточный идентификатор за ' || day, 'Окончание суток' FROM removed
  `);
  if (
    checks.rowCount !== expected.checks ||
    forecasts.rowCount !== expected.forecasts ||
    limits.rowCount !== expected.limits
  )
    throw new Error('Legacy cleanup count mismatch');
  await client.query(
    'UPDATE shared_forecasts SET managed_cleanup = true WHERE NOT managed_cleanup',
  );
  await client.query('UPDATE airhint_usage SET managed_cleanup = true WHERE NOT managed_cleanup');
  return actual;
}
