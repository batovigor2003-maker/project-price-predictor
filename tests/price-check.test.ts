import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  airlines,
  aviasalesSearchUrl,
  findAirlines,
  formatPriceInput,
  isCalendarDate,
  moscowDate,
  parseRubles,
} from '../src/lib/price-check.ts';

test('price checks accept ruble amounts copied with Russian thousands and decimal separators', () => {
  assert.equal(parseRubles('9 500,50'), 9500.5);
  assert.equal(parseRubles('9\u00a0500'), 9500);
  assert.equal(parseRubles('9\u202f500.50'), 9500.5);
  for (const invalid of ['', '0', '-10', '1e4', '10,123', '1000₽']) {
    assert.equal(parseRubles(invalid), null);
  }
});

test('price checks reject nonexistent dates', () => {
  assert.equal(isCalendarDate('2028-02-29'), true);
  assert.equal(isCalendarDate('2027-02-29'), false);
  assert.equal(isCalendarDate('2027-2-03'), false);
});

test('airline suggestions start with Russian airlines and search by code and localized names', () => {
  assert.deepEqual(
    findAirlines('')
      .slice(0, 4)
      .map(({ code }) => code),
    ['SU', 'DP', 'S7', 'U6'],
  );
  assert.equal(findAirlines('u6')[0]?.label, 'Уральские авиалинии');
  assert.equal(findAirlines('Aeroflot')[0]?.code, 'SU');
  assert.equal(findAirlines('Турецкие')[0]?.code, 'TK');
});

test('expanded airline directory keeps unique IATA codes and finds international and regional airlines', () => {
  const codes = airlines.map(({ code }) => code);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.every((code) => /^[A-Z0-9]{2}$/.test(code)));

  for (const query of ['Etihad', 'Ethihad', 'Этихад', 'ey']) {
    assert.deepEqual(findAirlines(query)[0], { code: 'EY', label: 'Etihad Airways' });
  }
  assert.equal(findAirlines('Сербия')[0]?.code, 'JU');
  assert.equal(findAirlines('Китайские южные')[0]?.code, 'CZ');
  assert.equal(findAirlines('КрасАвиа')[0]?.code, 'KV');
  assert.equal(findAirlines('rt')[0]?.label, 'ЮВТ Аэро');
});

test('the date used for the default and validation follows Moscow midnight', () => {
  assert.equal(moscowDate(new Date('2027-01-18T20:59:00Z')), '2027-01-18');
  assert.equal(moscowDate(new Date('2027-01-18T21:00:00Z')), '2027-01-19');
});

test('price input groups thousands, preserves decimals and rejects invalid text', () => {
  assert.equal(formatPriceInput('13500'), '13 500');
  assert.equal(formatPriceInput('13 500,50 ₽'), '13 500,50');
  assert.equal(formatPriceInput('13500.'), '13 500,');
  assert.equal(formatPriceInput(''), '');
  assert.equal(formatPriceInput('-13500'), null);
});

test('Aviasales search links keep both airports and one adult, including a return in January', () => {
  const outbound = {
    originCode: 'SVO',
    destinationCode: 'SVX',
    departureDate: '2026-12-28',
    returnDate: null,
  };
  assert.equal(aviasalesSearchUrl(outbound), 'https://www.aviasales.ru/search/SVO2812SVX1');
  assert.equal(
    aviasalesSearchUrl({ ...outbound, returnDate: '2027-01-04' }),
    'https://www.aviasales.ru/search/SVO2812SVX04011',
  );
});
