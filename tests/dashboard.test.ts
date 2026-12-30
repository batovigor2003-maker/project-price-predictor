import { expect, test, vi } from 'vitest';
import { Pool } from 'pg';
import { parseReport } from '../src/lib/metrika-report';
import { authorized } from '../src/lib/dashboard-auth';
import { loadDashboard } from '../src/lib/dashboard';
import { previousPeriod } from '../src/app/analytics/periods';
import { parseBreakdown } from '../src/lib/metrika-report';
import { parseVisibleVisits, visibleVisits } from '../src/lib/metrika-report';
import { visitFunnel, sources, monthLabel, journeyFunnel } from '../src/app/analytics/report';
import { classify } from '../src/app/analytics/traffic';

test.each([
  ['bing', '', 'Органический поиск'],
  ['instagram', '', 'Социальные сети'],
  ['youtube', '', 'Социальные сети'],
  ['gemini', '', 'ИИ-ассистенты'],
  ['blogger', '', 'Партнерский трафик'],
  ['telegram', 'newsletter', 'CRM-коммуникации'],
  ['yandex', 'cpc', 'Платная реклама'],
  ['google', 'cpc', 'Платная реклама'],
  ['yandex', 'rsya', 'Платная реклама'],
  ['vk', 'paid_social', 'Платная реклама'],
  ['search-engine', 'organic', 'Органический поиск'],
  ['vc.ru', '', 'Контент-маркетинг'],
  ['max.ru', '', 'Социальные сети'],
  ['vkvideo', '', 'Социальные сети'],
  ['telegram', 'seeding', 'Платная реклама'],
  ['agency', 'partner', 'Партнерский трафик'],
  ['external', '', 'Реферальный трафик'],
  ['perplexity.ai', '', 'ИИ-ассистенты'],
  ['unknown', '', 'Прямые заходы'],
  ['direct_visit', '', 'Прямые заходы'],
  ['newsletter', 'email', 'CRM-коммуникации'],
  ['telegram', 'share', 'Прочее'],
  ['unclassified', '', 'Прочее'],
])('classifies %s with medium %s', (source, medium, channel) => {
  expect(classify(source, medium).channel).toBe(channel);
});

test('orders channels and platforms independently of traffic and groups advertising aliases', () => {
  const entries = ['unknown', 'telegram', 'vk', 'bing', 'google', 'yandex', 'legacy'].map(
    (source, index) => ({
      source,
      openings: index + 1,
      lastOpening: '2026-12-30',
    }),
  );
  const html = sources(
    [],
    [
      ...entries,
      ...['telegram', 'vk', 'ya', 'yandex'].map((source) => ({
        source,
        medium: 'cpc',
        openings: 1,
        lastOpening: '2026-12-30',
      })),
    ],
  );
  expect([...html.matchAll(/<meter aria-label="([^"]+)"/g)].map((match) => match[1])).toEqual([
    'Органический поиск',
    'Прочее',
    'Социальные сети',
    'Платная реклама',
    'Прямые заходы',
  ]);
  const table = html.slice(html.indexOf('<table'));
  expect([...table.matchAll(/<summary>(.*?)<\/summary>/g)].map((match) => match[1])).toEqual([
    'Органический поиск',
    'Платная реклама',
    'Социальные сети',
    'Прямые заходы',
    'Прочее',
  ]);
  expect(table).toMatch(
    /Яндекс<.*Google<.*Bing<.*Яндекс Директ<.*VK Ads<.*Telegram Ads<.*VK<.*Telegram</,
  );
  expect(table.match(/Яндекс Директ/g)).toHaveLength(1);
});

