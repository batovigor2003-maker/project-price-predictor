import directory from '@/data/airport-directory.json';
import { localAirportOptions, type AirportOption } from './airport-options';

const curated = new Map(localAirportOptions('', true).map((airport) => [airport.code, airport]));
const directoryCodes = new Set(directory.map(([code]) => code));

export function isKnownAirport(code: unknown): code is string {
  return typeof code === 'string' && (curated.has(code) || directoryCodes.has(code));
}

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/ё/g, 'е');
}

export function searchAirportDirectory(query: string): AirportOption[] {
  const match = normalize(query);
  if (!match) return [];
  const matches = new Map<string, AirportOption>(localAirportOptions(query, true).map((airport) => [airport.code, airport]));
  for (const [code, city, name] of directory) {
    if (matches.has(code) || ![code, city, name].some((value) => normalize(value).includes(match))) continue;
    const label = city && !normalize(name).startsWith(normalize(city)) ? `${city} — ${name}` : name || city;
    matches.set(code, curated.get(code) ?? { code, label, detail: city, city: city || undefined });
  }

  return [...matches.values()]
    .sort((a, b) => Number(normalize(b.code) === match) - Number(normalize(a.code) === match))
    .slice(0, 14);
}
