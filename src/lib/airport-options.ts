import { cities } from './demo-data';

export type AirportOption = { code: string; label: string; detail: string; city?: string };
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

const metroCodes = new Set(['MOW', 'LON', 'PAR', 'NYC']);
const airportNames: Record<string, string> = {
  LED: 'Пулково', AER: 'Адлер', KZN: 'Казань', SVX: 'Кольцово', OVB: 'Толмачёво',
  KGD: 'Храброво', VVO: 'Кневичи', MRV: 'Минеральные Воды', UFA: 'Уфа',
};

const domesticAirports: Airport[] = [
  { code: 'AAQ', label: 'Анапа', detail: 'Витязево · AAQ', aliases: 'Витязево Anapa' },
  { code: 'ARH', label: 'Архангельск', detail: 'Талаги · ARH', aliases: 'Талаги Arkhangelsk' },
  { code: 'CEK', label: 'Челябинск', detail: 'Баландино · CEK', aliases: 'Баландино Chelyabinsk' },
  { code: 'GOJ', label: 'Нижний Новгород', detail: 'Стригино · GOJ', aliases: 'Стригино Nizhny Novgorod' },
  { code: 'IKT', label: 'Иркутск', detail: 'IKT', aliases: 'Irkutsk' },
  { code: 'KHV', label: 'Хабаровск', detail: 'Новый · KHV', aliases: 'Хабаровск Khabarovsk' },
  { code: 'KJA', label: 'Красноярск', detail: 'Емельяново · KJA', aliases: 'Емельяново Krasnoyarsk' },
  { code: 'KRR', label: 'Краснодар', detail: 'Пашковский · KRR', aliases: 'Пашковский Krasnodar' },
  { code: 'KUF', label: 'Самара', detail: 'Курумоч · KUF', aliases: 'Курумоч Samara' },
  { code: 'MMK', label: 'Мурманск', detail: 'MMK', aliases: 'Murmansk' },
  { code: 'OMS', label: 'Омск', detail: 'Центральный · OMS', aliases: 'Центральный Omsk' },
  { code: 'PEE', label: 'Пермь', detail: 'Большое Савино · PEE', aliases: 'Большое Савино Perm' },
  { code: 'PKC', label: 'Петропавловск-Камчатский', detail: 'Елизово · PKC', aliases: 'Елизово Kamchatka' },
  { code: 'SGC', label: 'Сургут', detail: 'SGC', aliases: 'Surgut' },
  { code: 'TJM', label: 'Тюмень', detail: 'Рощино · TJM', aliases: 'Рощино Tyumen' },
  { code: 'UUS', label: 'Южно-Сахалинск', detail: 'Хомутово · UUS', aliases: 'Хомутово Yuzhno-Sakhalinsk' },
  { code: 'VOG', label: 'Волгоград', detail: 'Гумрак · VOG', aliases: 'Гумрак Volgograd' },
  { code: 'YKS', label: 'Якутск', detail: 'YKS', aliases: 'Yakutsk' },
];

