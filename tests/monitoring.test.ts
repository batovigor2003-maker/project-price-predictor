import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { createMonitor } from '../src/lib/monitoring';
import { notifyMax } from '../src/lib/max-notifications';

test('two failed health checks trigger one alert and recovery is reported once', () => {
  const send = vi.fn();
  const monitor = createMonitor(send);
  for (const ok of [false, true, false]) monitor.health(ok);
  expect(send).not.toHaveBeenCalled();
  monitor.health(false);
  monitor.health(false);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(expect.stringContaining('недоступен'));
  monitor.health(true);
  monitor.health(true);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenLastCalledWith(expect.stringContaining('восстановлена'));
});

test('one client must reach ten blocks in a rolling five minute window', () => {
  const send = vi.fn();
  const monitor = createMonitor(send);
  const client = 'ab012def';
  monitor.event({ type: 'blocked', client }, 0);
  for (let i = 0; i < 9; i++) {
    monitor.event({ type: 'blocked', client }, 300000 + i);
    monitor.event({ type: 'blocked', client: 'abcdef00' }, 300000 + i);
  }
  expect(send).not.toHaveBeenCalled();
  monitor.event({ type: 'blocked', client }, 300010);
  monitor.event({ type: 'blocked', client }, 300011);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(expect.stringContaining('10 блокировок'));
  expect(JSON.stringify(send.mock.calls)).not.toContain(client);
  monitor.event({ type: 'blocked', client: '192.0.2.1' }, 300012);
  expect(send).toHaveBeenCalledTimes(1);
});

test('application errors are reported immediately and then summarized every five minutes', () => {
  const send = vi.fn();
  const monitor = createMonitor(send);
  monitor.event({ type: 'error', status: 503 }, 1000);
  monitor.event({ type: 'error', status: 500 }, 1100);
  monitor.event({ type: 'error', status: 502 }, 1200);
  monitor.tick(300999);
  expect(send).toHaveBeenCalledTimes(1);
  monitor.tick(301000);
  expect(send).toHaveBeenLastCalledWith(expect.stringContaining('2'));
  monitor.tick(601000);
  expect(send).toHaveBeenCalledTimes(2);
  monitor.event({ type: 'error', status: 500 }, 601001);
  expect(send).toHaveBeenCalledTimes(3);
});

test('only known provider events and aggregate counts are delivered', () => {
  const send = vi.fn();
  const monitor = createMonitor(send);
  monitor.event({ type: 'daily', client: 'aabbccdd' }, 0);
  monitor.event({ type: 'daily', client: '192.0.2.1' }, 0);
  monitor.event({ type: 'provider', provider: 'airhint', kind: '429' }, 0);
  monitor.event({ type: 'provider', provider: 'smartcaptcha', kind: '8000' }, 0);
  monitor.event({ type: 'provider', provider: 'smartcaptcha', kind: '10000' }, 0);
  monitor.event({ type: 'provider', provider: 'smartcaptcha', kind: '429' }, 0);
  monitor.event({ type: 'provider', provider: 'airhint', kind: '10000' }, 0);
  expect(send).toHaveBeenCalledTimes(5);
  expect(JSON.stringify(send.mock.calls)).not.toContain('aabbccdd');
  expect(send).toHaveBeenCalledWith(expect.stringContaining('20'));
  expect(send).toHaveBeenCalledWith(expect.stringContaining('AirHint'));
  expect(send).toHaveBeenCalledWith(expect.stringContaining('SmartCaptcha'));
});

test('MAX receives only a private message and a rejected delivery hides the token', async () => {
  const post = vi.fn().mockResolvedValue({ message: {} });
  await notifyMax('secret', '123', 'тест', post);
  expect(post).toHaveBeenCalledWith('https://platform-api2.max.ru/messages?user_id=123', {
    headers: { Authorization: 'secret', 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'тест' }),
  });
  post.mockRejectedValue(new Error('secret'));
  await expect(notifyMax('secret', '123', 'тест', post)).rejects.toThrow('MAX delivery failed');
});

test('the app sends only the short identifier for a proxy rejection', async () => {
  const { POST } = await import('../src/app/api/price-check/route');
  vi.stubEnv('AIRHINT_LIMIT_KEY_DIR', mkdtempSync(join(tmpdir(), 'checkbilet-limit-')));
  vi.stubEnv('MONITOR_URL', 'http://monitor:3101');
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(null, { status: 204 }));
  try {
    const response = await POST(
      new Request('https://app.checkbilet.ru/api/price-check', {
        method: 'POST',
        headers: { x_checkbilet_forecast_client: '192.0.2.1', x_checkbilet_forecast_rejected: '1' },
      }),
    );
    expect(response.status).toBe(429);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({
      type: 'request',
      route: 'price',
      status: 429,
      duration: expect.any(Number),
    });
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      type: 'blocked',
      client: expect.stringMatching(/^[a-f0-9]{8}$/),
    });
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  }
});

test('blocked refreshes never reach the forecast service', async () => {
  const { PATCH } = await import('../src/app/api/shared-forecasts/[id]/route');
  const response = await PATCH(
    new Request('https://app.checkbilet.ru/api/shared-forecasts/test', {
      method: 'PATCH',
      headers: { x_checkbilet_forecast_client: '192.0.2.1', x_checkbilet_forecast_rejected: '1' },
    }),
    { params: Promise.resolve({ id: 'test' }) },
  );
  expect(response.status).toBe(429);
});

test('the public probe rejects redirects and unsuccessful or malformed responses', async () => {
  const { checkSite } = await import('../src/lib/monitoring');
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ status: 'ok' }))
    .mockResolvedValueOnce(Response.json({ status: 'ok' }, { status: 503 }))
    .mockResolvedValueOnce(new Response('HTML'))
    .mockRejectedValueOnce(new Error('timeout'));
  expect(await checkSite(fetch)).toBe(true);
  for (let i = 0; i < 3; i++) expect(await checkSite(fetch)).toBe(false);
  expect(fetch).toHaveBeenCalledWith(
    'https://app.checkbilet.ru/health',
    expect.objectContaining({ redirect: 'error' }),
  );
});
