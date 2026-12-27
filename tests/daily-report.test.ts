import { expect, test, vi } from 'vitest';
import { reportCutoff, formatReport, hostUsage, trackRequest } from '../src/lib/daily-report';

test('Moscow cutoffs include the previous day only from 09:00 local time', () => {
  expect(reportCutoff(new Date('2026-12-31T05:59:59Z'))).toBe('2026-12-29');
  expect(reportCutoff(new Date('2026-12-31T06:00:00Z'))).toBe('2026-12-30');
  expect(reportCutoff(new Date('2027-01-01T06:00:00Z'))).toBe('2026-12-31');
  expect(reportCutoff(new Date('2027-01-01T00:00:00Z'))).toBe('2026-12-30');
});

test('missing samples and empty traffic are not treated as healthy or fast', () => {
  const report = formatReport('2026-12-24', {
    checks: 0,
    failures: 0,
    cpuMean: null,
    cpuPeak: null,
    ramMean: null,
    ramPeak: null,
    disk: null,
    prices: 0,
    refreshes: 0,
    p95: null,
    errors: 0,
    blocked: 0,
    attempts: 0,
    limited: 0,
    captcha: 0,
    airhint429: 0,
    captcha429: 0,
  });
  expect(report).toContain('пропущено 1440');
  expect(report).toContain('нет данных');
  expect(report).not.toContain('100%');
  expect(report).not.toContain('NaN');
});

test('a report shows failures, gaps and measured values separately', () => {
  const report = formatReport('2026-12-24', {
    checks: 1430,
    failures: 2,
    cpuMean: 12.5,
    cpuPeak: 71,
    ramMean: 52,
    ramPeak: 63,
    disk: 8.5,
    prices: 130,
    refreshes: 20,
    p95: 1200,
    errors: 3,
    blocked: 9,
    attempts: 80,
    limited: 2,
    captcha: 4,
    airhint429: 1,
    captcha429: 2,
  });
  expect(report).toContain('24.12.2026');
  expect(report).toContain('1428');
  expect(report).toContain('пропущено 10');
  expect(report).toContain('1200 мс');
  expect(report).toContain('8.5');
  expect(report).toContain('71%');
});

test('CPU usage uses counter differences, memory uses available pages', () => {
  expect(
    hostUsage('cpu 10 0 10 80 0', 'cpu 35 0 25 130 10', 'MemTotal: 1000 kB\nMemAvailable: 600 kB'),
  ).toEqual({ cpu: 40, ram: 40 });
  expect(hostUsage('', 'cpu 35 0 25 130 10', '').cpu).toBeNull();
});

test('request tracking preserves the response and sends no ticket or IP data', async () => {
  vi.stubEnv('MONITOR_URL', 'http://monitor:3101');
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(null, { status: 204 }));
  try {
    const response = new Response('private', { status: 429 });
    expect(await trackRequest('price', async () => response)).toBe(response);
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      type: 'request',
      route: 'price',
      status: 429,
      duration: expect.any(Number),
    });
  } finally {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  }
});

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'the scheduler reports once across restarts, recovers missed days and retries failed sends',
  async () => {
    const { Pool } = await import('pg');
    const { sendDueReports, recordSample, recordRequest, loadReport } =
      await import('../src/lib/daily-report-store');
    const schema = 'report_test_' + crypto.randomUUID().replaceAll('-', '');
    const admin = new Pool({ connectionString: process.env.DATABASE_URL });
    await admin.query('CREATE SCHEMA ' + schema);
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      options: '-c search_path=' + schema,
    });
    for (const table of [
      'monitor_samples',
      'monitor_requests',
      'report_days',
      'api_usage',
      'airhint_usage',
    ]) {
      await pool.query('CREATE TABLE ' + table + ' (LIKE public.' + table + ' INCLUDING ALL)');
    }
    const send = vi.fn().mockResolvedValue(undefined);
    try {
      await recordSample(pool, new Date('2026-12-30T21:00:00Z'), true, {
        cpu: 20,
        ram: 50,
        disk: 8,
      });
      await recordSample(pool, new Date('2026-12-30T21:00:10Z'), false, {
        cpu: 70,
        ram: 90,
        disk: 8,
      });
      await recordRequest(
        pool,
        { type: 'request', route: 'price', status: 429, duration: 300 },
        new Date('2026-12-31T20:59:59Z'),
      );
      await recordRequest(
        pool,
        { type: 'request', route: 'refresh', status: 503, duration: 800 },
        new Date('2026-12-31T21:00:00Z'),
      );
      await pool.query(
        "INSERT INTO report_days (day, captcha, captcha_429) VALUES ('2026-12-31', 23, 3)",
      );
      await pool.query(
        "INSERT INTO airhint_usage (client, day, attempts) VALUES ('example', '2026-12-31', 20)",
      );
      await pool.query(
        "INSERT INTO api_usage (provider, period, kind, total) VALUES ('airhint','2026-12-31','429',2)",
      );
      expect(await loadReport(pool, '2027-01-01')).toContain('800 мс');
      await sendDueReports(pool, new Date('2027-01-01T05:59:59Z'), send);
      expect(send).not.toHaveBeenCalled();
      const due = new Date('2027-01-01T06:00:00Z');
      await Promise.all([sendDueReports(pool, due, send), sendDueReports(pool, due, send)]);
      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0][0]).toContain('пропущено 1439');
      expect(send.mock.calls[0][0]).toContain('300 мс');
      expect(send.mock.calls[0][0]).toContain('успешных проверок 23, ответов 429 · 3');
      expect(send.mock.calls[0][0]).toContain('попыток 20, клиентов у лимита 1, ответов 429 · 2');
      expect(send.mock.calls[0][0]).toContain('блокировки 429 · 1');
      expect(send.mock.calls[0][0]).toContain('Ответы 5xx · 0');
      const restart = new Date('2027-01-03T08:00:00Z');
      const fail = vi.fn().mockRejectedValue(new Error('MAX unavailable'));
      await expect(sendDueReports(pool, restart, fail)).rejects.toThrow('MAX unavailable');
      await sendDueReports(pool, restart, send);
      expect(send).toHaveBeenCalledTimes(3);
      expect(send.mock.calls[1][0]).toContain('800 мс');
      expect(send.mock.calls[1][0]).toContain('Ответы 5xx · 1');
      expect(send.mock.calls[2][0]).toContain('пропущено 1440');
    } finally {
      await pool.end();
      await admin.end();
    }
  },
);

