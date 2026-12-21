import { cities } from './demo-data';

export type AirportOption = { code: string; label: string; detail: string };
type Airport = AirportOption & { aliases: string };

const cityNames: Record<string, string> = {
  MOW: 'Moscow', LED: 'Saint Petersburg', AER: 'Sochi', KZN: 'Kazan',
  SVX: 'Yekaterinburg', OVB: 'Novosibirsk', KGD: 'Kaliningrad',
  VVO: 'Vladivostok', MRV: 'Mineralnye Vody', UFA: 'Ufa',
};

const airports: Airport[] = [
  ...cities.map(({ code, name }) => ({
    code,
    label: code === 'MOW' ? `${name}, все аэропорты` : name,
    detail: code,
    aliases: cityNames[code] ?? '',
  })),
  { code: 'SVO', label: 'Шереметьево', detail: 'Москва · SVO', aliases: 'Москва Moscow Sheremetyevo' },
  { code: 'VKO', label: 'Внуково', detail: 'Москва · VKO', aliases: 'Москва Moscow Vnukovo' },
  { code: 'DME', label: 'Домодедово', detail: 'Москва · DME', aliases: 'Москва Moscow Domodedovo' },
  { code: 'ZIA', label: 'Жуковский', detail: 'Москва · ZIA', aliases: 'Москва Moscow Zhukovsky' },
  { code: 'LON', label: 'Лондон, все аэропорты', detail: 'LON', aliases: 'London' },
  { code: 'PAR', label: 'Париж, все аэропорты', detail: 'PAR', aliases: 'Paris' },
  { code: 'NYC', label: 'Нью-Йорк, все аэропорты', detail: 'NYC', aliases: 'New York' },
];

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/ё/g, 'е');
}

export function localAirportOptions(query: string): AirportOption[] {
  const match = normalize(query);
  return airports
    .filter(({ code, label, aliases }) => [code, label, aliases].some((value) => normalize(value).includes(match)))
    .map(({ code, label, detail }) => ({ code, label, detail }));
}

export function airportLookupQuery(query: string) {
  const normalized = normalize(query);
  const city = cities.find(({ name }) => normalize(name).startsWith(normalized));
  if (city && cityNames[city.code]) return cityNames[city.code];
  const airport = airports.find(({ label }) => normalize(label).startsWith(normalized));
  if (airport && !airport.label.includes('все аэропорты') && /^[А-Яа-яЁё]+$/.test(query) && cityNames[airport.code] === undefined) {
    return airport.code;
  }
  if (airport && airport.label.includes('все аэропорты') && /[а-я]/.test(normalized)) return airport.aliases;
  const transliteration: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
    к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u',
    ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '',
    э: 'e', ю: 'yu', я: 'ya',
  };
  return normalized.replace(/[а-я]/g, (letter) => transliteration[letter] ?? letter);
}
