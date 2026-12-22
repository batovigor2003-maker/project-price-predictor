import type { AirHintForecast } from './search-contract';

export type Airline = { code: string; name: string; aliases?: string };

export const airlines: Airline[] = [
  { code: 'SU', name: 'Аэрофлот', aliases: 'Aeroflot' },
  { code: 'DP', name: 'Победа', aliases: 'Pobeda' },
  { code: 'S7', name: 'S7 Airlines' },
  { code: 'U6', name: 'Уральские авиалинии', aliases: 'Ural Airlines' },
  { code: 'FV', name: 'Россия', aliases: 'Rossiya' },
  { code: 'UT', name: 'ЮТэйр' },
  { code: 'N4', name: 'Северный ветер' },
  { code: '5N', name: 'Smartavia' },
  { code: 'WZ', name: 'Red Wings' },
  { code: 'A4', name: 'Азимут' },
  { code: 'Y7', name: 'NordStar' },
  { code: 'I8', name: 'Ижавиа' },
  { code: 'HZ', name: 'Аврора' },
  { code: 'R3', name: 'Якутия' },
  { code: 'EO', name: 'Икар' },
  { code: 'D2', name: 'Северсталь' },
  { code: 'TK', name: 'Turkish Airlines', aliases: 'Турецкие авиалинии' },
  { code: 'EK', name: 'Emirates', aliases: 'Эмирейтс' },
  { code: 'FZ', name: 'flydubai', aliases: 'Флайдубай' },
  { code: 'PC', name: 'Pegasus Airlines', aliases: 'Пегасус' },
  { code: 'QR', name: 'Qatar Airways', aliases: 'Катарские авиалинии' },
  { code: 'HY', name: 'Uzbekistan Airways', aliases: 'Узбекистан Эйрвейз' },
  { code: 'KC', name: 'Air Astana', aliases: 'Эйр Астана' },
  { code: 'B2', name: 'Белавиа', aliases: 'Belavia' },
  { code: 'J2', name: 'Azerbaijan Airlines', aliases: 'Азербайджанские авиалинии AZAL' },
  { code: 'FR', name: 'Ryanair', aliases: 'Райанэйр' },
  { code: 'W6', name: 'Wizz Air', aliases: 'Визз Эйр' },
  { code: 'U2', name: 'easyJet', aliases: 'ИзиДжет' },
  { code: 'LH', name: 'Lufthansa', aliases: 'Люфтганза' },
  { code: 'BA', name: 'British Airways', aliases: 'Британские авиалинии' },
];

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
