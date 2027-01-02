import { expect, test } from 'vitest';
import { enabled, searchCode, readCode } from '@/lib/white-label';
const today = '2027-01-01';
const input = {
  originCode: 'MOW',
  destinationCode: 'AER',
  departureDate: '2027-02-15',
  returnDate: null,
  adults: 1,
  children: 0,
  infants: 0,
  cabinClass: 'economy',
};
test('the flag enables the route in development and production', () => {
  expect(enabled('production', '1')).toBe(true);
  expect(enabled('development', undefined)).toBe(false);
  expect(enabled('development', '1')).toBe(true);
});
test('form parameters survive a search and edit', () => {
  expect(searchCode(input, today)).toBe('MOW1502AER1');
  const next = {
    ...input,
    returnDate: '2027-02-22',
    cabinClass: 'business',
    children: 1,
    infants: 1,
  };
  expect(searchCode(next, today)).toBe('MOW1502AER2202c111');
  expect(readCode('MOW1502AER2202c111', today)).toEqual(next);
  expect(readCode('MOW1502AER1', today)).toEqual(input);
  expect(readCode('MOW1502AER1extra', today)).toBeNull();
});
test('rejects invalid and ambiguous searches', () => {
  for (const invalid of [
    { adults: 0 },
    { children: 9 },
    { departureDate: '2027-02-30' },
    { returnDate: '2027-02-01' },
    { departureDate: '2028-02-15' },
    { cabinClass: 'unknown' },
    { destinationCode: 'MOW' },
  ]) {
    expect(() => searchCode({ ...input, ...invalid }, today)).toThrow();
  }
});
import { searchPath, widgetAction, parseCard, orderCards, searchState } from '@/lib/white-label';
test('each submission starts a new query or edits the previous one', () => {
  expect(searchPath(input, today)).toBe('/flights/white-label?flightSearch=MOW1502AER1');
  expect(searchPath(input, today, true)).toBe('/flights/white-label?edit=MOW1502AER1');
  expect(searchPath({ ...input, destinationCode: 'KZN' }, today)).toContain('MOW1502KZN1');
});
test('settings and restriction handling', () => {
  expect(widgetAction('ENUSDMOW', '')).toBe('EN');
  expect(widgetAction('РУUSDMOW', '')).toBe('USD');
  expect(widgetAction('РУRUBMOW', '')).toBe('ready');
  expect(widgetAction('РУRUB', 'captcha')).toBe('blocked');
  expect(widgetAction('', '')).toBe('wait');
});
const direct =
  'S7 Airlines\n10:05\nМосква\n15 фев, пн\nПрямой перелёт\nВремя в пути: 3ч 50мин\nDME\nAER\n13:55\nСочи\n15 фев, пн';
const transfer =
  '23:55\nМосква\n15 фев, пн\nВремя в пути: 7ч 15мин\nSVO\nPEE\nAER\n07:10\nСочи\n16 фев, вт';
const card = (body: string, left = '9 097 ₽Багаж+3 660 ₽') => parseCard(left, [body], false);
test('parses fare independently of baggage and missing airline', () => {
  expect(card(direct)).toMatchObject({
    price: 9097,
    baggage: 3660,
    legs: [{ stops: 0, airline: 'S7 Airlines' }],
  });
  expect(card(transfer, '8 000 ₽Без багажа')).toMatchObject({
    price: 8000,
    baggage: 0,
    legs: [{ stops: 1, airline: null }],
  });
  expect(card(direct, '$ 111')).toBeNull();
  expect(card(direct, '9 097 ₽')?.baggage).toBeNull();
});
test('late direct flights precede cheaper transfers and unknown routes', () => {
  const a = card(transfer, '8 000 ₽')!,
    b = card(direct)!,
    c = card('10:05 13:55')!;
  expect(orderCards([a, c, b])).toEqual([b, a, c]);
  expect(orderCards([a, b, b])).toEqual([b, b, a]);
  expect(orderCards([a, { ...b, legs: [...b.legs, ...a.legs] }, b])[0]).toBe(b);
  expect(parseCard('8 000 ₽', [direct], true)?.legs[1]?.stops).toBeNull();
});
test('distinguishes partial, empty, pending and completed searches', () => {
  expect(searchState(10, true, false)).toBe('loading');
  expect(searchState(10, false, true)).toBe('partial');
  expect(searchState(0, false, true)).toBe('error');
  expect(searchState(0, false, false)).toBe('empty');
  expect(searchState(200, false, false)).toBe('complete');
});
test('both directions must be direct', () => {
  expect(parseCard('8 000 ₽', [direct, transfer], true)?.legs.map((leg) => leg.stops)).toEqual([
    0, 1,
  ]);
  expect(parseCard('8 000 ₽', [direct, direct], true)?.legs.map((leg) => leg.stops)).toEqual([
    0, 0,
  ]);
  expect(card('DME AER')?.legs[0].stops).toBeNull();
});
test('keeps the first price independent of hidden baggage details', () => {
  expect(card(direct, '9 097 ₽Багаж+3 660 ₽Багаж включён 1x23 кг Без багажа')).toMatchObject({
    price: 9097,
    baggage: 3660,
  });
  expect(card(transfer.replace('7ч 15мин', '1д 7ч 15мин'))?.legs[0].duration).toBe('1д 7ч 15мин');
  expect(card(direct.replace('Прямой перелёт', ''))?.legs[0].stops).toBeNull();
});

