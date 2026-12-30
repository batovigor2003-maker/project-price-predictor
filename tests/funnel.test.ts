import { afterEach, expect, test, vi } from 'vitest';
import { segment, funnelSteps } from '../src/lib/funnel';
import { POST } from '../src/app/api/funnel/route';
import { funnelReport } from '../src/app/analytics/funnel';
import { landingSegment } from '../price-predictor-landing/src/landing-link';
import { getPool } from '../src/db/client';
import { loadDashboard } from '../src/lib/dashboard';
import { randomUUID } from 'node:crypto';

afterEach(() => vi.unstubAllEnvs());

test('only approved categories survive, private values and QA are excluded', () => {
  expect(
    landingSegment('https://app.checkbilet.ru/?utm_source=vk&utm_medium=cpc&utm_campaign=private'),
  ).toBe('vk.cpc.other');
  expect(
    landingSegment('https://app.checkbilet.ru/?utm_source=qa&utm_campaign=analytics'),
  ).toBeNull();
  expect(landingSegment('https://app.checkbilet.ru/?utm_source=vc.ru')).toBe('vc.ru.other.other');
  expect(segment({ utm_source: 'vk', utm_medium: 'cpc', utm_campaign: 'landing' })).toBe(
    'vk.cpc.landing',
  );
  expect(segment({ utm_source: 'vk', utm_medium: 'cpc', utm_campaign: 'person-abc' })).toEqual(
    'vk.cpc.other',
  );
  expect(segment({ utm_source: 'unlisted', utm_term: 'private' })).toEqual('other.other.other');
  expect(segment({ utm_source: 'qa', utm_campaign: 'analytics' })).toBeNull();
});

