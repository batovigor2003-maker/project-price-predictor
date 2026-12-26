import { afterEach, expect, test, vi } from 'vitest';
import { createPartnerLink, partnerUrl, searchFromQuery } from '../src/lib/partner-links';

const values = vi.fn();
vi.mock('@/db/client', () => ({ getUsageDb: () => ({ insert: () => ({ values }) }) }));

afterEach(() => {
  vi.useRealTimers();
  values.mockClear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const url = 'https://www.aviasales.ru/search/SVO1803AER1';
const partner_url = 'https://aviasales.tpx.lt/kbXy1z7X?erid=2VtzqwNm1ur';
const link = { code: 'success', url, partner_url };

test('accepts only a marked link for the requested search', () => {
  expect(partnerUrl(link, url)).toBe(partner_url);
  expect(partnerUrl({ ...link, code: 'failed' }, url)).toBeNull();
  expect(partnerUrl({ ...link, url: 'https://www.aviasales.ru/' }, url)).toBeNull();
  expect(partnerUrl({ ...link, partner_url: 'https://aviasales.tpx.lt/test' }, url)).toBeNull();
  expect(partnerUrl({ ...link, partner_url: 'https://example.org/?erid=abc' }, url)).toBeNull();
});

test('rejects arbitrary destinations and keeps both travel dates', () => {
  const query = new URLSearchParams(
    'originCode=SVO&destinationCode=AER&departureDate=2099-03-18&returnDate=2099-03-24',
  );
  expect(searchFromQuery(query)).toBe('https://www.aviasales.ru/search/SVO1803AER24031');
  query.set('destinationCode', 'example.org');
  expect(searchFromQuery(query)).toBeNull();
});

test('returns the selected search if Travelpayouts is unavailable', async () => {
  vi.stubEnv('TRAVELPAYOUTS_API_TOKEN', '');
  const { GET } = await import('../src/app/api/aviasales/route');
  const response = await GET(
    new Request(
      'https://app.checkbilet.ru/api/aviasales?originCode=SVO&destinationCode=AER&departureDate=2099-03-18',
    ),
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ url });
  expect(response.headers.get('cache-control')).toBe('no-store');
  const invalid = await GET(
    new Request('https://app.checkbilet.ru/api/aviasales?url=https://example.com'),
  );
  expect(invalid.status).toBe(400);
});

test('uses the marked destination returned by Travelpayouts', async () => {
  vi.stubEnv('TRAVELPAYOUTS_API_TOKEN', 'test-only');
  const request = vi.fn(async () => Response.json({ result: { links: [link] } }));
  vi.stubGlobal('fetch', request);
  const { GET } = await import('../src/app/api/aviasales/route');
  const response = await GET(
    new Request(
      'https://app.checkbilet.ru/api/aviasales?originCode=SVO&destinationCode=AER&departureDate=2099-03-18',
    ),
  );
  expect(await response.json()).toEqual({ url: partner_url });
  expect(request).toHaveBeenCalledOnce();
});

test('counts an unusable HTTP 200 response and a timeout separately', async () => {
  vi.stubEnv('TRAVELPAYOUTS_API_TOKEN', 'test-only');
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ result: { links: [{ code: 'failed' }] } }))
      .mockRejectedValueOnce(new DOMException('Timed out', 'TimeoutError')),
  );
  expect(await createPartnerLink(url)).toBeNull();
  expect(values).toHaveBeenLastCalledWith(
    expect.objectContaining({
      provider: 'travelpayouts',
      status: 200,
      outcome: 'invalid_link',
      durationMs: expect.any(Number),
    }),
  );
  expect(await createPartnerLink(url)).toBeNull();
  expect(values).toHaveBeenLastCalledWith(
    expect.objectContaining({ status: null, outcome: 'timeout' }),
  );
});

test('counts a local skip without issuing another request', async () => {
  vi.stubEnv('TRAVELPAYOUTS_API_TOKEN', 'test-only');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2099-01-01'));
  const request = vi.fn(async () => Response.json({ result: { links: [link] } }));
  vi.stubGlobal('fetch', request);
  for (let index = 0; index < 100; index++) await createPartnerLink(url);
  expect(await createPartnerLink(url)).toBeNull();
  expect(request).toHaveBeenCalledTimes(100);
  expect(values).toHaveBeenLastCalledWith(
    expect.objectContaining({ event: 'travelpayouts_local_limit' }),
  );
});
