import { recordDemand } from './analytics';
import { getAirHintApiKey, predictPrice } from './airhint';
import { isKnownAirport } from './airport-directory';
import {
  airlines,
  isCalendarDate,
  moscowDate,
  parseRubles,
  type PriceCheckRequest,
  type PriceCheckResult,
} from './price-check';

export type CheckedFare = Omit<PriceCheckRequest, 'price'> & { amount: number };

const fareCurrency = 'RUB';
const forecastCacheLifetimeMs = 3 * 60 * 60 * 1000;
const forecastCacheCapacity = 1000;
const forecastCache = new Map<string, { result: PriceCheckResult; expiresAt: number }>();

export function parseCheckedFare(body: unknown): CheckedFare | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;

  const { originCode, destinationCode, airline, departureDate, returnDate, price } = body as Record<
    string,
    unknown
  >;
  const amount = typeof price === 'string' ? parseRubles(price) : null;
  if (
    !isKnownAirport(originCode) ||
    !isKnownAirport(destinationCode) ||
    originCode === destinationCode ||
    typeof airline !== 'string' ||
    !airlines.some(({ code }) => code === airline) ||
    amount === null ||
    !isCalendarDate(departureDate) ||
    departureDate < moscowDate() ||
    (returnDate !== null && (!isCalendarDate(returnDate) || returnDate < departureDate))
  )
    return null;

  return { originCode, destinationCode, airline, departureDate, returnDate, amount };
}

export async function checkFare(
  fare: CheckedFare,
  signal: AbortSignal,
  client: string | null,
): Promise<PriceCheckResult | null | 'daily_limit'> {
  const key = getAirHintApiKey();
  return key ? requestForecast(fare, key, signal, client) : null;
}

export async function checkFareWithCache(
  fare: CheckedFare,
  signal: AbortSignal,
  client: string | null,
  utm?: unknown,
  consent: string | null = null,
): Promise<PriceCheckResult | null | 'daily_limit'> {
  const key = getAirHintApiKey();
  if (!key || signal.aborted) {
    await recordDemand(fare, signal.aborted ? 'cancelled' : null, 'check', utm, consent);
    return null;
  }

  const cacheKey = JSON.stringify([
    fare.originCode,
    fare.destinationCode,
    fare.airline,
    fare.departureDate,
    fare.returnDate,
    fare.amount,
    fareCurrency,
  ]);
  const cached = forecastCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    await recordDemand(fare, cached.result, 'cache', utm, consent);
    return cached.result;
  }
  forecastCache.delete(cacheKey);

  const result = await requestForecast(fare, key, signal, client);
  await recordDemand(
    fare,
    signal.aborted && result === null ? 'cancelled' : result,
    'check',
    utm,
    consent,
  );
  if (result === 'daily_limit') return result;
  if (result?.forecast && !signal.aborted) {
    forecastCache.delete(cacheKey);
    if (forecastCache.size >= forecastCacheCapacity) {
      const oldest = forecastCache.keys().next();
      if (!oldest.done) forecastCache.delete(oldest.value);
    }
    forecastCache.set(cacheKey, { result, expiresAt: Date.now() + forecastCacheLifetimeMs });
  }
  return result;
}

async function requestForecast(
  fare: CheckedFare,
  key: string,
  signal: AbortSignal,
  client: string | null,
): Promise<PriceCheckResult | null | 'daily_limit'> {
  const result = await predictPrice({ ...fare, currency: fareCurrency }, key, signal, client);
  if (result.status === 'daily_limit') return 'daily_limit';
  if (result.status !== 'advice' && result.status !== 'no_advice') return null;
  return {
    forecast: result.status === 'advice' ? result.forecast : null,
    historicalRange: result.historicalRange,
  };
}