const localizedInternationalAirports: Airport[] = [
  { code: 'HKT', label: 'Пхукет', detail: 'Таиланд', aliases: 'Phuket' },
  { code: 'BKK', label: 'Бангкок — Суварнабхуми', detail: 'Таиланд', aliases: 'Bangkok Suvarnabhumi' },
  { code: 'DMK', label: 'Бангкок — Донмыанг', detail: 'Таиланд', aliases: 'Bangkok Don Mueang' },
  { code: 'USM', label: 'Самуи', detail: 'Таиланд', aliases: 'Ko Samui Koh Samui' },
  { code: 'IST', label: 'Стамбул — Новый аэропорт', detail: 'Турция', aliases: 'Istanbul' },
  { code: 'SAW', label: 'Стамбул — Сабиха Гёкчен', detail: 'Турция', aliases: 'Istanbul Sabiha Gokcen' },
  { code: 'AYT', label: 'Анталья', detail: 'Турция', aliases: 'Анталия Antalya' },
  { code: 'DXB', label: 'Дубай — Международный аэропорт', detail: 'ОАЭ', aliases: 'Dubai International' },
  { code: 'DWC', label: 'Дубай — Аль-Мактум', detail: 'ОАЭ', aliases: 'Dubai Al Maktoum' },
  { code: 'AUH', label: 'Абу-Даби', detail: 'ОАЭ', aliases: 'Абу Даби Abu Dhabi' },
  { code: 'SHJ', label: 'Шарджа', detail: 'ОАЭ', aliases: 'Sharjah' },
  { code: 'DOH', label: 'Доха', detail: 'Катар', aliases: 'Doha Hamad' },
  { code: 'MLE', label: 'Мале', detail: 'Мальдивы', aliases: 'Male Maldives' },
  { code: 'CMB', label: 'Коломбо — Бандаранаике', detail: 'Шри-Ланка', aliases: 'Colombo Sri Lanka' },
  { code: 'DPS', label: 'Денпасар', detail: 'Индонезия', aliases: 'Бали Denpasar Bali' },
  { code: 'EVN', label: 'Ереван — Звартноц', detail: 'Армения', aliases: 'Yerevan' },
  { code: 'TBS', label: 'Тбилиси', detail: 'Грузия', aliases: 'Tbilisi' },
  { code: 'BUS', label: 'Батуми', detail: 'Грузия', aliases: 'Batumi' },
  { code: 'GYD', label: 'Баку — аэропорт имени Гейдара Алиева', detail: 'Азербайджан', aliases: 'Baku' },
  { code: 'ALA', label: 'Алматы', detail: 'Казахстан', aliases: 'Алма-Ата Almaty' },
  { code: 'NQZ', label: 'Астана', detail: 'Казахстан', aliases: 'Astana Нур-Султан' },
  { code: 'TAS', label: 'Ташкент', detail: 'Узбекистан', aliases: 'Tashkent' },
  { code: 'MSQ', label: 'Минск', detail: 'Беларусь', aliases: 'Minsk' },
  { code: 'CAI', label: 'Каир', detail: 'Египет', aliases: 'Cairo' },
  { code: 'HRG', label: 'Хургада', detail: 'Египет', aliases: 'Hurghada' },
  { code: 'SSH', label: 'Шарм-эш-Шейх', detail: 'Египет', aliases: 'Шарм-эль-Шейх Sharm El Sheikh' },
  { code: 'PEK', label: 'Пекин — Столичный аэропорт', detail: 'Китай', aliases: 'Beijing Capital' },
  { code: 'PKX', label: 'Пекин — Дасин', detail: 'Китай', aliases: 'Beijing Daxing' },
  { code: 'PVG', label: 'Шанхай — Пудун', detail: 'Китай', aliases: 'Shanghai Pudong' },
  { code: 'SHA', label: 'Шанхай — Хунцяо', detail: 'Китай', aliases: 'Shanghai Hongqiao' },
  { code: 'NRT', label: 'Токио — Нарита', detail: 'Япония', aliases: 'Tokyo Narita' },
  { code: 'HND', label: 'Токио — Ханэда', detail: 'Япония', aliases: 'Токио Ханеда Tokyo Haneda' },
  { code: 'LHR', label: 'Лондон — Хитроу', detail: 'Великобритания', aliases: 'London Heathrow' },
  { code: 'LGW', label: 'Лондон — Гатвик', detail: 'Великобритания', aliases: 'London Gatwick' },
  { code: 'STN', label: 'Лондон — Станстед', detail: 'Великобритания', aliases: 'London Stansted' },
  { code: 'CDG', label: 'Париж — Шарль-де-Голль', detail: 'Франция', aliases: 'Paris Charles de Gaulle' },
  { code: 'ORY', label: 'Париж — Орли', detail: 'Франция', aliases: 'Paris Orly' },
  { code: 'BCN', label: 'Барселона — Эль-Прат', detail: 'Испания', aliases: 'Barcelona' },
  { code: 'FCO', label: 'Рим — Фьюмичино', detail: 'Италия', aliases: 'Rome Fiumicino' },
];

const priceCheckAirports = [
  ...airports.filter(({ code }) => !metroCodes.has(code)).map((airport) => {
    if (airport.detail.startsWith('Москва ·')) {
      return { ...airport, label: 'Москва — ' + airport.label };
    }
    const name = airportNames[airport.code];
    return name && name !== airport.label ? {
      ...airport, detail: name + ' · ' + airport.code, aliases: airport.aliases + ' ' + name,
    } : airport;
  }),
  ...domesticAirports,
  ...localizedInternationalAirports,
];

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/ё/g, 'е');
}

export function localAirportOptions(query: string, concreteOnly = false): AirportOption[] {
  const match = normalize(query);
  const available = concreteOnly ? priceCheckAirports : airports;
  const exact = concreteOnly ? available.find(({ code }) => code.toLowerCase() === match) : undefined;
  const matches = exact ? [exact] : available.filter(({ code, label, aliases }) =>
    [code, label, aliases].some((value) => normalize(value).includes(match)),
  );
  return matches.map(({ code, label, detail }) => ({
    code, label, detail, ...(concreteOnly && { city: label.split(' — ', 1)[0] }),
  }));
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
