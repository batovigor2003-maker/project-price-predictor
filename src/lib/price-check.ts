import type { AirHintForecast } from './search-contract';

import { airlines } from './airline-directory.ts';

export { airlines, type Airline } from './airline-directory.ts';

export function findAirlines(query: string) {
  const match = query.trim().toLowerCase().replace(/ё/g, 'е');
  const matching = airlines.filter(({ name, code, aliases }) => [name, code, aliases ?? ''].some(
    (label) => label.toLowerCase().replace(/ё/g, 'е').includes(match),
  ));
  const exactCode = matching.find(({ code }) => code.toLowerCase() === match);
  return (exactCode ? [exactCode, ...matching.filter(({ code }) => code !== exactCode.code)] : matching)
    .map(({ code, name }) => ({ code, label: name }));
}

export function moscowDate(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(now);
}

export type PriceCheckRequest = {
  originCode: string;
  destinationCode: string;
  airline: string;
  departureDate: string;
  returnDate: string | null;
  price: string;
};

export function aviasalesSearchUrl({ originCode, destinationCode, departureDate, returnDate }: Pick<
  PriceCheckRequest, 'originCode' | 'destinationCode' | 'departureDate' | 'returnDate'
>) {
  const dayMonth = (date: string) => date.slice(8, 10) + date.slice(5, 7);
  const search = originCode + dayMonth(departureDate) + destinationCode + (returnDate ? dayMonth(returnDate) : '') + '1';
  return 'https://www.aviasales.ru/search/' + search;
}

export type HistoricalPriceRange = { min: number; max: number };

export type PriceCheckResult = {
  forecast: AirHintForecast | null;
  historicalRange?: HistoricalPriceRange;
};

export type PriceCheckResponse = PriceCheckResult & { sharePath?: string };

export function formatPriceInput(value: string) {
  const cleaned = value.trim().replace(/₽$/, '').replace(/[ \u00a0\u202f]/g, '').replace('.', ',');
  if (cleaned === '') return '';
  if (!/^\d{1,9}(?:,\d{0,2})?$/.test(cleaned)) return null;
  const [whole, fraction] = cleaned.split(',');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return fraction === undefined ? grouped : grouped + ',' + fraction;
}

export function parseRubles(value: string) {
  const cleaned = value.trim().replace(/[ \u00a0\u202f]/g, '').replace(',', '.');
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const amount = Number(cleaned);
  return amount > 0 ? amount : null;
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
