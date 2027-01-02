import { airlines } from './airline-directory';
import type { TicketInput } from './demo-data';
export function enabled(mode: string, flag?: string) {
  return (mode === 'development' || mode === 'production') && flag === '1';
}
const classes = { economy: '', business: 'c', comfort: 'w', first: 'f' };
export function searchCode(input: TicketInput, today: string) {
  const {
    originCode,
    destinationCode,
    departureDate,
    returnDate,
    adults,
    children,
    infants,
    cabinClass,
  } = input;
  if (
    ![originCode, destinationCode].every((code) => /^[A-Z]{3}$/.test(code)) ||
    originCode === destinationCode
  )
    throw new Error('Invalid route');
  if (
    ![adults, children, infants].every((n) => Number.isInteger(n) && n >= 0 && n <= 9) ||
    !adults ||
    adults + children + infants > 9 ||
    infants > adults
  )
    throw new Error('Invalid passengers');
  if (!Object.hasOwn(classes, cabinClass)) throw new Error('Unsupported cabin');
  function encode(date: string) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date < today ||
      date.slice(0, 4) !== today.slice(0, 4)
    )
      throw new Error('Invalid or ambiguous date');
    return date.slice(8) + date.slice(5, 7);
  }
  if (returnDate && returnDate < departureDate) throw new Error('Invalid return date');
  return (
    originCode +
    encode(departureDate) +
    destinationCode +
    (returnDate ? encode(returnDate) : '') +
    classes[cabinClass as keyof typeof classes] +
    adults +
    (children || infants ? String(children) : '') +
    (infants || '')
  );
}
export function readCode(code: string, today: string): TicketInput | null {
  const match = /^([A-Z]{3})(\d{4})([A-Z]{3})(\d{4})?([cwf]?)([1-9])(\d?)(\d?)$/.exec(code);
  if (!match) return null;
  const [, originCode, out, destinationCode, back, cabin, adults, children, infants] = match;
  const date = (v: string) => today.slice(0, 4) + '-' + v.slice(2) + '-' + v.slice(0, 2);
  const input = {
    originCode,
    destinationCode,
    departureDate: date(out),
    returnDate: back ? date(back) : null,
    cabinClass: Object.keys(classes).find((key) => classes[key as keyof typeof classes] === cabin)!,
    adults: Number(adults),
    children: Number(children),
    infants: Number(infants),
  };
  try {
    return searchCode(input, today) === code ? input : null;
  } catch {
    return null;
  }
}
export function searchPath(input: TicketInput, today: string, edit = false) {
  return (
    '/flights/white-label?' + (edit ? 'edit' : 'flightSearch') + '=' + searchCode(input, today)
  );
}
export function widgetAction(form: string, results: string) {
  if (/captcha|access denied|too many requests|капча|подтвердите, что вы/i.test(results))
    return 'blocked';
  if (form.startsWith('EN')) return 'EN';
  if (form.startsWith('РУ') && form.includes('USD')) return 'USD';
  return form.includes('РУ') && form.includes('RUB') ? 'ready' : 'wait';
}
export function searchState(count: number, pending: boolean, failed: boolean) {
  if (failed) return count ? 'partial' : 'error';
  return pending ? 'loading' : count ? 'complete' : 'empty';
}
const clean = (text: string) =>
  text.replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ');
function parseLeg(text: string) {
  const airports: string[] =
    text
      .split('\n')
      .filter((line) => !line.startsWith('airport:') && !line.startsWith('carrier:'))
      .join('\n')
      .match(/\b[A-Z]{3}\b/g) ?? [];
  const times: string[] = text.match(/\d{2}:\d{2}/g) ?? [];
  const dates: string[] = text.match(/\d{1,2} [а-яё]{3,8}, [а-яё]{2}/gi) ?? [];
  const airline = text.split(/\d{2}:\d{2}/)[0].trim() || null;
  const stops =
    airports.length > 2
      ? airports.length - 2
      : airports.length === 2 && text.includes('Прямой перелёт')
        ? 0
        : null;
  return {
    airline,
    airportLabels: text
      .split('\n')
      .filter((line) => line.startsWith('airport:'))
      .map((line) => line.slice(8)),
    carriers: text
      .split('\n')
      .filter((line) => line.startsWith('carrier:'))
      .map((line) => line.slice(8))
      .filter(Boolean),
    cities: text
      .split('\n')
      .filter((line) => line.startsWith('city:'))
      .map((line) => line.slice(5)),
    airports,
    times,
    dates,
    stops,
    duration: text.match(/(?:\d+д\s*)?(?:\d+ч\s*)?\d+мин|(?:\d+д\s*)?\d+ч|\d+д/)?.[0],
  };
}
export function parseCard(left: string, body: string[], roundTrip: boolean) {
  const tariff = clean(left);
  const price = tariff.match(/^\s*([\d ]+)\s*₽/);
  if (!price) return null;
  const extra = tariff.match(/Багаж\s*\+([\d ]+)\s*₽/);
  const baggage = extra
    ? Number(extra[1].replaceAll(' ', ''))
    : /Без багажа/i.test(left) && !left.includes('Багаж включён')
      ? 0
      : null;
  const legs = Array.from({ length: roundTrip ? 2 : 1 }, (_, i) => parseLeg(clean(body[i] ?? '')));
  return {
    price: Number(price[1].replaceAll(' ', '')),
    baggage,
    conditions: {
      handLuggage: tariff.match(/Ручная кладь\s*([\d]+[×x]\d+\s*кг)/i)?.[1] ?? null,
      dimensions: tariff.match(/(\d+[x×]\d+[x×]\d+)\s*см/i)?.[1]?.concat(' см') ?? null,
      checkedBag: tariff.match(/Багаж включ[её]н\s*(\d+[x×]\d+\s*кг)/i)?.[1] ?? null,
      exchange: /Без обмена|Обмен невозможен/i.test(tariff)
        ? false
        : /С обменом/i.test(tariff)
          ? true
          : null,
      refund: /Не возмещается|Без возврата/i.test(tariff)
        ? false
        : /С возвратом|Возврат возможен/i.test(tariff)
          ? true
          : null,
    },
    legs,
    included: !extra && /Багаж включ[её]н/i.test(left),
  };
}
export type Card = NonNullable<ReturnType<typeof parseCard>>;
export function orderCards<T extends Card>(cards: T[]) {
  const direct = (card: Card) => card.legs.every((leg) => leg.stops === 0);
  return [...cards].sort((a, b) => Number(direct(b)) - Number(direct(a)));
}

