import { NextResponse } from 'next/server';
import { saveSharedForecast } from '@/lib/shared-forecasts';
import { checkFareWithCache, parseCheckedFare } from '@/lib/price-check-service';

export async function POST(request: Request) {
  const fare = parseCheckedFare(await request.json().catch(() => null));
  if (!fare) return NextResponse.json({ code: 'invalid_price_check' }, { status: 400 });

  const result = await checkFareWithCache(fare, request.signal);
  if (!result) return NextResponse.json({ code: 'unavailable' }, { status: 503 });

  const id = result.forecast ? await saveSharedForecast(fare, result).catch(() => null) : null;
  return NextResponse.json({ ...result, ...(id ? { sharePath: `/forecast/${id}` } : {}) });
}
