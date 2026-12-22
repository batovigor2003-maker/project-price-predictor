import directory from '@/data/airport-directory.json';
import { localAirportOptions, type AirportOption } from './airport-options';

const curated = new Map(localAirportOptions('', true).map((airport) => [airport.code, airport]));
const directoryByCode = new Map(directory.map((entry) => [entry[0], entry]));

export function isKnownAirport(code: unknown): code is string {
  return typeof code === 'string' && (curated.has(code) || directoryByCode.has(code));
}

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/ё/g, 'е');
}

function directoryOption([code, city, name]: typeof directory[number]): AirportOption {
  const label = city && !normalize(name).startsWith(normalize(city)) ? `${city} — ${name}` : name || city;
  return { code, label, detail: city, city: city || undefined };
}

export function searchAirportDirectory(query: string): AirportOption[] {
  const match = normalize(query);
  if (!match) return [];

  const airportCode = match.toUpperCase();
  const exactCurated = curated.get(airportCode);
  if (exactCurated) return [exactCurated];
  const exact = directoryByCode.get(airportCode);
  if (exact) return [directoryOption(exact)];

  const matches = new Map<string, AirportOption>(localAirportOptions(query, true).map((airport) => [airport.code, airport]));
  for (const entry of directory) {
    const [code] = entry;
    if (matches.has(code) || !entry.some((value) => normalize(value).includes(match))) continue;
    matches.set(code, curated.get(code) ?? directoryOption(entry));
  }

  return [...matches.values()].slice(0, 14);
}
