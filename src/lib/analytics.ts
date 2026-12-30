import { getUsageDb } from '@/db/client';
import { eq, sql } from 'drizzle-orm';
import { permissions } from './consent';
import {
  analyticsConsents,
  apiCalls,
  dailyChecks,
  dailyEvents,
  dailyUtmOpenings,
  priceChecks,
} from '@/db/schema';
import { campaign, openingCategory, isTestCampaign } from './attribution';
import type { CheckedFare } from './price-check-service';
import { isCalendarDate, type PriceCheckResult } from './price-check';

export async function trackedFetch(
  provider: 'airhint' | 'smartcaptcha' | 'ignav',
  url: string | URL,
  options: RequestInit,
) {
  let status: number | null = null;
  try {
    const response = await fetch(url, options);
    status = response.status;
    return response;
  } finally {
    try {
      await getUsageDb()?.insert(apiCalls).values({ provider, status });
    } catch {
      console.warn('API analytics unavailable');
    }
  }
}

type CheckOutcome = PriceCheckResult | null | 'daily_limit' | 'cancelled';

function outcome(result: CheckOutcome) {
  if (typeof result === 'string') return result;
  if (!result) return 'unavailable';
  return result.forecast ? 'advice' : 'no_advice';
}

export async function recordDemand(
  fare: CheckedFare,
  result: CheckOutcome,
  source: 'cache' | 'check' | 'refresh',
  utm: unknown,
  consent: string | null,
) {
  if (isTestCampaign(campaign(utm))) return;
  try {
    const db = getUsageDb();
    if (!db) return;
    if (consent) {
      const recorded = await db.transaction(async (tx) => {
        const [grant] = await tx
          .select()
          .from(analyticsConsents)
          .where(eq(analyticsConsents.id, consent))
          .for('update');
        if (!grant || !permissions(grant)?.analyticsUntil) return false;
        await tx
          .insert(priceChecks)
          .values(checkValues(fare, result, source, utm, grant.historyKey));
        return true;
      });
      if (recorded) return;
    }
    if (source === 'refresh') return;
    await db
      .insert(dailyChecks)
      .values({
        day: sql`(now() AT TIME ZONE 'Europe/Moscow')::date`,
        originCode: fare.originCode,
        destinationCode: fare.destinationCode,
        source,
        outcome: outcome(result),
        count: 1,
      })
      .onConflictDoUpdate({
        target: [
          dailyChecks.day,
          dailyChecks.originCode,
          dailyChecks.destinationCode,
          dailyChecks.source,
          dailyChecks.outcome,
        ],
        set: { count: sql`${dailyChecks.count} + 1` },
      });
  } catch {
    console.warn('Demand analytics unavailable');
  }
}

export function checkValues(
  fare: CheckedFare,
  result: CheckOutcome,
  source: 'cache' | 'check' | 'refresh',
  utm: unknown,
  historyKey: string,
) {
  const data = typeof result === 'object' ? result : null;
  return {
    historyKey,
    originCode: fare.originCode,
    destinationCode: fare.destinationCode,
    airline: fare.airline,
    departureDate: fare.departureDate,
    returnDate: fare.returnDate,
    amount: fare.amount,
    source,
    utm: campaign(utm),
    outcome: outcome(result),
    suggestion: data?.forecast?.suggestion,
    probability: data?.forecast?.dropProbability,
    minPrice: data?.historicalRange?.min,
    maxPrice: data?.historicalRange?.max,
  };
}

