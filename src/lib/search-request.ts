import type { TicketInput } from './demo-data';

import { flightStreamType, type FlightStreamEvent } from './search-contract';

const requestTimeoutMs = 25_000;

export type SearchFailure = 'network_error' | 'service_error' | 'invalid_search' | 'ticket_not_found';

export class SearchRequestError extends Error {
  constructor(readonly kind: SearchFailure) {
    super(kind);
  }
}

async function readFlightStream(response: Response, onEvent: (event: FlightStreamEvent) => void) {
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  if (!reader) throw new SearchRequestError('service_error');
  let remainder = '';
  let flights: FlightStreamEvent | undefined;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (remainder + value).split('\n');
      remainder = lines.pop() ?? '';
      for (const line of lines) {
        if (!line) continue;
        const event: FlightStreamEvent = JSON.parse(line);
        if (event.type === 'flights') flights = event;
        onEvent(event);
      }
    }
    if (!flights || remainder) throw new SearchRequestError('service_error');
    return flights;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function requestSearch<T>(
  path: string, input: TicketInput, signal: AbortSignal, onFlightEvent?: (event: FlightStreamEvent) => void,
): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal.aborted) cancel();
  signal.addEventListener('abort', cancel, { once: true });
  const timeout = window.setTimeout(cancel, onFlightEvent ? 45_000 : requestTimeoutMs);

  try {
    let response: Response;
    try {
      response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(onFlightEvent && { Accept: flightStreamType }) },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
    } catch (error) {
      if (signal.aborted) throw error;
      throw new SearchRequestError(controller.signal.aborted || error instanceof TypeError ? 'network_error' : 'service_error');
    }

    if (response.status >= 500) throw new SearchRequestError('service_error');

    if (response.ok && onFlightEvent && response.headers.get('content-type')?.startsWith(flightStreamType)) {
      return await readFlightStream(response, onFlightEvent) as T;
    }

    const payload = await response.json();
    if (response.ok) return payload;
    if (response.status === 400 && payload?.code === 'invalid_search') throw new SearchRequestError('invalid_search');
    if (response.status === 404 && payload?.code === 'ticket_not_found') throw new SearchRequestError('ticket_not_found');
    throw new SearchRequestError('service_error');
  } catch (error) {
    if (signal.aborted) throw error;
    if (controller.signal.aborted) throw new SearchRequestError('network_error');
    if (error instanceof SearchRequestError) throw error;
    throw new SearchRequestError('service_error');
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
}
