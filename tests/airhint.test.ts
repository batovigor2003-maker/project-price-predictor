import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';
import { forecastTickets, predictPrice } from '../src/lib/airhint.ts';
import type { FlightLeg, ResultTicket } from '../src/lib/search-contract.ts';

vi.mock('@/lib/api-usage', () => ({
  recordApiUsage: vi.fn(),
  reserveAirHint: vi.fn(async () => true),
}));
afterEach(() => vi.restoreAllMocks());

const input = {
  originCode: 'MOW',
  destinationCode: 'AER',
  departureDate: '2027-01-18',
  returnDate: null,
  adults: 1,
  children: 0,
  infants: 0,
  cabinClass: 'economy',
};

const outbound: FlightLeg = {
  airline: { code: 'SU', name: 'Aeroflot' },
  departureAirport: 'SVO',
  arrivalAirport: 'AER',
  departureTime: '10:00',
  arrivalTime: '14:00',
  arrivalDayOffset: 0,
  durationMinutes: 240,
  stops: 0,
};

const fare: ResultTicket = {
  id: 'fare-1',
  price: { amount: 9500, currency: 'RUB', approximate: false },
  outbound,
  inbound: null,
};

test('forecast requests use actual airports and price and group identical AirHint inputs', async () => {
  const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const endpoint = new URL(String(input));
    assert.equal(endpoint.pathname, '/api/predict/SU/SVO/AER/2027-01-18');
    assert.equal(endpoint.searchParams.get('price'), '9500');
    assert.equal(endpoint.searchParams.get('currency'), 'RUB');
    return Response.json({ suggestion: 'Buy', confidence: 31 });
  });
  const result: unknown[] = [];
  await forecastTickets(
    [fare, { ...fare, id: 'fare-2' }],
    input,
    'test-key',
    new AbortController().signal,
    '192.0.2.1',
    (ids, forecast) => result.push({ ids, forecast }),
  );
  assert.equal(request.mock.calls.length, 1);
  assert.deepEqual(result, [
    { ids: ['fare-1', 'fare-2'], forecast: { suggestion: 'Buy', dropProbability: 31 } },
  ]);
});

test('round trip uses total price and return date only for matching direct return flights', async () => {
  const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const endpoint = new URL(String(input));
    assert.equal(endpoint.pathname, '/api/predict/SU/SVO/AER/2027-01-18/2027-01-25');
    assert.equal(endpoint.searchParams.get('price'), '19000');
    return Response.json({ suggestion: 'None', confidence: 50 });
  });
  const inbound = { ...outbound, departureAirport: 'AER', arrivalAirport: 'SVO' };
  const roundTrip = { ...fare, inbound, price: { ...fare.price, amount: 19000 } };
  const result: unknown[] = [];
  await forecastTickets(
    [
      roundTrip,
      { ...roundTrip, id: 'other-airport', inbound: { ...inbound, arrivalAirport: 'VKO' } },
      { ...roundTrip, id: 'connecting', inbound: { ...inbound, stops: 1 } },
    ],
    { ...input, returnDate: '2027-01-25' },
    'test-key',
    new AbortController().signal,
    '192.0.2.1',
    (ids) => result.push(ids),
  );
  assert.equal(request.mock.calls.length, 1);
  assert.deepEqual(result, []);
});

test('offers for the same airline and date have separate predictions when airports or prices differ', async () => {
  const calls: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const endpoint = new URL(String(input));
    calls.push(endpoint.pathname + ':' + endpoint.searchParams.get('price'));
    return Response.json({ suggestion: 'Wait', confidence: 60 });
  });

  await forecastTickets(
    [
      fare,
      { ...fare, id: 'alternative-departure', outbound: { ...outbound, departureAirport: 'VKO' } },
      { ...fare, id: 'alternative-arrival', outbound: { ...outbound, arrivalAirport: 'KRR' } },
      { ...fare, id: 'alternative-price', price: { ...fare.price, amount: 11000 } },
    ],
    input,
    'test-key',
    new AbortController().signal,
    '192.0.2.1',
    () => {},
  );

  assert.deepEqual(calls.sort(), [
    '/api/predict/SU/SVO/AER/2027-01-18:11000',
    '/api/predict/SU/SVO/AER/2027-01-18:9500',
    '/api/predict/SU/SVO/KRR/2027-01-18:9500',
    '/api/predict/SU/VKO/AER/2027-01-18:9500',
  ]);
});

test('price check parses only the historical boundaries, separately from advice', async () => {
  const cases = [
    {
      body: { suggestion: 'Wait', confidence: 54, price_range: [3000, 7000, 4100] },
      expected: {
        status: 'advice',
        forecast: { suggestion: 'Wait', dropProbability: 54 },
        historicalRange: { min: 3000, max: 7000 },
      },
    },
    {
      body: { suggestion: 'None', price_range: [5000, 5000, 5000] },
      expected: { status: 'no_advice', historicalRange: { min: 5000, max: 5000 } },
    },
    {
      body: { suggestion: 'Buy', confidence: 18, price_range: [7000, 3000, 9900] },
      expected: { status: 'advice', forecast: { suggestion: 'Buy', dropProbability: 18 } },
    },
    { body: { suggestion: 'None' }, expected: { status: 'no_advice' } },
  ];

  const fetch = vi.spyOn(globalThis, 'fetch');
  for (const { body, expected } of cases) {
    fetch.mockImplementationOnce(async (input) => {
      const endpoint = new URL(String(input));
      assert.equal(endpoint.searchParams.get('price'), '5000');
      assert.equal(endpoint.searchParams.get('currency'), 'RUB');
      return Response.json(body);
    });
    const result = await predictPrice(
      { ...input, airline: 'SU', amount: 5000, currency: 'RUB' },
      'test-key',
      new AbortController().signal,
      '192.0.2.1',
    );
    assert.deepEqual(result, expected);
  }
});
test('stops the forecast queue while keeping every offer', async () => {
  const { reserveAirHint } = await import('@/lib/api-usage');
  const { streamFlights } = await import('@/lib/flight-stream');
  vi.stubEnv('AIRHINT_API_KEY', 'test-key');
  const tickets = Array.from({ length: 30 }, (_, i) => ({
    ...fare,
    id: String(i),
    price: { ...fare.price, amount: 9500 + i },
  }));
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(Response.json({ suggestion: 'Wait', confidence: 45 }));
  vi.mocked(reserveAirHint).mockClear().mockResolvedValueOnce(true).mockResolvedValue(false);
  try {
    const response = streamFlights(
      { source: 'ignav', tickets },
      input,
      new AbortController().signal,
      '192.0.2.1',
    );
    const [first] = (await response.text()).split('\n');
    assert.equal(JSON.parse(first).tickets.length, 30);
    assert.equal(request.mock.calls.length, 1);
    assert.ok(vi.mocked(reserveAirHint).mock.calls.length <= 6);
  } finally {
    vi.unstubAllEnvs();
  }
});
