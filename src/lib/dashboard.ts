import type { PoolClient } from 'pg';

const bounds = `WITH bounds AS (
 SELECT $1::date::timestamp AT TIME ZONE 'Europe/Moscow' AS start_at,
 ($2::date + 1)::timestamp AT TIME ZONE 'Europe/Moscow' AS end_at
)`;
const demand = `${bounds}, demand AS (
 SELECT (created_at AT TIME ZONE 'Europe/Moscow')::date AS day, origin_code, destination_code, source, outcome, 1 AS weight, false AS daily_only FROM price_checks, bounds
 WHERE created_at >= start_at AND created_at < end_at
 AND (history_key IS NULL OR EXISTS (
   SELECT 1 FROM analytics_consents AS grant_record
   WHERE grant_record.history_key = price_checks.history_key AND grant_record.revoked_at IS NULL
 ))
 AND source IN ('check','cache')
 AND NOT (utm @> '{"utm_source":"qa","utm_campaign":"analytics"}')
 UNION ALL
 SELECT day, origin_code, destination_code, source, outcome, count AS weight, true AS daily_only FROM daily_checks
 WHERE day BETWEEN $1::date AND $2::date AND source IN ('check','cache')
)`;

// Before per-source coverage was recorded, only fully tracked days have a known denominator.
const traffic = `${bounds}, counts AS (
  SELECT day,event,count FROM daily_events WHERE day BETWEEN $1::date AND $2::date
), coverage AS (
  SELECT day, sum(count) FILTER (WHERE event='open') = sum(count) FILTER (WHERE event='funnel_open')
    AND NOT bool_or(starts_with(event,'covered_open_')) AS legacy_complete
  FROM counts GROUP BY day
), activity AS (
  SELECT day, 'utm:' || utm::text AS key, count AS openings, 0 AS sent, 0 AS covered, 0 AS covered_sent
  FROM daily_utm_openings WHERE day BETWEEN $1::date AND $2::date
  UNION ALL
  SELECT day, substring(event from 6), count, 0, 0, 0 FROM counts
  WHERE starts_with(event,'open_source:') AND event<>'open_source:tagged'
  UNION ALL
  SELECT day, CASE WHEN starts_with(key,'utm:') THEN 'utm:' || substring(key from 5)::jsonb::text ELSE key END,
    0, CASE WHEN kind='submit' THEN count ELSE 0 END,
    CASE WHEN kind='covered_open' THEN count ELSE 0 END,
    CASE WHEN kind='covered_submit' THEN count ELSE 0 END
  FROM counts
  CROSS JOIN LATERAL (VALUES ('submit'), ('covered_open'), ('covered_submit')) AS types(kind)
  CROSS JOIN LATERAL (SELECT substring(event from length(kind)+2) AS key) AS parsed
  WHERE starts_with(event,kind || '_utm:') OR starts_with(event,kind || '_source:')
), daily AS (
  SELECT day,key,sum(openings) AS openings,sum(sent) AS sent,
    CASE WHEN legacy_complete THEN sum(openings) ELSE sum(covered) END AS covered,
    CASE WHEN legacy_complete THEN sum(sent) ELSE sum(covered_sent) END AS covered_sent
  FROM activity LEFT JOIN coverage USING(day) GROUP BY day,key,legacy_complete
), traffic AS (
  SELECT day, CASE WHEN starts_with(key,'utm:') THEN substring(key from 5)::jsonb END AS utm,
    CASE WHEN starts_with(key,'source:') THEN substring(key from 8) END AS source,
    openings,sent,covered,covered_sent
  FROM daily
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
    journeyStart: string | null;
    revisedStart: string | null;
    journeyOpens: number;
    journeyStarted: number;
    journeySubmitted: number;
    journeyPrefilled: number;
    journeyAdvice: number;
    journeyBuy: number;
    journeyShare: number;
    purchases: number;
    partner: number;
    direct: number;
    skipped: number;
    missingToken: number;
    started: string | null;
  }>(
    `SELECT coalesce(sum(count) FILTER (WHERE event='open'), 0)::int AS opens,
    (SELECT min(day)::text FROM daily_events WHERE event='journey_open') AS "journeyStart",
    (SELECT min(day)::text FROM daily_events WHERE event='journey_revised') AS "revisedStart",
    coalesce(sum(count) FILTER (WHERE event='journey_open'),0)::int AS "journeyOpens",
    coalesce(sum(count) FILTER (WHERE event='journey_start'),0)::int AS "journeyStarted",
    coalesce(sum(count) FILTER (WHERE event='journey_submit'),0)::int AS "journeySubmitted",
    coalesce(sum(count) FILTER (WHERE event='journey_prefilled'),0)::int AS "journeyPrefilled",
    coalesce(sum(count) FILTER (WHERE event='journey_advice'),0)::int AS "journeyAdvice",
    coalesce(sum(count) FILTER (WHERE event='journey_buy'),0)::int AS "journeyBuy",
    coalesce(sum(count) FILTER (WHERE event='journey_share'),0)::int AS "journeyShare",
    coalesce(sum(count) FILTER (WHERE event IN ('purchase','purchase_direct','purchase_partner')), 0)::int AS purchases,
    coalesce(sum(count) FILTER (WHERE event='purchase_direct'),0)::int AS direct,
    coalesce(sum(count) FILTER (WHERE event='purchase_partner'),0)::int AS partner,
    coalesce(sum(count) FILTER (WHERE event='travelpayouts_local_limit'),0)::int AS skipped,
    coalesce(sum(count) FILTER (WHERE event='travelpayouts_missing_token'),0)::int AS "missingToken",
    (SELECT min(day)::text FROM daily_events WHERE event='travelpayouts_started') AS started
    FROM daily_events WHERE day BETWEEN $1::date AND $2::date`,
    period,
  );
  const openings = await client.query<{
    source: string;
    medium?: string | null;
    sent?: number | null;
    covered?: number;
    coveredSent?: number;
    openings: number;
    lastOpening: string;
  }>(
    `${traffic}, sources AS (
      SELECT day, coalesce(source,CASE WHEN utm->>'utm_medium'='internal' THEN 'landing'
        ELSE coalesce(nullif(lower(utm->>'utm_source'),''),'tagged') END) AS source,
        lower(utm->>'utm_medium') AS medium, openings,sent,covered,covered_sent
      FROM traffic
      UNION ALL
      SELECT day,'legacy',NULL,sum(weight),0,0,0 FROM (
        SELECT day,count AS weight FROM counts WHERE event='open'
        UNION ALL SELECT day,-openings FROM traffic
      ) AS remainder GROUP BY day HAVING sum(weight)>0
    )
    SELECT source,medium,sum(openings)::int AS openings,max(day)::text AS "lastOpening",
      sum(sent)::int AS sent,sum(covered)::int AS covered,sum(covered_sent)::int AS "coveredSent"
    FROM sources GROUP BY source,medium ORDER BY openings DESC, source DESC`,
    period,
  );
  const totals = await client.query<{
    checks: number;
    cached: number;
    advice: number;
    unavailable: number;
    limited: number;
    noAdvice: number;
    cancelled: number;
    dailyTotal: number;
  }>(
    `${demand}
