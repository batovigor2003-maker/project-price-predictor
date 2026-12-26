import { afterEach, expect, test, vi } from 'vitest';
import { travelpayoutsReport } from '../src/lib/travelpayouts-report';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const totals = {
  clicks_count: 8,
  redirects_count: 7,
  paid_actions_count: 2,
  processing_actions_count: 1,
  cancelled_actions_count: 1,
  paid_profit_rub_sum: '123.45',
  processing_profit_rub_sum: '18.50',
};

test('uses only the Aviasales program and caches the result by dates', async () => {
  vi.stubEnv('TRAVELPAYOUTS_API_TOKEN', 'test-only');
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ results: [totals] }));
  vi.stubGlobal('fetch', fetcher);
  const report = await travelpayoutsReport('2026-12-01', '2026-12-02');
  expect(report).toMatchObject({
    clicks: 8,
    redirects: 7,
    paid: 2,
    processing: 1,
    cancelled: 1,
    confirmed: 123.45,
    pending: 18.5,
  });
  const body = JSON.parse(fetcher.mock.calls[0][1].body);
  expect(body.filters).toEqual([
    { field: 'date', op: 'ge', value: '2026-12-01' },
    { field: 'date', op: 'le', value: '2026-12-02' },
    { field: 'campaign_id', op: 'eq', value: 100 },
  ]);
  expect(await travelpayoutsReport('2026-12-01', '2026-12-02')).toEqual(report);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test('distinguishes no bookings from unavailable or malformed data', async () => {
  vi.stubEnv('TRAVELPAYOUTS_API_TOKEN', '');
  expect(await travelpayoutsReport('2026-12-03', '2026-12-03')).toBeNull();
  vi.stubEnv('TRAVELPAYOUTS_API_TOKEN', 'test-only');
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({}))

    .mockResolvedValueOnce(Response.json({ results: [] }))

    .mockResolvedValueOnce(new Response(null, { status: 403 }));
  vi.stubGlobal('fetch', fetcher);
  expect(await travelpayoutsReport('2026-12-03', '2026-12-03')).toBeNull();
  expect(await travelpayoutsReport('2026-12-04', '2026-12-04')).toMatchObject({
    paid: 0,
    confirmed: 0,
  });
  expect(await travelpayoutsReport('2026-12-05', '2026-12-05')).toBeNull();
});

test('keeps redirects separate from clicks for the live response format', async () => {
  vi.stubEnv('TRAVELPAYOUTS_API_TOKEN', 'test-only');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        results: [
          {
            clicks_count: 0,
            redirects_count: 7,
            cancelled_actions_count: 0,
            paid_actions_count: 0,
            processing_actions_count: 0,
            paid_profit_rub_sum: '0.00',
            processing_profit_rub_sum: '0.00',
          },
        ],
      }),
    ),
  );
  expect(await travelpayoutsReport('2026-12-19', '2026-12-25')).toMatchObject({
    clicks: 0,
    redirects: 7,
    paid: 0,
    confirmed: 0,
    pending: 0,
  });
});
