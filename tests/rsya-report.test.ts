import { afterEach, expect, test, vi } from 'vitest';
import { rsyaReport } from '../src/lib/rsya-report';

const block = 'R-A-20742273-1';
const fields = [
  { id: 'hits' },
  { id: 'impressions' },
  { id: 'clicks' },
  { id: 'shows', title: 'Видимые показы' },
  { id: 'partner_wo_nds' },
];
const measures = { hits: 150, impressions: 100, shows: 80, clicks: 3, partner_wo_nds: 12.5 };
function report(values: object, id = block) {
  return {
    result: 'ok',
    data: {
      currencies: [{ code: 'RUB', id: '2' }],
      is_last_page: true,
      points: [{ dimensions: { complex_block_id: id }, measures: [values] }],
      totals: { '2': [values] },
    },
  };
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function setup(data: object) {
  vi.stubEnv('YAN_STATISTICS_TOKEN', 'test-token');
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json(data));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

test('requests one banner and returns period totals in rubles', async () => {
  const fetcher = setup(report(measures));
  expect(await rsyaReport('2026-12-01', '2026-12-25')).toEqual({
    requests: 150,
    shows: 100,
    visible: 80,
    clicks: 3,
    ctr: 3,
    income: 12.5,
    cpmv: 156.25,
  });
  const [url, options] = fetcher.mock.calls[0];
  const query = new URL(url).searchParams;
  expect(query.getAll('period')).toEqual(['2026-12-01', '2026-12-25']);
  expect(query.get('timezone')).toBe('Europe/Moscow');
  expect(query.get('currency')).toBe('RUB');
  expect(query.get('entity_field')).toBe('complex_block_id');
  expect(JSON.parse(query.get('filter')!)).toEqual(['complex_block_id', '=', block]);
  expect(query.getAll('field')).toEqual(fields.map(({ id }) => id));
  expect(url).not.toContain('test-token');
  expect(options.headers.Authorization).toBe('OAuth test-token');
});

test('distinguishes confirmed zero totals from incomplete or unrelated data', async () => {
  const empty = report({ hits: 0, impressions: 0, shows: 0, clicks: 0, partner_wo_nds: 0 });
  empty.data.points = [];
  setup(empty);
  expect(await rsyaReport('2026-12-19', '2026-12-25')).toEqual({
    requests: 0,
    shows: 0,
    visible: 0,
    clicks: 0,
    income: 0,
    ctr: null,
    cpmv: null,
  });
  setup({ ...empty, data: { ...empty.data, totals: { '2': [measures] } } });
  expect(await rsyaReport('2026-12-19', '2026-12-25')).toBeNull();
  setup(report({ hits: 1, impressions: 0, shows: 0, clicks: 0, partner_wo_nds: 0 }));
  expect(await rsyaReport('2026-12-25', '2026-12-25')).toMatchObject({
    income: 0,
    ctr: null,
    cpmv: null,
  });
  for (const data of [
    report(measures, 'R-A-20742273-2'),
    report({ hits: 1 }),
    { result: 'error' },
  ]) {
    setup(data);
    expect(await rsyaReport('2026-12-25', '2026-12-25')).toBeNull();
  }
});

test('skips missing tokens and isolates API failures', async () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  vi.stubEnv('YAN_STATISTICS_TOKEN', '');
  expect(await rsyaReport('2026-12-25', '2026-12-25')).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
  vi.stubEnv('YAN_STATISTICS_TOKEN', 'test-token');
  fetcher.mockResolvedValueOnce(new Response(null, { status: 403 }));
  fetcher.mockRejectedValueOnce(new DOMException('Timeout', 'TimeoutError'));
  expect(await rsyaReport('2026-12-25', '2026-12-25')).toBeNull();
  expect(await rsyaReport('2026-12-25', '2026-12-25')).toBeNull();
});
