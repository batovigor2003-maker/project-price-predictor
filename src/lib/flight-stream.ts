import type { TicketInput } from './demo-data';
import { forecastTickets, getAirHintApiKey } from './airhint';
import { flightStreamType, type FlightResponse, type FlightStreamEvent } from './search-contract';

export function streamFlights(
  flights: FlightResponse,
  input: TicketInput,
  signal: AbortSignal,
  client: string | null,
) {
  const encoder = new TextEncoder();
  const cancellation = new AbortController();
  const deadline = AbortSignal.any([signal, cancellation.signal]);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      function send(event: FlightStreamEvent) {
        if (!deadline.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
      }

      send({ type: 'flights', ...flights });
      try {
        const key = getAirHintApiKey();
        if (key && flights.source === 'ignav') {
          await forecastTickets(flights.tickets, input, key, deadline, client, (ids, forecast) => {
            send({ type: 'forecast', ids, forecast });
          });
        }
      } finally {
        if (!cancellation.signal.aborted) controller.close();
      }
    },
    cancel() {
      cancellation.abort();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': flightStreamType,
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    },
  });
}
