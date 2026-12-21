import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flightDateLabel } from '../src/lib/flight-date-label.ts';

test('flight date labels use stable Russian month and weekday abbreviations', () => {
  assert.equal(flightDateLabel('2027-01-07', true), '7 янв, чт');
  assert.equal(flightDateLabel('2027-03-07', true), '7 мар, вс');
  assert.equal(flightDateLabel('2027-07-07'), '7 июл.');
  assert.equal(flightDateLabel('2027-05-07', true), '7 мая, пт');
});
