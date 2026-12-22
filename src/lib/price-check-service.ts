import { getAirHintApiKey, predictPrice } from './airhint';
import { isKnownAirport } from './airport-directory';
import { airlines, isCalendarDate, moscowDate, parseRubles, type PriceCheckRequest, type PriceCheckResult } from './price-check';

export type CheckedFare = Omit<PriceCheckRequest, 'price'> & { amount: number };

export function parseCheckedFare(body: unknown): CheckedFare | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;

  const { originCode, destinationCode, airline, departureDate, returnDate, price } = body as Record<string, unknown>;
  const amount = typeof price === 'string' ? parseRubles(price) : null;
  if (!isKnownAirport(originCode) || !isKnownAirport(destinationCode) || originCode === destinationCode ||
    typeof airline !== 'string' || !airlines.some(({ code }) => code === airline) || amount === null ||
    !isCalendarDate(departureDate) || departureDate < moscowDate() ||
    (returnDate !== null && (!isCalendarDate(returnDate) || returnDate < departureDate))) return null;

  return { originCode, destinationCode, airline, departureDate, returnDate, amount };
}

export async function checkFare(fare: CheckedFare, signal: AbortSignal): Promise<PriceCheckResult | null> {
  const key = getAirHintApiKey();
  if (!key) return null;
  const result = await predictPrice({ ...fare, currency: 'RUB' }, key, signal);
  if (result.status !== 'advice' && result.status !== 'no_advice') return null;
  return {
    forecast: result.status === 'advice' ? result.forecast : null,
    historicalRange: result.historicalRange,
  };
}