SELECT coalesce(sum(weight),0)::int AS checks,
 coalesce(sum(weight) FILTER (WHERE daily_only),0)::int AS "dailyTotal",
 coalesce(sum(weight) FILTER (WHERE source='cache'),0)::int AS cached,
 coalesce(sum(weight) FILTER (WHERE outcome='advice'),0)::int AS advice,
 coalesce(sum(weight) FILTER (WHERE outcome='unavailable'),0)::int AS unavailable,
 coalesce(sum(weight) FILTER (WHERE outcome='daily_limit'),0)::int AS limited,
 coalesce(sum(weight) FILTER (WHERE outcome='no_advice'),0)::int AS "noAdvice",
 coalesce(sum(weight) FILTER (WHERE outcome='cancelled'),0)::int AS cancelled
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
    cpuP95: number | null;
    ramP95: number | null;
    cpuRun: number;
    ramRun: number;
    cpuSamples: number;
    ramSamples: number;
    disk: number | null;
    requests: number;
    p95: number | null;
    errors: number;
    blocked: number;
    limited: number;
    airhintMonth: number;
  }>(
    `${bounds}, readings AS (
 SELECT minute,healthy,cpu,ram,disk FROM monitor_samples,bounds WHERE minute>=start_at AND minute<end_at
), high_load AS (
 SELECT resource, minute - row_number() OVER (PARTITION BY resource ORDER BY minute) * interval '1 minute' AS run
 FROM readings CROSS JOIN LATERAL (VALUES ('cpu', cpu > 85), ('ram', ram > 90)) AS loads(resource, high)
 WHERE high
), durations AS (
 SELECT resource, count(*)::int AS minutes FROM high_load GROUP BY resource,run
), samples AS (
 SELECT count(healthy)::int AS samples, count(*) FILTER(WHERE NOT healthy)::int AS failures,
 max(cpu) AS cpu,max(ram) AS ram,
 count(cpu)::int AS "cpuSamples",count(ram)::int AS "ramSamples",
 percentile_disc(0.95) WITHIN GROUP (ORDER BY cpu) AS "cpuP95",
 percentile_disc(0.95) WITHIN GROUP (ORDER BY ram) AS "ramP95",
 (SELECT coalesce(max(minutes),0) FROM durations WHERE resource='cpu') AS "cpuRun",
 (SELECT coalesce(max(minutes),0) FROM durations WHERE resource='ram') AS "ramRun",
 (array_agg(disk ORDER BY minute DESC) FILTER(WHERE disk IS NOT NULL))[1] AS disk
 FROM readings
), traffic AS (
 SELECT count(*)::int AS requests,percentile_disc(0.95) WITHIN GROUP (ORDER BY duration) AS p95,
 count(*) FILTER(WHERE status BETWEEN 500 AND 599)::int AS errors,
 count(*) FILTER(WHERE status=429)::int AS blocked
 FROM monitor_requests,bounds WHERE recorded_at>=start_at AND recorded_at<end_at
)
SELECT samples.*,traffic.*,
 (SELECT count(*)::int FROM api_calls WHERE provider='airhint'
  AND created_at >= (date_trunc('month',now() AT TIME ZONE 'Europe/Moscow') AT TIME ZONE 'Europe/Moscow')
  AND created_at < end_at) AS "airhintMonth",
 (SELECT count(*)::int FROM airhint_usage WHERE day BETWEEN $1::date AND $2::date AND attempts>=20) AS limited
FROM samples,traffic,bounds`,
    period,
  );
  const daily = await client.query<{
    day: string;
    opens: number | null;
    checks: number | null;
    advice: number | null;
    requests: number | null;
    errors: number | null;
    p95: number | null;
    uptime: number | null;
    cpuMean: number | null;
    ramMean: number | null;
  }>(
    `${demand}, checks AS (
    SELECT day,sum(weight)::int AS checks,coalesce(sum(weight) FILTER(WHERE outcome='advice'),0)::int AS advice
    FROM demand GROUP BY day
  ), traffic AS (
    SELECT (recorded_at AT TIME ZONE 'Europe/Moscow')::date AS day, count(*)::int AS requests,
      count(*) FILTER(WHERE status BETWEEN 500 AND 599)::int AS errors,
      percentile_disc(0.95) WITHIN GROUP (ORDER BY duration) AS p95
    FROM monitor_requests,bounds WHERE recorded_at>=start_at AND recorded_at<end_at GROUP BY day
  ), health AS (
    SELECT (minute AT TIME ZONE 'Europe/Moscow')::date AS day,
      100.0 * count(*) FILTER(WHERE healthy) / nullif(count(healthy),0) AS uptime,
      avg(cpu) AS "cpuMean",avg(ram) AS "ramMean"
    FROM monitor_samples,bounds WHERE minute>=start_at AND minute<end_at GROUP BY day
  )
  SELECT d::date::text AS day,checks,advice,requests,errors,p95,uptime::float8,opens.count AS opens,
    "cpuMean","ramMean"
  FROM generate_series($1::date::timestamp,$2::date::timestamp,interval '1 day') AS d
  LEFT JOIN checks ON checks.day=d::date LEFT JOIN traffic ON traffic.day=d::date
  LEFT JOIN health ON health.day=d::date
  LEFT JOIN daily_events opens ON opens.day=d::date AND opens.event='open' ORDER BY d`,
    period,
  );
  const forecast = await client.query<{
    buy: number;
    wait: number;
    oneWay: number;
    roundTrip: number;
    depth: string;
    checks: number;
  }>(
    `${bounds}
    SELECT count(*) FILTER(WHERE suggestion='Buy')::int AS buy,
    count(*) FILTER(WHERE suggestion='Wait')::int AS wait,
    count(*) FILTER(WHERE return_date IS NULL)::int AS "oneWay",
    count(*) FILTER(WHERE return_date IS NOT NULL)::int AS "roundTrip",
    CASE WHEN departure_date-(created_at AT TIME ZONE 'Europe/Moscow')::date<=2 THEN '0–2'
    WHEN departure_date-(created_at AT TIME ZONE 'Europe/Moscow')::date<=7 THEN '3–7'
    WHEN departure_date-(created_at AT TIME ZONE 'Europe/Moscow')::date<=30 THEN '8–30' ELSE '31+' END AS depth,
    count(*)::int AS checks
    FROM price_checks p JOIN analytics_consents c ON c.history_key=p.history_key,bounds
    WHERE created_at>=start_at AND created_at<end_at AND c.revoked_at IS NULL
    AND source IN ('check','cache') AND NOT (utm @> '{"utm_source":"qa","utm_campaign":"analytics"}')
    GROUP BY depth ORDER BY min(departure_date-(created_at AT TIME ZONE 'Europe/Moscow')::date)`,
    period,
  );
  const utm = await client.query<{
    utm: Record<string, string>;
    sent?: number | null;
    covered?: number;
    coveredSent?: number;
    openings: number;
    checks: number;
    lastOpening: string | null;
  }>(
    `${traffic}, tags AS (
    SELECT utm,openings,0 AS checks,day,sent,covered,covered_sent FROM traffic
    WHERE $3::boolean AND utm IS NOT NULL
    UNION ALL
    SELECT utm,count,0,day,0,0,0 FROM daily_utm_openings WHERE NOT $3::boolean
    UNION ALL
    SELECT utm, 0, 1, NULL::date,0,0,0 FROM price_checks, bounds
    WHERE (NOT $3::boolean OR (created_at >= start_at AND created_at < end_at))
    AND source IN ('check','cache')
    AND EXISTS (
      SELECT 1 FROM analytics_consents AS grant_record
      WHERE grant_record.history_key = price_checks.history_key AND grant_record.revoked_at IS NULL
    )
  )
  SELECT utm, sum(openings)::int AS openings, sum(checks)::int AS checks, max(day)::text AS "lastOpening",
    sum(sent)::int AS sent,sum(covered)::int AS covered,sum(covered_sent)::int AS "coveredSent"
  FROM tags
  WHERE utm <> '{}' AND NOT (utm @> '{"utm_source":"qa","utm_campaign":"analytics"}')
  AND ($4 = '' OR EXISTS (SELECT 1 FROM jsonb_each_text(utm) WHERE strpos(lower(value),lower($4)) > 0))
  GROUP BY utm ORDER BY openings DESC, checks DESC, utm`,
    [from, to, filter.selected ?? false, filter.search ?? ''],
  );
  const funnel = await client.query<{
    mode: string;
    segment: string;
    stage: string;
    count: number;
    start: string;
  }>(
    `SELECT split_part(event,':',2) AS mode, split_part(event,':',3) AS segment,
      split_part(event,':',4) AS stage, sum(count)::int AS count,
      (SELECT min(day)::text FROM daily_events WHERE starts_with(event,'funnel:')) AS start
      FROM daily_events WHERE day BETWEEN $1::date AND $2::date AND starts_with(event,'funnel:')
      GROUP BY 1,2,3 ORDER BY 1,2,3`,
    period,
  );
  return {
    funnel: funnel.rows,
    openings: openings.rows,
    daily: daily.rows,
    forecast: forecast.rows,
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
