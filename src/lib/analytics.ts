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
import { campaign } from './attribution';
import type { CheckedFare } from './price-check-service';
import type { PriceCheckResult } from './price-check';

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

function outcome(result: PriceCheckResult | null | 'daily_limit') {
  if (result === 'daily_limit') return result;
  if (!result) return 'unavailable';
  return result.forecast ? 'advice' : 'no_advice';
}

export async function recordDemand(
  fare: CheckedFare,
  result: PriceCheckResult | null | 'daily_limit',
  source: 'cache' | 'check' | 'refresh',
  utm: unknown,
  consent: string | null,
) {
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
  result: PriceCheckResult | null | 'daily_limit',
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
  const day = sql`(now() AT TIME ZONE 'Europe/Moscow')::date`;
  if (event === 'open' && Object.keys(utm).length) {
    await db.execute(sql`
      WITH opening AS (
        INSERT INTO ${dailyEvents} (day,event,count) VALUES (${day},'open',1)
        ON CONFLICT (day,event) DO UPDATE SET count = ${dailyEvents.count} + 1
        RETURNING day
      )
      INSERT INTO ${dailyUtmOpenings} (day,utm,count) SELECT day,${JSON.stringify(utm)}::jsonb,1 FROM opening
      ON CONFLICT (day,utm) DO UPDATE SET count = ${dailyUtmOpenings.count} + 1
    `);
    return true;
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