export async function recordDailyEvent(event: string, tags?: unknown) {
  const db = getUsageDb();
  if (!db) return false;
  const utm = campaign(tags);
  if (isTestCampaign(utm)) return true;
  const data = tags as {
    source?: unknown;
    day?: unknown;
    funnel?: boolean;
    sourceCoverage?: boolean;
    journey?: boolean;
    prefilled?: boolean;
    revised?: boolean;
  } | null;
  const day = sql`(now() AT TIME ZONE 'Europe/Moscow')::date`;
  if (['start', 'advice', 'buy', 'share'].includes(event)) {
    const date = data?.day;
    if (!isCalendarDate(date)) return false;
    await db.execute(sql`
      INSERT INTO daily_events(day,event,count)
      SELECT day,${'journey_' + event},1 FROM daily_events
      WHERE day=${date}::date AND event='journey_open' AND day<=${day}
      ON CONFLICT(day,event) DO UPDATE SET count=daily_events.count+1
    `);
    return true;
  }
  const sourceKey = Object.keys(utm).length
    ? 'utm:' + JSON.stringify(utm)
    : 'source:' + openingCategory(data?.source);
  if (event === 'submit') {
    const date = data?.day;
    if (!isCalendarDate(date)) return false;
    const tagged = Object.keys(utm).length > 0;
    const key = 'submit_' + sourceKey;
    const count = tagged
      ? sql`SELECT count FROM daily_utm_openings WHERE day=${date}::date AND utm=${JSON.stringify(utm)}::jsonb`
      : sql`SELECT count FROM daily_events WHERE day=${date}::date AND event=${'open_source:' + openingCategory(data?.source)}`;
    await db.execute(sql`
      WITH limit_for_source AS (${count})
      ,submitted AS (
      INSERT INTO daily_events(day,event,count)
      SELECT ${date}::date,${key},1 FROM limit_for_source WHERE count>0 AND ${date}::date<=${day}
      ON CONFLICT(day,event) DO UPDATE SET count=daily_events.count+1
      WHERE daily_events.count < (SELECT count FROM limit_for_source)
      RETURNING day
      )
      INSERT INTO daily_events(day,event,count)
      SELECT day,stage,1 FROM submitted
      CROSS JOIN (VALUES ('journey_submit',true),('journey_prefilled',${data?.prefilled === true}),
        (${'covered_' + key},${data?.sourceCoverage === true})) AS stages(stage,enabled)
      WHERE ${data?.journey === true} AND enabled
      ON CONFLICT(day,event) DO UPDATE SET count=daily_events.count+1
    `);
    return true;
  }
  if (event === 'open') {
    const source = Object.keys(utm).length ? 'tagged' : openingCategory(data?.source);
    const tagged = Object.keys(utm).length
      ? sql`
      INSERT INTO ${dailyUtmOpenings} (day,utm,count) SELECT day,${JSON.stringify(utm)}::jsonb,1 FROM opening WHERE event='open'
      ON CONFLICT (day,utm) DO UPDATE SET count = ${dailyUtmOpenings.count} + 1 RETURNING day::text
    `
      : sql`SELECT day::text FROM opening WHERE event='open'`;
    const result = await db.execute<{ day: string }>(sql`
      WITH opening AS (
        INSERT INTO ${dailyEvents} (day,event,count) VALUES
          (${day},'open',1),(${day},${'open_source:' + source},1)
          ${data?.funnel === true ? sql`,(${day},'funnel_open',1)` : sql``}
          ${data?.funnel === true && data.sourceCoverage === true ? sql`,(${day},${'covered_open_' + sourceKey},1)` : sql``}
          ${data?.journey === true ? sql`,(${day},'journey_open',1)` : sql``}
          ${data?.journey === true && data.revised === true ? sql`,(${day},'journey_revised',1)` : sql``}
        ON CONFLICT (day,event) DO UPDATE SET count = ${dailyEvents.count} + 1
        RETURNING day,event
      )
      ${tagged}
    `);
    return result?.rows[0]?.day ?? true;
  }
  await db
    .insert(dailyEvents)
    .values({
      day,
      event,
      count: 1,
    })
    .onConflictDoUpdate({
      target: [dailyEvents.day, dailyEvents.event],
      set: { count: sql`${dailyEvents.count} + 1` },
    });
  return true;
}

export async function recordLinkRequest(
  status: number | null,
  outcome: string,
  durationMs: number,
) {
  try {
    await getUsageDb()
      ?.insert(apiCalls)
      .values({ provider: 'travelpayouts', status, outcome, durationMs });
  } catch {
    console.warn('Travelpayouts analytics unavailable');
  }
}
