import type { PoolClient } from 'pg';

const bounds = `WITH bounds AS (
 SELECT $1::date::timestamp AT TIME ZONE 'Europe/Moscow' AS start_at,
 ($2::date + 1)::timestamp AT TIME ZONE 'Europe/Moscow' AS end_at
)`;
const demand = `${bounds}, demand AS (
 SELECT origin_code, destination_code, source, outcome, 1 AS weight FROM price_checks, bounds
 WHERE created_at >= start_at AND created_at < end_at
 AND source IN ('check','cache')
 AND NOT (utm @> '{"utm_source":"qa","utm_campaign":"analytics"}')
 UNION ALL
 SELECT origin_code, destination_code, source, outcome, count AS weight FROM daily_checks
 WHERE day BETWEEN $1::date AND $2::date AND source IN ('check','cache')
)`;

export async function loadDashboard(client: PoolClient, from: string, to: string) {
  const period = [from, to];
  const events = await client.query<{ opens: number; purchases: number }>(
    `SELECT coalesce(sum(count) FILTER (WHERE event='open'), 0)::int AS opens,
    coalesce(sum(count) FILTER (WHERE event='purchase'), 0)::int AS purchases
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
 count(*) FILTER (WHERE http_status IS NULL OR http_status>=400)::int AS errors,
 count(*) FILTER (WHERE http_status=429)::int AS limited
FROM api_calls,bounds WHERE created_at >= start_at AND created_at < end_at
GROUP BY provider ORDER BY provider`,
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
  return {
    demand: totals.rows[0],
    events: events.rows[0],
    routes: routes.rows,
    providers: providers.rows,
    technical: technical.rows[0],
  };
}
