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
): Promise<PriceCheckResult | null> {
  const key = getAirHintApiKey();
  return key ? requestForecast(fare, key, signal) : null;
}

export async function checkFareWithCache(
  fare: CheckedFare,
  signal: AbortSignal,
): Promise<PriceCheckResult | null> {
  const key = getAirHintApiKey();
  if (!key || signal.aborted) return null;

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
  if (cached && Date.now() < cached.expiresAt) return cached.result;
  forecastCache.delete(cacheKey);

  const result = await requestForecast(fare, key, signal);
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
): Promise<PriceCheckResult | null> {
  const result = await predictPrice({ ...fare, currency: fareCurrency }, key, signal);
  if (result.status !== 'advice' && result.status !== 'no_advice') return null;
  return {
    forecast: result.status === 'advice' ? result.forecast : null,
    historicalRange: result.historicalRange,
  };
}
