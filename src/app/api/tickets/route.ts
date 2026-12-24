import { reportEvent } from '@/lib/report-event';
import { isFlightSearchEnabled } from '@/lib/flight-search-mode';
import { NextResponse } from 'next/server';
import { readSearchInput } from '@/lib/search-input';
import { flightStreamType, type FlightResponse } from '@/lib/search-contract';
import { getIgnavApiKey, IgnavError, searchIgnav } from '@/lib/ignav';
import { findDemoResults, listTickets } from '@/lib/ticket-service';

import { getForecastClient } from '@/lib/forecast-captcha-server';
import { streamFlights } from '@/lib/flight-stream';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isFlightSearchEnabled()) return new Response(null, { status: 404 });
  return NextResponse.json(await listTickets());
}

export async function POST(request: Request) {
  if (!isFlightSearchEnabled()) return new Response(null, { status: 404 });
  const apiKey = getIgnavApiKey();
  const input = await readSearchInput(request, Boolean(apiKey));
  if (!input) return NextResponse.json({ code: 'invalid_search' }, { status: 400 });

  if (apiKey) {
    if (input.adults + input.children + input.infants > 9) {
      return NextResponse.json({ code: 'invalid_search' }, { status: 400 });
    }

    try {
      const tickets = await searchIgnav(input, apiKey, request.signal);
      const result = { source: 'ignav', tickets } satisfies FlightResponse;
      if (request.headers.get('accept') === flightStreamType) {
        return streamFlights(result, input, request.signal, getForecastClient(request.headers));
      }
      return NextResponse.json(result);
    } catch (error) {
      if (error instanceof IgnavError && error.code === 'departure_date_in_past') {
        return NextResponse.json({ code: 'invalid_search' }, { status: 400 });
      }
      reportEvent({ type: 'error', status: 502 });
      return NextResponse.json({ code: 'service_error' }, { status: 502 });
    }
  }

  const results = await findDemoResults(input);
  return NextResponse.json({
    source: 'demo',
    tickets: results.map(({ ticket }) => ticket),
  } satisfies FlightResponse);
}