test('counts tagged and untagged openings once using only Checkbilet data', () => {
  const html = sources(
    [{ utm: { utm_source: 'pikabu' }, openings: 4, checks: 0, lastOpening: '2026-12-29' }],
    [
      {
        source: 'google',
        openings: 4,
        lastOpening: '2026-12-29',
        sent: 2,
        covered: 4,
        coveredSent: 2,
      },
      { source: 'pikabu', openings: 6, lastOpening: '2026-12-29' },
      { source: 'telegram', medium: 'paid', openings: 2, lastOpening: '2026-12-29' },
      { source: 'telegram', openings: 3, lastOpening: '2026-12-29' },
      { source: 'legacy', openings: 5, lastOpening: '2026-12-28' },
    ],
  );
  expect(html.replaceAll(/ data-label="[^"]+"/g, '')).toContain(
    'Google</th><td>4</td><td>2</td><td>50 % · 4 из 4</td>',
  );
  expect(html).toContain('Контент-маркетинг</summary>');
  expect(html).toContain('Платная реклама</summary>');
  expect(html).toContain('Социальные сети</summary>');
  expect(html).toContain('Неклассифицированные источники');
  expect(html).toContain('6 · 30 %');
  expect(html).not.toContain('Проверки по UTM');
  expect(html).not.toContain('Последнее открытие');
  expect(html).toContain('<tfoot>');
  expect(html).toContain('Итого');
  expect(html).not.toMatch(/Метрика|Визиты/);
  expect(html.match(/<table/g)).toHaveLength(1);
});

test('reports recorded submissions and uses only covered openings for conversion', () => {
  const html = sources(
    [],
    [
      {
        source: 'yandex',
        medium: 'cpc',
        openings: 15,
        sent: 4,
        covered: 10,
        coveredSent: 3,
        lastOpening: '2026-12-30',
      },
      {
        source: 'unknown',
        openings: 2,
        sent: 1,
        covered: 0,
        coveredSent: 0,
        lastOpening: '2026-12-30',
      },
    ],
  );
  expect(html).toContain('30 % · 10 из 15');
  expect(html).toContain('30 % · 10 из 17');
  expect(html).toContain('data-label="С отправкой">5</td>');
  expect(html).toContain('data-label="С отправкой">1</td><td data-label="Конверсия">—');
});

test('shows only tagged checks with consent in the campaign breakdown', () => {
  const html = sources(
    [
      {
        utm: { utm_source: 'vk', utm_campaign: 'spring' },
        checks: 3,
        openings: 5,
        lastOpening: '2026-12-30',
      },
      { utm: { utm_source: 'google' }, checks: 0, openings: 7, lastOpening: '2026-12-30' },
    ],
    [{ source: 'vk', openings: 5, lastOpening: '2026-12-30' }],
  );
  expect(html).toContain('Проверки с метками');
  expect(html).toContain('vk · spring');
  expect(html).toContain('Проверки 3');
});

test('shows unique visitors separately from visits and never substitutes missing counts', () => {
  const rows = [{ name: '2026-12-30', visits: 8, submitted: 3 }];
  const html = visitFunnel('2026-12-30', 8, rows, 2, 5);
  expect(html).toContain('Уникальные посетители · 5');
  expect(html).toContain('Все визиты');
  expect(visitFunnel('2026-12-30', 8, rows, 2)).toContain('Уникальные посетители · —');
});