export function identifyOffers(cards: Card[]) {
  const occurrences = new Map<string, number>();
  return cards.map((card) => {
    const route = JSON.stringify(
      card.legs.map(({ airports, dates, times }) => [airports, dates, times]),
    );
    const position = occurrences.get(route) ?? 0;
    occurrences.set(route, position + 1);
    return { ...card, id: route + ':' + position };
  });
}

const months = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export function dayOffset(dates: string[], year: number) {
  if (dates.length !== 2) return null;
  const days = dates.map((date) => {
    const [day, month] = date.split(' ');
    const index = months.indexOf(month.slice(0, 3).toLowerCase());
    return index < 0 ? NaN : Date.UTC(year, index, Number(day));
  });
  if (days.some(Number.isNaN)) return null;
  const end = days[1] < days[0] ? new Date(days[1]).setUTCFullYear(year + 1) : days[1];
  return (end - days[0]) / 86400000;
}
export function carrierCode(name: string | null) {
  if (!name) return null;
  const key = name.trim().toLowerCase();
  if (key === 'utair') return 'UT';
  if (key === 'nordwind airlines') return 'N4';
  return (
    airlines.find((a) => [a.name, a.aliases].some((value) => value?.toLowerCase() === key))?.code ??
    null
  );
}
export type Filters = {
  bag?: boolean;
  stops?: number;
  airlines?: string[];
  departure?: [number, number];
  airport?: string;
  maxPrice?: number;
  maxMinutes?: number;
  sort?: 'price' | 'duration';
};
function minutes(card: Card) {
  return card.legs.reduce((total, leg) => {
    if (!leg.duration) return Infinity;
    const number = (unit: string) =>
      Number(leg.duration?.match(new RegExp('(\\d+)' + unit))?.[1] ?? 0);
    return total + number('д') * 1440 + number('ч') * 60 + number('мин');
  }, 0);
}
export function filterOffers<T extends Card>(cards: T[], filters: Filters) {
  const filtered = cards.flatMap((card) => {
    const { legs } = card;
    if (filters.bag && !card.included && !card.baggage) return [];
    const price = card.price + (filters.bag ? (card.baggage ?? 0) : 0);
    if (filters.maxPrice !== undefined && price > filters.maxPrice) return [];
    if (filters.maxMinutes !== undefined && minutes(card) > filters.maxMinutes) return [];
    if (
      filters.stops !== undefined &&
      legs.some((leg) => leg.stops === null || leg.stops > filters.stops!)
    )
      return [];
    if (
      filters.airlines?.length &&
      !legs.some((leg) => leg.airline && filters.airlines?.includes(leg.airline))
    )
      return [];
    if (filters.departure) {
      const [from, to] = filters.departure;
      const [hours, minutes] = legs[0].times[0]?.split(':').map(Number) ?? [];
      const time = hours * 60 + minutes;
      if (!Number.isFinite(time) || time < from || time > to) return [];
    }
    if (filters.airport && !legs.some((leg) => leg.airports.includes(filters.airport!))) return [];
    return [{ ...card, price, bagSelected: Boolean(filters.bag && card.baggage) }];
  });
  if (filters.sort === 'price') filtered.sort((a, b) => a.price - b.price);
  if (filters.sort === 'duration') filtered.sort((a, b) => minutes(a) - minutes(b));
  return orderCards(filtered);
}
import type { PriceCheckRequest } from './price-check';
export function forecastInput(
  card: Card & { bagSelected?: boolean },
  input: TicketInput,
): PriceCheckRequest | null {
  const basePrice = card.price - (card.bagSelected ? (card.baggage ?? 0) : 0);
  const { departureDate, returnDate, adults, children, infants, cabinClass } = input;
  if (
    adults !== 1 ||
    children ||
    infants ||
    cabinClass !== 'economy' ||
    card.legs.length !== (returnDate ? 2 : 1) ||
    card.legs.some((leg) => leg.stops !== 0)
  )
    return null;
  const [outbound, inbound] = card.legs;
  const [originCode, destinationCode] = outbound.airports;
  const airline = carrierCode(outbound.airline);
  if (
    !airline ||
    !originCode ||
    !destinationCode ||
    originCode === destinationCode ||
    basePrice <= 0
  )
    return null;
  if (
    inbound &&
    (carrierCode(inbound.airline) !== airline ||
      inbound.airports[0] !== destinationCode ||
      inbound.airports[1] !== originCode)
  )
    return null;
  return {
    originCode,
    destinationCode,
    airline,
    departureDate,
    returnDate,
    price: String(basePrice),
  };
}

export function purchaseSearch(input: TicketInput, card: Card) {
  const outbound = card.legs[0];
  const [originCode] = outbound.airports;
  const destinationCode = outbound.airports.at(-1);
  const route =
    originCode && destinationCode && originCode !== destinationCode
      ? { ...input, originCode, destinationCode }
      : input;
  return 'https://www.aviasales.ru/search/' + searchCode(route, input.departureDate);
}
