import { notFound } from 'next/navigation';
import { isFlightSearchEnabled } from '@/lib/flight-search-mode';
import { listTickets } from '@/lib/ticket-service';
import { getIgnavApiKey } from '@/lib/ignav';
import { dateAfter } from '@/lib/demo-data';
import { toFlight } from '@/lib/search-contract';
import { RefreshReady } from '@/components/pull-to-refresh';
import { FlightApp } from '@/components/flight-app';

export const dynamic = 'force-dynamic';

export default async function Flights() {
  if (!isFlightSearchEnabled()) notFound();
  const { tickets } = await listTickets();
  const liveDepartureDate = getIgnavApiKey() ? dateAfter(14) : null;
  return (
    <>
      <FlightApp tickets={tickets.map(toFlight)} liveDepartureDate={liveDepartureDate} />
      <RefreshReady />
    </>
  );
}
