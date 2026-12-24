import { randomInt } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { expect, test, vi } from 'vitest';
import { getDb } from '@/db/client';
import { clientHash, reserveAirHint } from '@/lib/api-usage';

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'daily reservations survive reload and serialize the last slot',
  async () => {
    const ip = '2001:db8::' + randomInt(65536).toString(16);
    for (let i = 0; i < 19; i++) expect(await reserveAirHint(ip)).toBe(true);
    const results = await Promise.all([reserveAirHint(ip), reserveAirHint(ip)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    vi.resetModules();
    const fresh = await import('@/lib/api-usage');
    expect(await fresh.reserveAirHint(ip)).toBe(false);
    expect(await fresh.reserveAirHint(ip.replace('db8', 'db9'))).toBe(true);
    await getDb()!.execute(
      sql`update airhint_usage set day=day-1 where client=${fresh.clientHash(ip)}`,
    );
    expect(await fresh.reserveAirHint(ip)).toBe(true);
  },
);
test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'a denied viewer cannot block another IP and rollback preserves a reservation',
  async () => {
    const { refreshSharedForecast, saveSharedForecast } = await import('@/lib/shared-forecasts');
    const { sharedForecasts } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const { clientHash } = await import('@/lib/api-usage');
    const ip = '2001:db8::' + randomInt(65536).toString(16);
    const other = ip.replace('db8', 'db9');
    const fare = {
      originCode: 'SVO',
      destinationCode: 'AER',
      airline: 'SU',
      departureDate: '2099-01-01',
      returnDate: null,
      amount: 9500,
    };
    const original = { forecast: null };
    const id = await saveSharedForecast(fare, original);
    const db = getDb()!;
    await db
      .update(sharedForecasts)
      .set({ createdAt: new Date(0) })
      .where(eq(sharedForecasts.id, id!));
    for (let i = 0; i < 20; i++) await reserveAirHint(ip);
    vi.stubEnv('AIRHINT_API_KEY', 'test-key');
    const request = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json({ suggestion: 'Buy', confidence: 31 }));
    try {
      const [denied, allowed] = await Promise.all([
        refreshSharedForecast(id!, ip),
        refreshSharedForecast(id!, other),
      ]);
      expect(denied).toMatchObject({ status: 'stale', result: original });
      expect(allowed.status).toBe('ready');
      expect(request).toHaveBeenCalledTimes(1);
      await db
        .update(sharedForecasts)
        .set({ refreshedAt: new Date(0) })
        .where(eq(sharedForecasts.id, id!));
      const dbModule = await import('@/db/client');
      const rollbackDb = dbModule.getDb()!;
      const transaction = rollbackDb.transaction.bind(rollbackDb);
      vi.spyOn(dbModule, 'getDb').mockReturnValue(rollbackDb);
      vi.spyOn(rollbackDb, 'transaction').mockImplementation(async (callback) =>
        transaction(async (tx) => {
          await callback(tx);
          tx.rollback();
        }),
      );
      await expect(refreshSharedForecast(id!, other)).rejects.toThrow();
      const result = await db.execute(
        sql`select attempts from airhint_usage where client=${clientHash(other)}`,
      );
      expect(result.rows[0].attempts).toBe(2);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  },
);
test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'records monthly thresholds and provider limits once per period',
  async () => {
    const { recordApiUsage } = await import('@/lib/api-usage');
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = getDb()!;
    try {
      const year = randomInt(3000, 9000);
      for (const period of [year + '-01-01', year + '-02-01']) {
        await db.execute(
          sql`insert into api_usage (provider,period,kind,total) values ('smartcaptcha',${period},'ok',7999) on conflict (provider,period,kind) do update set total=7999`,
        );
        await Promise.all([
          recordApiUsage('smartcaptcha', 'ok', period),
          recordApiUsage('smartcaptcha', 'ok', period),
        ]);
        await db.execute(sql`update api_usage set total=9999 where period=${period} and kind='ok'`);
        await recordApiUsage('smartcaptcha', 'ok', period);
        await recordApiUsage('smartcaptcha', 'ok', period);
        for (const provider of ['airhint', 'smartcaptcha'] as const) {
          await recordApiUsage(provider, '429', period);
          await recordApiUsage(provider, '429', period);
        }
      }
      expect(log).toHaveBeenCalledTimes(8);
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/token|key|192\.0/);
    } finally {
      log.mockRestore();
    }
  },
);

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'the last available slot and the blocked attempt produce different events',
  async () => {
    const ip = '2001:db8:1::' + randomInt(65536).toString(16);
    const client = clientHash(ip).slice(0, 8);
    vi.stubEnv('MONITOR_URL', 'http://monitor:3101');
    const request = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
    try {
      for (let i = 0; i < 19; i++) await reserveAirHint(ip);
      expect(request).not.toHaveBeenCalled();
      await Promise.all([reserveAirHint(ip), reserveAirHint(ip)]);
      const events = request.mock.calls.map(([, options]) => JSON.parse(String(options?.body)));
      expect(events).toHaveLength(2);
      expect(events).toContainEqual({ type: 'daily', client });
      expect(events).toContainEqual({ type: 'blocked', client });
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  },
);
