import type { PoolClient } from 'pg';

const bounds = `WITH bounds AS (
 SELECT $1::date::timestamp AT TIME ZONE 'Europe/Moscow' AS start_at,
 ($2::date + 1)::timestamp AT TIME ZONE 'Europe/Moscow' AS end_at
)`;
const demand = `${bounds}, demand AS (
 SELECT origin_code, destination_code, source, outcome, 1 AS weight FROM price_checks, bounds
 WHERE created_at >= start_at AND created_at < end_at
 AND (history_key IS NULL OR EXISTS (
   SELECT 1 FROM analytics_consents AS grant_record
   WHERE grant_record.history_key = price_checks.history_key AND grant_record.revoked_at IS NULL
 ))
 AND source IN ('check','cache')
 AND NOT (utm @> '{"utm_source":"qa","utm_campaign":"analytics"}')
 UNION ALL
 SELECT origin_code, destination_code, source, outcome, count AS weight FROM daily_checks
 WHERE day BETWEEN $1::date AND $2::date AND source IN ('check','cache')
)`;

export async function loadDashboard(
  client: PoolClient,
  from: string,
  to: string,
  filter: { selected?: boolean; search?: string } = {},
) {
  const period = [from, to];
  const events = await client.query<{
    opens: number;
    purchases: number;
    partner: number;
    direct: number;
    skipped: number;
    missingToken: number;
    started: string | null;
  }>(
    `SELECT coalesce(sum(count) FILTER (WHERE event='open'), 0)::int AS opens,
    coalesce(sum(count) FILTER (WHERE event IN ('purchase','purchase_direct','purchase_partner')), 0)::int AS purchases,
    coalesce(sum(count) FILTER (WHERE event='purchase_direct'),0)::int AS direct,
    coalesce(sum(count) FILTER (WHERE event='purchase_partner'),0)::int AS partner,
    coalesce(sum(count) FILTER (WHERE event='travelpayouts_local_limit'),0)::int AS skipped,
    coalesce(sum(count) FILTER (WHERE event='travelpayouts_missing_token'),0)::int AS "missingToken",
    (SELECT min(day)::text FROM daily_events WHERE event='travelpayouts_started') AS started
    FROM daily_events WHERE day BETWEEN $1::date AND $2::date`,
    period,
  );
  const totals = await client.query<{
    checks: number;
    cached: number;
    advice: number;
    unavailable: number;
    limited: number;
    noAdvice: number;
  }>(
    `${demand}
SELECT coalesce(sum(weight),0)::int AS checks,
 coalesce(sum(weight) FILTER (WHERE source='cache'),0)::int AS cached,
 coalesce(sum(weight) FILTER (WHERE outcome='advice'),0)::int AS advice,
 coalesce(sum(weight) FILTER (WHERE outcome='unavailable'),0)::int AS unavailable,
 coalesce(sum(weight) FILTER (WHERE outcome='daily_limit'),0)::int AS limited,
 coalesce(sum(weight) FILTER (WHERE outcome='no_advice'),0)::int AS "noAdvice"
FROM demand`,
    period,
  );
  const routes = await client.query<{ route: string; checks: number }>(
    `${demand}
SELECT origin_code || ' → ' || destination_code AS route, sum(weight)::int AS checks
FROM demand GROUP BY route ORDER BY checks DESC,route LIMIT 10`,
    period,
  );
  const providers = await client.query<{
    provider: string;
    calls: number;
    errors: number;
    limited: number;
  }>(
    `${bounds}
SELECT provider,count(*)::int AS calls,
 count(*) FILTER (WHERE http_status IS NULL OR http_status>=400 OR outcome IN ('invalid_link','timeout','network_error','http_error'))::int AS errors,
 count(*) FILTER (WHERE http_status=429)::int AS limited
FROM api_calls,bounds WHERE created_at >= start_at AND created_at < end_at
GROUP BY provider ORDER BY provider`,
    period,
  );
  const links = await client.query<{
    success: number;
    timeouts: number;
    median: number | null;
    p95: number | null;
  }>(
    `${bounds}
SELECT count(*) FILTER (WHERE outcome='success')::int AS success,
 count(*) FILTER (WHERE outcome='timeout')::int AS timeouts,
 percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms) AS median,
 percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms) AS p95
FROM api_calls,bounds WHERE provider='travelpayouts' AND created_at>=start_at AND created_at<end_at`,
    period,
  );
  const technical = await client.query<{
    samples: number;
    failures: number;
    cpu: number | null;
    ram: number | null;
    disk: number | null;
    requests: number;
    p95: number | null;
    errors: number;
    blocked: number;
    limited: number;
  }>(
    `${bounds}, samples AS (
 SELECT count(healthy)::int AS samples, count(*) FILTER(WHERE NOT healthy)::int AS failures,
 max(cpu) AS cpu,max(ram) AS ram,
 (array_agg(disk ORDER BY minute DESC) FILTER(WHERE disk IS NOT NULL))[1] AS disk
 FROM monitor_samples,bounds WHERE minute>=start_at AND minute<end_at
), traffic AS (
 SELECT count(*)::int AS requests,percentile_disc(0.95) WITHIN GROUP (ORDER BY duration) AS p95,
 count(*) FILTER(WHERE status BETWEEN 500 AND 599)::int AS errors,
 count(*) FILTER(WHERE status=429)::int AS blocked
 FROM monitor_requests,bounds WHERE recorded_at>=start_at AND recorded_at<end_at
)
SELECT samples.*,traffic.*,
 (SELECT count(*)::int FROM airhint_usage WHERE day BETWEEN $1::date AND $2::date AND attempts>=20) AS limited
FROM samples,traffic`,
    period,
  );
  const utm = await client.query<{
    utm: Record<string, string>;
    openings: number;
    checks: number;
    lastOpening: string | null;
  }>(
    `${bounds}, activity AS (
    SELECT utm, count AS openings, 0 AS checks, day FROM daily_utm_openings
    WHERE NOT $3::boolean OR day BETWEEN $1::date AND $2::date
    UNION ALL
    SELECT utm, 0, 1, NULL::date FROM price_checks, bounds
    WHERE (NOT $3::boolean OR (created_at >= start_at AND created_at < end_at))
    AND source IN ('check','cache')
    AND (history_key IS NULL OR EXISTS (
      SELECT 1 FROM analytics_consents AS grant_record
      WHERE grant_record.history_key = price_checks.history_key AND grant_record.revoked_at IS NULL
    ))
  )
  SELECT utm, sum(openings)::int AS openings, sum(checks)::int AS checks, max(day)::text AS "lastOpening"
  FROM activity
  WHERE utm <> '{}' AND NOT (utm @> '{"utm_source":"qa","utm_campaign":"analytics"}')
  AND ($4 = '' OR EXISTS (SELECT 1 FROM jsonb_each_text(utm) WHERE strpos(lower(value),lower($4)) > 0))
  GROUP BY utm ORDER BY openings DESC, checks DESC, utm`,
    [from, to, filter.selected ?? false, filter.search ?? ''],
  );
  return {
    utm: utm.rows,
    utmFilter: filter,
    demand: totals.rows[0],
    events: events.rows[0],
    aviasales: { ...events.rows[0], ...links.rows[0] },
    routes: routes.rows,
    providers: providers.rows,
    technical: technical.rows[0],
  };
}