test('uses only tracked openings for a period spanning the funnel launch', () => {
  const events = {
    opens: 263,
    journeyOpens: 2,
    journeyStart: '2026-12-30',
    journeyStarted: 2,
    journeySubmitted: 1,
    journeyAdvice: 1,
    journeyBuy: 1,
    journeyShare: 0,
  } as Awaited<ReturnType<typeof loadDashboard>>['events'];
  const html = journeyFunnel(events);
  expect(journeyFunnel({ ...events, revisedStart: '2026-12-30' })).toContain(
    'Отправки без изменений учитываются с 30.12.2026',
  );
  expect(journeyFunnel({ ...events, journeyStarted: 0, journeyPrefilled: 1 })).toContain(
    'Отправили без изменений · 1',
  );
  expect(html).toContain('В расчёте 2 из 263 открытий');
  expect([...html.matchAll(/class="journey-label">([^<]+)/g)].map((match) => match[1])).toEqual([
    'Открытия',
    'Начало заполнения',
    'Отправки',
    'Советы',
  ]);
  expect(html).not.toContain('journey-band filled');
  expect(html).toContain('−1 · 50 %');
  expect(html).not.toContain('−0');
  expect(html).toContain('50 % от открытий в воронке');
  expect(html).toContain('100 %');
  expect(html).not.toContain('нужен период');
  expect(journeyFunnel({ ...events, journeyOpens: 0 })).not.toContain('100 %');
  expect(journeyFunnel({ ...events, journeyStarted: 3 })).toContain('Показатели этапов расходятся');
});

test('names the calendar month of the API quota', () => {
  expect(monthLabel('2026-12-30')).toBe('Декабрь 2026');
  expect(monthLabel('2027-01-01')).toBe('Январь 2027');
});

test('keeps the visible advice count separate when the visit period starts before tracking', () => {
  const activity = [{ name: '2026-12-30', visits: 81, submitted: 25 }];
  const mixed = visitFunnel('2026-12-23', 81, activity, 2);
  expect(mixed).toContain('Увидели совет с 30 декабря: 2');
  expect(mixed).not.toContain('2 · 2,47 %');
  expect(visitFunnel('2026-12-30', 81, activity, 2)).toContain('2 · 2,47 %');
});