test('AirHint alerts use the Moscow month and report only reached thresholds', async () => {
  const { sendAirHintAlerts } = await import('../src/lib/daily-report-store');
  const query = vi.fn().mockResolvedValue({ rows: [{ total: 4500 }], rowCount: 1 });
  const pool = {
    connect: async () => ({ query, release: vi.fn() }),
  } as unknown as import('pg').Pool;
  const send = vi.fn();
  await sendAirHintAlerts(pool, new Date('2026-12-31T21:00:00Z'), send);
  expect(query.mock.calls[0][1]).toEqual(['2027-01-01']);
  expect(send.mock.calls.map(([text]) => text)).toEqual([
    'Чекбилет. AirHint за январь 2027: достигнут порог 4 000. Использовано 4 500 из 5 000, осталось 500.',
    'Чекбилет. AirHint за январь 2027: достигнут порог 4 500. Использовано 4 500 из 5 000, осталось 500.',
  ]);
});

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'monthly AirHint alerts survive restarts, retry failed deliveries and reset at Moscow midnight',
  async () => {
    const { Pool } = await import('pg');
    const { sendAirHintAlerts } = await import('../src/lib/daily-report-store');
    const schema = 'alerts_test_' + crypto.randomUUID().replaceAll('-', '');
    const admin = new Pool({ connectionString: process.env.DATABASE_URL });
    await admin.query('CREATE SCHEMA ' + schema);
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      options: '-c search_path=' + schema,
    });
    const send = vi.fn().mockResolvedValue(undefined);
    const now = new Date('2027-01-31T20:59:59Z');
    try {
      await pool.query('CREATE TABLE api_calls (LIKE public.api_calls INCLUDING ALL)');
      await pool.query('CREATE TABLE api_alerts (LIKE public.api_alerts INCLUDING ALL)');
      await pool.query(`
        INSERT INTO api_calls (provider, created_at, http_status)
        SELECT 'airhint', '2026-12-31 21:00:00+00'::timestamptz, NULL FROM generate_series(1, 3999)
        UNION ALL SELECT 'airhint', '2026-12-31 20:59:59+00', 200
        UNION ALL SELECT 'smartcaptcha', '2027-01-01 00:00:00+00', 200
      `);
      await sendAirHintAlerts(pool, now, send);
      expect(send).not.toHaveBeenCalled();
      await pool.query(
        "INSERT INTO api_calls (provider, created_at, http_status) VALUES ('airhint','2027-01-01',429)",
      );
      await Promise.all([sendAirHintAlerts(pool, now, send), sendAirHintAlerts(pool, now, send)]);
      expect(send).toHaveBeenCalledTimes(1);
      await pool.query(`
        INSERT INTO api_calls (provider, created_at)
        SELECT 'airhint', '2027-01-02' FROM generate_series(1, 800)
      `);
      send.mockRejectedValueOnce(new Error('MAX unavailable'));
      await expect(sendAirHintAlerts(pool, now, send)).rejects.toThrow('MAX unavailable');
      await sendAirHintAlerts(pool, now, send);
      await sendAirHintAlerts(pool, now, send);
      expect(send).toHaveBeenCalledTimes(4);
      expect(send.mock.calls[2][0]).toContain('порог 4 500');
      expect(send.mock.calls[3][0]).toContain('порог 4 800');
      expect(send.mock.calls[3][0]).toContain('осталось 200');
      const nextMonth = new Date('2027-01-31T21:00:00Z');
      await sendAirHintAlerts(pool, nextMonth, send);
      expect(send).toHaveBeenCalledTimes(4);
      await pool.query(`
        INSERT INTO api_calls (provider, created_at)
        SELECT 'airhint', '2027-01-31 21:00:00+00' FROM generate_series(1, 4000)
      `);
      await sendAirHintAlerts(pool, nextMonth, send);
      expect(send).toHaveBeenCalledTimes(5);
      expect(send.mock.calls[4][0]).toContain('февраль 2027');
    } finally {
      await pool.end();
      await admin.end();
    }
  },
);