import { identifyOffers } from '@/lib/white-label';
test('recreated cards keep identity after sorting and fare changes, including multiple fares', () => {
  const a = card(transfer)!,
    b = card(direct)!;
  const earlier = identifyOffers([a, b, b]);
  const next = identifyOffers([{ ...b, price: 8800 }, b, a]);
  expect(next.map((t) => t.id)).toEqual([earlier[1].id, earlier[2].id, earlier[0].id]);
  expect(new Set(next.map((t) => t.id)).size).toBe(3);
});
import { dayOffset, carrierCode, filterOffers } from '@/lib/white-label';
test('uses calendar days for overnight and multi-day flights', () => {
  expect(dayOffset(['11 янв, пн', '12 янв, вт'], 2027)).toBe(1);
  expect(dayOffset(['31 янв, вс', '2 фев, вт'], 2027)).toBe(2);
  expect(dayOffset(['31 дек, пт', '1 янв, сб'], 2027)).toBe(1);
  expect(dayOffset(['28 фев, пн', '1 мар, ср'], 2028)).toBe(2);
  expect(dayOffset(['11 янв, пн'], 2027)).toBeNull();
});
test('matches carrier names and aliases exactly', () => {
  expect(carrierCode('Аэрофлот')).toBe('SU');
  expect(carrierCode('Utair')).toBe('UT');
  expect(carrierCode('Ural Airlines')).toBe('U6');
  expect(carrierCode('Unknown')).toBeNull();
});
test('filters and sorts within direct and connecting groups', () => {
  const offers = identifyOffers([
    card(transfer, '5 000 ₽Без багажа')!,
    card(direct)!,
    card(direct, '7 500 ₽Багаж включён')!,
  ]);
  expect(filterOffers(offers, { sort: 'price' }).map((x) => x.price)).toEqual([7500, 9097, 5000]);
  expect(filterOffers(offers, { bag: true, sort: 'price' }).map((x) => x.price)).toEqual([
    7500, 12757,
  ]);
  expect(
    filterOffers(offers, { stops: 0, airlines: ['S7 Airlines'], airport: 'DME' }),
  ).toHaveLength(2);
  expect(filterOffers(offers, { stops: 1, airport: 'PEE' })).toHaveLength(1);
  expect(filterOffers(offers, { maxPrice: 6000, bag: true })).toHaveLength(0);
  expect(filterOffers(offers, { maxMinutes: 300 })).toHaveLength(2);
});
test('departure window includes both ends and combines with multiple airlines', () => {
  const offers = identifyOffers([
    card(transfer)!,
    card(direct)!,
    card(direct.replace('S7 Airlines', 'Победа'))!,
  ]);
  expect(
    filterOffers(offers, { departure: [605, 605], airlines: ['Победа', 'S7 Airlines'] }),
  ).toHaveLength(2);
  expect(filterOffers(offers, { departure: [0, 604] })).toHaveLength(0);
  expect(filterOffers(offers, { departure: [1435, 1439] })).toHaveLength(1);
  expect(filterOffers(offers, { airlines: ['Победа'] })).toHaveLength(1);
  expect(filterOffers(offers, { airlines: [] })).toHaveLength(3);
});
import { forecastInput } from '@/lib/white-label';
test('the optional baggage surcharge never enters the forecast, including filtered cards', () => {
  const offer = card(direct, '4 999 ₽Багаж+3 250 ₽')!;
  const [withBag] = filterOffers([offer], { bag: true });
  expect(withBag.price).toBe(8249);
  expect(forecastInput(withBag, input)?.price).toBe('4999');
  expect(forecastInput(offer, input)).toEqual(forecastInput(withBag, input));
  const included = card(direct, '7 500 ₽Багаж включён')!;
  expect(forecastInput(included, input)?.price).toBe('7500');
});
test('uses actual airports, carrier and displayed fare only for eligible direct flights', () => {
  const flight = card(direct)!;
  expect(forecastInput(flight, input)).toEqual({
    originCode: 'DME',
    destinationCode: 'AER',
    airline: 'S7',
    departureDate: '2027-02-15',
    returnDate: null,
    price: '9097',
  });
  expect(forecastInput(card(transfer)!, input)).toBeNull();
  expect(forecastInput(flight, { ...input, adults: 2 })).toBeNull();
  expect(forecastInput(flight, { ...input, cabinClass: 'business' })).toBeNull();
  expect(forecastInput(flight, { ...input, returnDate: '2027-02-22' })).toBeNull();
  const back = card(direct.replace('DME\nAER', 'AER\nDME'))!;
  const round = { ...input, returnDate: '2027-02-22' };
  expect(
    forecastInput({ ...flight, legs: [...flight.legs, ...back.legs] }, round)?.returnDate,
  ).toBe(round.returnDate);
  expect(forecastInput({ ...flight, legs: [...flight.legs, ...flight.legs] }, round)).toBeNull();
  expect(forecastInput(card(direct.replace('S7 Airlines', 'Unknown'))!, input)).toBeNull();
});
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ForecastWithNotice } from '@/components/price-check-results';
test('the preview uses the existing advice and price card', () => {
  const markup = renderToStaticMarkup(
    createElement(ForecastWithNotice, {
      amount: 4969,
      result: { forecast: { suggestion: 'Wait', dropProbability: 62 } },
      adviceRef: null,
    }),
  );
  expect(markup).toContain('price-forecast-card');
  expect(markup).toContain('Можно подождать');
  expect(markup).toContain('62%');
  expect(markup).toContain('4 969');
  expect(
    markup.indexOf('Прогноз носит рекомендательный характер, не гарантирует изменения цены.'),
  ).toBeGreaterThan(markup.indexOf('4 969'));
});
import { purchaseSearch } from '@/lib/white-label';
test('purchase uses actual airports, dates and passengers, including transfers', () => {
  const offer = card(transfer)!;
  expect(purchaseSearch(input, offer)).toBe('https://www.aviasales.ru/search/SVO1502AER1');
  expect(
    purchaseSearch(
      { ...input, children: 1, returnDate: '2027-02-20', cabinClass: 'business' },
      offer,
    ),
  ).toBe('https://www.aviasales.ru/search/SVO1502AER2002c11');
  expect(purchaseSearch(input, card('10:05 13:55')!)).toBe(
    'https://www.aviasales.ru/search/MOW1502AER1',
  );
});
test('ticket details distinguish the selected fare from the optional baggage upgrade', () => {
  const fare = card(
    direct,
    '4 969 ₽Багаж+3 280 ₽3 280 ₽Багаж включён 1x23 кгС обменомРучная кладь 1×10 кг55x25x40см Без багажаВыбрать билет',
  )!;
  expect(fare.conditions).toEqual({
    handLuggage: '1×10 кг',
    dimensions: '55x25x40 см',
    exchange: true,
    refund: null,
    checkedBag: '1x23 кг',
  });
  expect(fare.included).toBe(false);
  expect(card(direct, '4 969 ₽Без багажа')?.conditions.refund).toBeNull();
  expect(card(direct, '4 969 ₽Без обменаНе возмещается')?.conditions).toMatchObject({
    exchange: false,
    refund: false,
  });
});
