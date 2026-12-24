import { trackedFetch } from './analytics';
import { reserveAirHint, recordApiUsage } from './api-usage';
import type { TicketInput } from './demo-data';
import type { HistoricalPriceRange } from './price-check';
import type { AirHintForecast, ResultTicket } from './search-contract';

const currencies = new Set(['EUR', 'GBP', 'USD', 'RUB', 'PLN', 'HUF', 'DKK', 'SEK']);
const airportCode = /^[A-Z]{3}$/;
const carrierCode = /^[A-Z0-9]{2}$/;
const concurrency = 6;
const timeoutMs = 20_000;

export function getAirHintApiKey() {
  return process.env.AIRHINT_API_KEY?.trim();
}

type PredictionInput = {
  airline: string;
  originCode: string;
  destinationCode: string;
  departureDate: string;
  returnDate: string | null;
  amount: number;
  currency: string;
};

function predictionUrl(input: PredictionInput) {
  const path = [input.airline, input.originCode, input.destinationCode, input.departureDate];
  if (input.returnDate) path.push(input.returnDate);
  const url = new URL(
    path.map(encodeURIComponent).join('/'),
    'https://api.airhint.com/api/predict/',
  );
  url.search = new URLSearchParams({
    price: String(input.amount),
    currency: input.currency,
  }).toString();
  return url.href;
}

function ticketPredictionUrl(ticket: ResultTicket, input: TicketInput) {
  const { outbound, inbound, price } = ticket;
  const { departureAirport, arrivalAirport } = outbound;
  const airline = outbound.airline.code;
  if (
    !airline ||
    !carrierCode.test(airline) ||
    outbound.stops !== 0 ||
    !airportCode.test(departureAirport) ||
    !airportCode.test(arrivalAirport) ||
    !currencies.has(price.currency) ||
    !Number.isFinite(price.amount) ||
    price.amount <= 0 ||
    Boolean(inbound) !== Boolean(input.returnDate)
  )
    return null;

  if (
    inbound &&
    (inbound.stops !== 0 ||
      inbound.airline.code !== airline ||
      inbound.departureAirport !== arrivalAirport ||
      inbound.arrivalAirport !== departureAirport)
  )
    return null;

  return predictionUrl({
    ...input,
    airline,
    originCode: departureAirport,
    destinationCode: arrivalAirport,
    amount: price.amount,
    currency: price.currency,
  });
}

type Prediction =
  | { status: 'advice'; forecast: AirHintForecast; historicalRange?: HistoricalPriceRange }
  | { status: 'no_advice'; historicalRange?: HistoricalPriceRange }
  | { status: 'unavailable' | 'stop' | 'daily_limit' };

function parseHistoricalRange(value: unknown): HistoricalPriceRange | undefined {
  if (!Array.isArray(value)) return;
  const [min, max] = value;
  if (
    typeof min !== 'number' ||
    typeof max !== 'number' ||
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min <= 0 ||
    max < min
  )
    return;
  return { min, max };
}

async function getPrediction(
  url: string,
  key: string,
  signal: AbortSignal,
  client: string | null,
): Promise<Prediction> {
  const endpoint = new URL(url);
  endpoint.searchParams.set('key', key);
  try {
    if (signal.aborted || !client) return { status: 'unavailable' };
    if (!(await reserveAirHint(client))) return { status: 'daily_limit' };
    if (signal.aborted) return { status: 'unavailable' };
    const response = await trackedFetch('airhint', endpoint, {
      signal,
      cache: 'no-store',
      redirect: 'manual',
    });
    if (response.status === 429) await recordApiUsage('airhint', '429');
    if ([401, 403, 429].includes(response.status)) return { status: 'stop' };
    if (response.status === 400 || response.status === 404) return { status: 'no_advice' };
    if (!response.ok) return { status: 'unavailable' };
    const { suggestion, confidence, price_range } = (await response.json()) ?? {};
    const historicalRange = parseHistoricalRange(price_range);
    const history = historicalRange ? { historicalRange } : {};
    if (suggestion === 'None') return { status: 'no_advice', ...history };
    if (suggestion !== 'Buy' && suggestion !== 'Wait') return { status: 'unavailable' };
    if (
      typeof confidence !== 'number' ||
      !Number.isFinite(confidence) ||
      confidence < 0 ||
      confidence > 100
    )
      return { status: 'unavailable' };
    return { status: 'advice', forecast: { suggestion, dropProbability: confidence }, ...history };
  } catch {
    return { status: 'unavailable' };
  }
}

export function predictPrice(
  input: PredictionInput,
  key: string,
  signal: AbortSignal,
  client: string | null,
) {
  return getPrediction(
    predictionUrl(input),
    key,
    AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    client,
  );
}

export async function forecastTickets(
  tickets: ResultTicket[],
  input: TicketInput,
  key: string,
  signal: AbortSignal,
  client: string | null,
  onForecast: (ids: string[], forecast: AirHintForecast) => void,
) {
  if (
    input.adults !== 1 ||
    input.children !== 0 ||
    input.infants !== 0 ||
    input.cabinClass !== 'economy'
  )
    return;

  const groups = new Map<string, string[]>();
  for (const ticket of tickets) {
    const url = ticketPredictionUrl(ticket, input);
    if (!url) continue;
    const ids = groups.get(url) ?? [];
    ids.push(ticket.id);
    groups.set(url, ids);
  }

  const queue = groups.entries();
  const controller = new AbortController();
  const deadline = AbortSignal.any([signal, controller.signal, AbortSignal.timeout(timeoutMs)]);
  let exhausted = false;
  async function processQueue() {
    for (const [url, ids] of queue) {
      if (deadline.aborted || exhausted || !client) return;
      const forecast = await getPrediction(url, key, deadline, client);
      if (forecast.status === 'daily_limit') exhausted = true;
      if (forecast.status === 'stop') controller.abort();
      else if (forecast.status === 'advice' && !deadline.aborted)
        onForecast(ids, forecast.forecast);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, groups.size) }, processQueue));
}