test('daily app stages carry no credentials and only opted-in linked stages include them', async () => {
  const { countEvent, countSubmission, setFunnelConsent } = await import('../src/lib/attribution');
  const send = vi.fn().mockResolvedValue(
    new Response(null, {
      status: 204,
      headers: {
        'x-opening-day': '2026-12-30',
        'x-funnel-enabled': '1',
      },
    }),
  );
  vi.stubGlobal('fetch', send);
  vi.stubGlobal('location', { pathname: '/', search: '?utm_source=vk&utm_campaign=personal' });
  vi.stubGlobal('document', { referrer: 'https://checkbilet.ru/' });
  try {
    setFunnelConsent(false);
    countEvent('open');
    countSubmission();
    const calls = () =>
      send.mock.calls.filter(([url]) => url === '/api/funnel').map(([, options]) => options);
    await vi.waitFor(() => expect(calls()).toHaveLength(2));
    expect(calls().map((c) => c.credentials)).toEqual(['omit', 'omit']);
    expect(calls()[0].body).toBe('{"event":"open","segment":"vk.other.other"}');
    setFunnelConsent(true);
    countEvent('open');
    countSubmission();
    await vi.waitFor(() => expect(calls()).toHaveLength(6));
    expect(calls().filter((c) => c.credentials === 'include')).toHaveLength(2);
    expect(
      calls()
        .filter((c) => c.credentials === 'include')
        .map((c) => JSON.parse(c.body).event),
    ).toEqual(['linked_open', 'linked_submit']);
    setFunnelConsent(false);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('linked paths require ordered stages and never accept duplicate counts', () => {
  const steps = funnelSteps();
  expect(steps('advice')).toBe(false);
  expect(steps('open')).toBe(true);
  expect(steps('open')).toBe(false);
  expect(steps('submit')).toBe(true);
  expect(steps('buy')).toBe(false);
  expect(steps('advice')).toBe(true);
  expect(steps('buy')).toBe(true);
  expect(steps('buy')).toBe(false);
});

test('landing intake is disabled by default and rejects unknown origins and invalid inputs', async () => {
  const post = (origin: string, body: unknown) =>
    POST(
      new Request('https://app.checkbilet.ru/api/funnel', {
        method: 'POST',
        headers: { origin, 'sec-fetch-site': 'same-site' },
        body: JSON.stringify(body),
      }),
    );
  const body = { event: 'view', segment: 'vk.cpc.other' };
  expect((await post('https://checkbilet.ru', body)).status).toBe(404);
  vi.stubEnv('ENABLE_FUNNEL', '1');
  expect((await post('https://example.com', body)).status).toBe(403);
  expect(
    (await post('https://checkbilet.ru', { ...body, segment: 'vk.cpc.person-abc' })).status,
  ).toBe(400);
  expect((await post('https://checkbilet.ru', { ...body, event: 'buy' })).status).toBe(400);
  expect((await post('https://checkbilet.ru', { ...body, id: 'private' })).status).toBe(400);
});

test('report separates the two samples and never computes a visitor conversion from unrelated counts', () => {
  const html = funnelReport([
    { mode: 'daily', segment: 'vk.cpc.other', stage: 'view', count: 10 },
    { mode: 'daily', segment: 'vk.cpc.other', stage: 'click', count: 5 },
    { mode: 'daily', segment: 'vk.cpc.other', stage: 'open', count: 6 },
    { mode: 'linked', segment: 'vk.cpc.other', stage: 'click', count: 3 },
    { mode: 'linked', segment: 'vk.cpc.other', stage: 'open', count: 2 },
  ]);
  expect(html).toContain('50 %');
  expect(html).toContain('66,67 %');
  expect(html).not.toContain('120 %');
  expect(html).not.toContain('60 %');
  expect(funnelReport([])).toContain('Нет данных');
});

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'only a landing opt-in and active app consent allow linking, and revocation stops the path',
  async () => {
    vi.stubEnv('ENABLE_FUNNEL', '1');
    const client = await getPool()!.connect();
    const grant = randomUUID();
    const category = 'vk.cpc.landing';
    const post = (event: string, cookie = '', landing = false) =>
      POST(
        new Request('https://app.checkbilet.ru/api/funnel', {
          method: 'POST',
          headers: {
            'sec-fetch-site': landing ? 'same-site' : 'same-origin',
            origin: landing ? 'https://checkbilet.ru' : 'https://app.checkbilet.ru',
            ...(cookie ? { cookie } : {}),
          },
          body: JSON.stringify({ event, segment: category }),
        }),
      );
    try {
      const { rows } = await client.query(
        "SELECT (now() AT TIME ZONE 'Europe/Moscow')::date::text AS day",
      );
      const today = rows[0].day;
      const before = await loadDashboard(client, today, today);
      const count = (data: typeof before, mode: string, stage: string) =>
        data.funnel.find(
          (row) => row.mode === mode && row.segment === category && row.stage === stage,
        )?.count ?? 0;
      expect((await post('view', '', true)).headers.get('set-cookie')).toBeNull();
      expect((await post('click', '', true)).status).toBe(204);
      expect((await post('open')).status).toBe(204);
      expect((await post('linked_open')).status).toBe(403);
      const link = await post('link', '', true);
      const key = link.headers.get('set-cookie')!.split(';')[0];
      expect((await post('linked_open', key)).status).toBe(403);
      await client.query(
        "INSERT INTO analytics_consents(id,version,expires_at) VALUES ($1,'2026-12-27',now()+interval '1 day')",
        [grant],
      );
      const cookie = key + '; checkbilet-consent=' + grant;
      expect((await post('linked_open', cookie)).status).toBe(204);
      expect((await post('linked_open', cookie)).status).toBe(409);
      expect((await post('linked_advice', cookie)).status).toBe(409);
      expect((await post('linked_submit', cookie)).status).toBe(204);
      const completed = await post('link', '', true);
      const next =
        completed.headers.get('set-cookie')!.split(';')[0] + '; checkbilet-consent=' + grant;
      for (const stage of ['open', 'submit', 'advice', 'buy']) {
        expect((await post('linked_' + stage, next)).status).toBe(204);
      }
      expect((await post('linked_buy', next)).status).toBe(403);
      await client.query('UPDATE analytics_consents SET revoked_at=now() WHERE id=$1', [grant]);
      expect((await post('linked_advice', cookie)).status).toBe(403);
      const after = await loadDashboard(client, today, today);
      expect(count(after, 'daily', 'view') - count(before, 'daily', 'view')).toBe(1);
      expect(count(after, 'linked', 'open') - count(before, 'linked', 'open')).toBe(2);
      expect(count(after, 'linked', 'submit') - count(before, 'linked', 'submit')).toBe(2);
      expect(count(after, 'linked', 'advice') - count(before, 'linked', 'advice')).toBe(1);
      expect(count(after, 'linked', 'buy') - count(before, 'linked', 'buy')).toBe(1);
    } finally {
      client.release();
    }
  },
);