test('does not request visible advice before tracking started', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  vi.stubEnv('METRIKA_READ_TOKEN', 'test');
  try {
    expect(await visibleVisits('2026-12-01', '2026-12-29')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

test('uses unique visits with a visible recommendation and rejects incomplete reports', () => {
  expect(parseVisibleVisits({ totals: [4], sampled: false })).toBe(4);
  expect(parseVisibleVisits({ totals: [0], sampled: false })).toBe(0);
  expect(parseVisibleVisits({ totals: [4], sampled: true })).toBeNull();
  expect(parseVisibleVisits({ totals: [3.5] })).toBeNull();
});

test('compares complete Moscow periods and skips the unfinished day', () => {
  expect(previousPeriod('2026-12-01', '2026-12-07', '2026-12-08')).toEqual({
    from: '2026-11-24',
    to: '2026-11-30',
  });
  expect(previousPeriod('2026-12-01', '2026-12-08', '2026-12-08')).toBeNull();
});

test('uses target visits instead of repeated goal reaches and rejects partial reports', () => {
  const report = { data: [{ dimensions: [{ name: 'Поиск' }], metrics: [10, 4] }], total_rows: 1 };
  expect(parseBreakdown(report)).toEqual([{ name: 'Поиск', visits: 10, submitted: 4 }]);
  expect(parseBreakdown({ ...report, total_rows: 2 })).toBeNull();
  expect(parseBreakdown({ ...report, sampled: true })).toBeNull();
});
test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'uses Moscow dates, excludes QA from demand and includes all API calls',
  async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`INSERT INTO daily_events(day,event,count) VALUES
        ('2098-01-02','open',7),('2098-01-02','open_source:google',3),
        ('2098-01-02','open_source:unknown',2)`);
      await client.query(`INSERT INTO monitor_samples(minute,healthy,cpu,ram) VALUES
        ('2098-01-01 21:00:00+00',true,90,91),
        ('2098-01-01 21:01:00+00',true,90,92),
        ('2098-01-01 21:03:00+00',true,90,93),
        ('2098-01-01 21:04:00+00',true,10,null)`);
      await client.query(`INSERT INTO price_checks(created_at,origin_code,destination_code,airline,departure_date,amount_rub,source,outcome,utm) VALUES
('2098-01-01 21:00:00+00','SVO','AER','SU','2098-01-10',9000,'cache','advice','{}'),
('2098-01-02 00:00:00+00','SVO','AER','SU','2098-01-10',9000,'check','advice','{"utm_source":"qa","utm_campaign":"analytics"}'),
('2098-01-02 21:00:00+00','SVO','AER','SU','2098-01-10',9000,'check','advice','{}')`);
      await client.query(
        "INSERT INTO api_calls(created_at,provider,http_status) VALUES ('2098-01-02 00:00:00+00','airhint',200)",
      );
      await client.query(`INSERT INTO daily_utm_openings(day,utm,count) VALUES
        ('2098-01-02','{"utm_source":"dashboard-test"}',2),('2098-01-03','{"utm_source":"dashboard-test"}',3)`);
      await client.query(
        `UPDATE price_checks SET utm='{"utm_source":"dashboard-test"}' WHERE created_at='2098-01-01 21:00:00+00'`,
      );
      const data = await loadDashboard(client, '2098-01-02', '2098-01-02');
      expect(data.openings[0].sent).toBe(0);
      await client.query(`INSERT INTO daily_events(day,event,count) VALUES
        ('2098-01-02','funnel_open',7),('2098-01-02','submit_source:google',2),
        ('2098-01-02','submit_utm:{"utm_source":"dashboard-test"}',1)`);
      await client.query(`INSERT INTO daily_events(day,event,count) VALUES
        ('2098-01-03','open',4),('2098-01-03','open_source:unknown',1),
        ('2098-01-03','funnel_open',2),
        ('2098-01-03','covered_open_utm:{"utm_source":"dashboard-test"}',2),
        ('2098-01-03','submit_utm:{"utm_source":"dashboard-test"}',2),
        ('2098-01-03','covered_submit_utm:{"utm_source":"dashboard-test"}',1)`);
      const partial = await loadDashboard(client, '2098-01-02', '2098-01-03', { selected: true });
      expect(partial.utm[0]).toMatchObject({ openings: 5, sent: 3, covered: 4, coveredSent: 2 });
      expect(partial.openings.find((row) => row.source === 'dashboard-test')).toMatchObject({
        openings: 5,
        sent: 3,
        covered: 4,
        coveredSent: 2,
      });
      expect(partial.openings.find((row) => row.source === 'unknown')).toMatchObject({
        openings: 3,
        covered: 2,
        coveredSent: 0,
      });
      const tracked = await loadDashboard(client, '2098-01-02', '2098-01-02', { selected: true });
      expect(journeyFunnel(tracked.events)).not.toContain('0 · 0 %');
      await client.query(`INSERT INTO daily_events(day,event,count) VALUES
        ('2098-01-02','journey_open',7),('2098-01-02','journey_start',5),
        ('2098-01-02','journey_submit',4),('2098-01-02','journey_advice',3),
        ('2098-01-02','journey_buy',2),('2098-01-02','journey_share',2)`);
      const current = await loadDashboard(client, '2098-01-02', '2098-01-02');
      const funnel = journeyFunnel(current.events);
      expect(funnel).toContain('42,86 %');
      expect(funnel).toContain('−2 · 28,57 %');
      expect(funnel).toContain('66,67 %');
      expect(funnel).toContain('28,57 % от открытий в воронке');
      expect(funnel).not.toContain('Потеряно на этапе');
      expect(funnel).not.toContain('Красным показаны');
      expect(funnel).not.toContain('Оба действия могут произойти');
      expect(tracked.openings.map((r) => r.sent)).toEqual([2, 0, 1]);
      expect(tracked.utm[0].sent).toBe(1);
      expect(data.openings).toEqual([
        {
          source: 'google',
          medium: null,
          sent: 0,
          covered: 0,
          coveredSent: 0,
          openings: 3,
          lastOpening: '2098-01-02',
        },
        {
          source: 'unknown',
          medium: null,
          sent: 0,
          covered: 0,
          coveredSent: 0,
          openings: 2,
          lastOpening: '2098-01-02',
        },
        {
          source: 'dashboard-test',
          medium: null,
          sent: 0,
          covered: 0,
          coveredSent: 0,
          openings: 2,
          lastOpening: '2098-01-02',
        },
      ]);
      expect(data.daily[0]).toMatchObject({ cpuMean: 70, ramMean: 92 });
      expect(data.technical).toMatchObject({
        cpuP95: 90,
        ramP95: 93,
        cpuRun: 2,
        ramRun: 2,
        cpuSamples: 4,
        ramSamples: 3,
      });
      expect(data.utm.filter((row) => row.utm.utm_source === 'dashboard-test')).toEqual([
        {
          utm: { utm_source: 'dashboard-test' },
          openings: 5,
          sent: 0,
          covered: 0,
          coveredSent: 0,
          checks: 0,
          lastOpening: '2098-01-03',
        },
      ]);
      const selected = await loadDashboard(client, '2098-01-02', '2098-01-02', {
        selected: true,
      });
      expect(selected.utm[0].openings).toBe(2);
      expect(data.demand).toMatchObject({ checks: 1, cached: 1 });
      expect(data.routes).toEqual([{ route: 'SVO → AER', checks: 1 }]);
      expect(data.providers).toEqual([{ provider: 'airhint', calls: 1, errors: 0, limited: 0 }]);
      expect(data.technical.p95).toBeNull();
      await client.query(
        "INSERT INTO daily_checks (day, origin_code, destination_code, source, outcome, count) VALUES ('2098-01-02','SVO','AER','check','advice',4)",
      );
      await client.query(
        "INSERT INTO daily_events(day,event,count) VALUES ('2098-01-02','purchase_partner',3),('2098-01-02','purchase_direct',1),('2098-01-02','purchase',2)",
      );
      await client.query(
        "INSERT INTO api_calls(created_at,provider,http_status,outcome,duration_ms) VALUES ('2098-01-02 00:00:00+00','travelpayouts',200,'invalid_link',100),('2098-01-02 00:00:00+00','travelpayouts',200,'success',300)",
      );
      const combined = await loadDashboard(client, '2098-01-02', '2098-01-02');
      expect(combined.events.purchases).toBe(6);
      expect(combined.aviasales).toMatchObject({
        partner: 3,
        direct: 1,
        success: 1,
        median: 200,
        p95: 290,
      });
      expect(combined.providers).toContainEqual({
        provider: 'travelpayouts',
        calls: 2,
        errors: 1,
        limited: 0,
      });
      expect(combined.demand).toMatchObject({ checks: 5, cached: 1, advice: 5, dailyTotal: 4 });
      expect(combined.routes).toEqual([{ route: 'SVO → AER', checks: 5 }]);
      expect(combined.daily).toEqual([
        expect.objectContaining({ day: '2098-01-02', checks: 5, advice: 5, opens: 7 }),
      ]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
      await pool.end();
    }
  },
);

test('requires a configured password and rejects invalid credentials', () => {
  const header = 'Basic ' + Buffer.from('owner:test-password').toString('base64');
  expect(authorized(header, undefined, undefined)).toBe(false);
  expect(authorized(header, 'owner', 'other')).toBe(false);
  expect(authorized(header, 'owner', 'test-password')).toBe(true);
  expect(authorized('Bearer token', 'owner', 'test-password')).toBe(false);
});

test('distinguishes empty reports from missing metrics', () => {
  expect(parseReport({ totals: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })).toMatchObject({
    users: 0,
    clicks: 0,
  });
  expect(parseReport({ totals: [] })).toBeNull();
  expect(parseReport({ totals: [5, 6, 3, 2, 1, 1, 2, 50, 33.33, 16.67] })).toMatchObject({
    users: 5,
    visits: 6,
    clicks: 2,
    clickConversion: 16.67,
  });
});
