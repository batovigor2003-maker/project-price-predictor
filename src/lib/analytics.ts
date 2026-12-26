import { getUsageDb } from '@/db/client';
import { sql } from 'drizzle-orm';
import { activeConsent } from './consent-store';
import { apiCalls, dailyChecks, dailyEvents, priceChecks } from '@/db/schema';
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
    if (consent && (await activeConsent(consent))?.analyticsUntil)
      return recordCheck(fare, result, source, utm);
    if (source === 'refresh') return;
    await getUsageDb()
      ?.insert(dailyChecks)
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

export async function recordCheck(
  fare: CheckedFare,
  result: PriceCheckResult | null | 'daily_limit',
  source: 'cache' | 'check' | 'refresh',
  utm?: unknown,
) {
  const data = typeof result === 'object' ? result : null;
  try {
    await getUsageDb()
      ?.insert(priceChecks)
      .values({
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
      });
  } catch {
    console.warn('Price analytics unavailable');
  }
}

export async function recordDailyEvent(event: string) {
  const db = getUsageDb();
  if (!db) return false;
  await db
    .insert(dailyEvents)
    .values({
      day: sql`(now() AT TIME ZONE 'Europe/Moscow')::date`,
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
