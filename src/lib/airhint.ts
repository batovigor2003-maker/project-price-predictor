import type { TicketInput } from './demo-data';
import type { AirHintForecast, ResultTicket } from './search-contract';

const currencies = new Set(['EUR', 'GBP', 'USD', 'RUB', 'PLN', 'HUF', 'DKK', 'SEK']);
const airportCode = /^[A-Z]{3}$/;
const carrierCode = /^[A-Z0-9]{2}$/;
const concurrency = 6;
const timeoutMs = 20_000;

export function getAirHintApiKey() {
  return process.env.AIRHINT_API_KEY?.trim();
}

function predictionUrl(ticket: ResultTicket, input: TicketInput) {
  const { outbound, inbound, price } = ticket;
  const { departureAirport, arrivalAirport } = outbound;
  const airline = outbound.airline.code;
  if (!airline || !carrierCode.test(airline) || outbound.stops !== 0 ||
    !airportCode.test(departureAirport) || !airportCode.test(arrivalAirport) ||
    !currencies.has(price.currency) || !Number.isFinite(price.amount) || price.amount <= 0 ||
    Boolean(inbound) !== Boolean(input.returnDate)) return null;

  if (inbound && (inbound.stops !== 0 || inbound.airline.code !== airline ||
    inbound.departureAirport !== arrivalAirport || inbound.arrivalAirport !== departureAirport)) return null;

  const path = [airline, departureAirport, arrivalAirport, input.departureDate];
  if (input.returnDate) path.push(input.returnDate);
  const url = new URL(path.map(encodeURIComponent).join('/'), 'https://api.airhint.com/api/predict/');
  url.search = new URLSearchParams({ price: String(price.amount), currency: price.currency }).toString();
  return url.href;
}

async function getPrediction(url: string, key: string, signal: AbortSignal): Promise<AirHintForecast | 'stop' | null> {
  const endpoint = new URL(url);
  endpoint.searchParams.set('key', key);
  try {
    const response = await fetch(endpoint, { signal, cache: 'no-store', redirect: 'manual' });
    if ([401, 403, 429].includes(response.status)) return 'stop';
    if (!response.ok) return null;
    const { suggestion, confidence } = await response.json() ?? {};
    if (suggestion !== 'Buy' && suggestion !== 'Wait') return null;
    if (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 100) return null;
    return { suggestion, dropProbability: confidence };
  } catch {
    return null;
  }
}

export async function forecastTickets(
  tickets: ResultTicket[],
  input: TicketInput,
  key: string,
  signal: AbortSignal,
  onForecast: (ids: string[], forecast: AirHintForecast) => void,
) {
  if (input.adults !== 1 || input.children !== 0 || input.infants !== 0 || input.cabinClass !== 'economy') return;

  const groups = new Map<string, string[]>();
  for (const ticket of tickets) {
    const url = predictionUrl(ticket, input);
    if (!url) continue;
    const ids = groups.get(url) ?? [];
    ids.push(ticket.id);
    groups.set(url, ids);
  }

  const queue = groups.entries();
  const controller = new AbortController();
  const deadline = AbortSignal.any([signal, controller.signal, AbortSignal.timeout(timeoutMs)]);
  async function processQueue() {
    for (const [url, ids] of queue) {
      if (deadline.aborted) return;
      const forecast = await getPrediction(url, key, deadline);
      if (forecast === 'stop') controller.abort();
      else if (forecast && !deadline.aborted) onForecast(ids, forecast);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, groups.size) }, processQueue));
}
