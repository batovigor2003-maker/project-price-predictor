import assert from 'node:assert/strict';
import test from 'node:test';
import { forecastTickets } from '../src/lib/airhint.ts';
import type { FlightLeg, ResultTicket } from '../src/lib/search-contract.ts';

const input = {
  originCode: 'MOW', destinationCode: 'AER', departureDate: '2027-01-18', returnDate: null,
  adults: 1, children: 0, infants: 0, cabinClass: 'economy',
};

const outbound: FlightLeg = {
  airline: { code: 'SU', name: 'Aeroflot' },
  departureAirport: 'SVO', arrivalAirport: 'AER', departureTime: '10:00', arrivalTime: '14:00',
  arrivalDayOffset: 0, durationMinutes: 240, stops: 0,
};

const fare: ResultTicket = {
  id: 'fare-1',
  price: { amount: 9500, currency: 'RUB', approximate: false },
  outbound,
  inbound: null,
};

test('forecast requests use actual airports and price and group identical AirHint inputs', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async (endpoint: URL) => {
    assert.equal(endpoint.pathname, '/api/predict/SU/SVO/AER/2027-01-18');
    assert.equal(endpoint.searchParams.get('price'), '9500');
    assert.equal(endpoint.searchParams.get('currency'), 'RUB');
    return Response.json({ suggestion: 'Buy', confidence: 31 });
  });
  const result: unknown[] = [];
  await forecastTickets([fare, { ...fare, id: 'fare-2' }], input, 'test-key', new AbortController().signal,
    (ids, forecast) => result.push({ ids, forecast }));
  assert.equal(request.mock.callCount(), 1);
  assert.deepEqual(result, [{ ids: ['fare-1', 'fare-2'], forecast: { suggestion: 'Buy', dropProbability: 31 } }]);
});

test('round trip uses total price and return date only for matching direct return flights', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async (endpoint: URL) => {
    assert.equal(endpoint.pathname, '/api/predict/SU/SVO/AER/2027-01-18/2027-01-25');
    assert.equal(endpoint.searchParams.get('price'), '19000');
    return Response.json({ suggestion: 'None', confidence: 50 });
  });
  const inbound = { ...outbound, departureAirport: 'AER', arrivalAirport: 'SVO' };
  const roundTrip = { ...fare, inbound, price: { ...fare.price, amount: 19000 } };
  const result: unknown[] = [];
  await forecastTickets([
    roundTrip,
    { ...roundTrip, id: 'other-airport', inbound: { ...inbound, arrivalAirport: 'VKO' } },
    { ...roundTrip, id: 'connecting', inbound: { ...inbound, stops: 1 } },
  ], { ...input, returnDate: '2027-01-25' }, 'test-key', new AbortController().signal,
  (ids) => result.push(ids));
  assert.equal(request.mock.callCount(), 1);
  assert.deepEqual(result, []);
});

test('offers for the same airline and date have separate predictions when airports or prices differ', async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (endpoint: URL) => {
    calls.push(endpoint.pathname + ':' + endpoint.searchParams.get('price'));
    return Response.json({ suggestion: 'Wait', confidence: 60 });
  });

  await forecastTickets([
    fare,
    { ...fare, id: 'alternative-departure', outbound: { ...outbound, departureAirport: 'VKO' } },
    { ...fare, id: 'alternative-arrival', outbound: { ...outbound, arrivalAirport: 'KRR' } },
    { ...fare, id: 'alternative-price', price: { ...fare.price, amount: 11000 } },
  ], input, 'test-key', new AbortController().signal, () => {});

  assert.deepEqual(calls.sort(), [
    '/api/predict/SU/SVO/AER/2027-01-18:11000',
    '/api/predict/SU/SVO/AER/2027-01-18:9500',
    '/api/predict/SU/SVO/KRR/2027-01-18:9500',
    '/api/predict/SU/VKO/AER/2027-01-18:9500',
  ]);
});
