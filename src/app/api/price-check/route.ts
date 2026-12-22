import { NextResponse } from 'next/server';
import { getAirHintApiKey, predictPrice } from '@/lib/airhint';
import { isKnownAirport } from '@/lib/airport-directory';
import { airlines, isCalendarDate, moscowDate, parseRubles, type PriceCheckResult } from '@/lib/price-check';

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ code: 'invalid_price_check' }, { status: 400 });
  }

  const { originCode, destinationCode, airline, departureDate, returnDate, price } = body as Record<string, unknown>;
  const amount = typeof price === 'string' ? parseRubles(price) : null;
  if (!isKnownAirport(originCode) || !isKnownAirport(destinationCode) || originCode === destinationCode ||
    typeof airline !== 'string' || !airlines.some(({ code }) => code === airline) || amount === null ||
    !isCalendarDate(departureDate) || departureDate < moscowDate() ||
    (returnDate !== null && (!isCalendarDate(returnDate) || returnDate < departureDate))) {
    return NextResponse.json({ code: 'invalid_price_check' }, { status: 400 });
  }

  const key = getAirHintApiKey();
  if (!key) return NextResponse.json({ code: 'unavailable' }, { status: 503 });

  const result = await predictPrice({
    originCode, destinationCode, airline, departureDate, returnDate, amount, currency: 'RUB',
  }, key, request.signal);

  if (result.status === 'advice' || result.status === 'no_advice') {
    return NextResponse.json({
      forecast: result.status === 'advice' ? result.forecast : null,
      historicalRange: result.historicalRange,
    } satisfies PriceCheckResult);
  }
  return NextResponse.json({ code: 'unavailable' }, { status: 503 });
}
