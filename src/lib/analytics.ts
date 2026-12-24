import { getUsageDb } from '@/db/client';
import { apiCalls, priceChecks } from '@/db/schema';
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
        outcome:
          result === 'daily_limit'
            ? result
            : !data
              ? 'unavailable'
              : data.forecast
                ? 'advice'
                : 'no_advice',
        suggestion: data?.forecast?.suggestion,
        probability: data?.forecast?.dropProbability,
        minPrice: data?.historicalRange?.min,
        maxPrice: data?.historicalRange?.max,
      });
  } catch {
    console.warn('Price analytics unavailable');
  }
}
