import { isFlightSearchEnabled } from '@/lib/flight-search-mode';
import { NextResponse } from 'next/server';
import { airportLookupQuery, localAirportOptions, type AirportOption } from '@/lib/airport-options';
import { getIgnavApiKey, searchIgnavAirports } from '@/lib/ignav';

export async function GET(request: Request) {
  if (!isFlightSearchEnabled()) return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (query.length < 2 || query.length > 80) return NextResponse.json({ options: [] });

  const local = localAirportOptions(query);
  const key = getIgnavApiKey();
  if (!key) return NextResponse.json({ options: local });

  try {
    const remote = await searchIgnavAirports(airportLookupQuery(query), key, request.signal);
    const options = new Map<string, AirportOption>(local.map((option) => [option.code, option]));
    for (const airport of remote) {
      if (!options.has(airport.code)) {
        options.set(airport.code, { code: airport.code, label: airport.name, detail: `${airport.city} · ${airport.code}` });
      }
    }
    return NextResponse.json({ options: [...options.values()] });
  } catch {
    return NextResponse.json({ options: local, incomplete: true });
  }
}
