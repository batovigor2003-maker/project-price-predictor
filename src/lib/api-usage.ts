import { createHash, createHmac } from 'node:crypto';
import { loadLimitKey } from './airhint-limit-key';
import { moscowDate } from './price-check';
import { reportEvent } from './report-event';
import { isIP } from 'node:net';
import { sql } from 'drizzle-orm';
import { getUsageDb } from '@/db/client';
import { apiUsage, apiAlerts, reportDays } from '@/db/schema';

function normalizedAddress(ip: string) {
  return isIP(ip) === 6 ? new URL('http://[' + ip + ']').hostname : ip;
}

export function clientHash(ip: string, now = new Date()) {
  return createHmac('sha256', loadLimitKey())
    .update(moscowDate(now) + ':' + normalizedAddress(ip))
    .digest('hex');
}

export async function reserveAirHint(ip: string | null) {
  if (!ip || !isIP(ip)) return false;
  const db = getUsageDb();
  if (!db) return false;
  const now = new Date();
  const day = moscowDate(now);
  const client = clientHash(ip, now);
  const legacy = createHash('sha256').update(normalizedAddress(ip)).digest('hex');
  const result = await db.execute<{ attempts: number }>(sql`
    INSERT INTO airhint_usage (client, day, attempts)
    SELECT ${client}, ${day}::date, prior.attempts + 1
    FROM (
      SELECT coalesce(max(attempts), 0) AS attempts FROM airhint_usage
      WHERE client = ${legacy} AND day = ${day}::date
    ) prior
    WHERE prior.attempts < 20 AND ${day}::date = (clock_timestamp() AT TIME ZONE 'Europe/Moscow')::date
    ON CONFLICT (client, day) DO UPDATE SET attempts = airhint_usage.attempts + 1
    WHERE airhint_usage.attempts < 20
    RETURNING attempts
  `);
  const attempts = result.rows[0]?.attempts;
  if (attempts === 20) reportEvent({ type: 'daily', client: client.slice(0, 8) });
  if (!attempts) reportEvent({ type: 'blocked', client: client.slice(0, 8) });
  return result.rows.length === 1;
}
export async function recordApiUsage(
  provider: 'airhint' | 'smartcaptcha',
  kind: 'ok' | '429',
  period?: string,
) {
  try {
    const db = getUsageDb();
    if (!db) throw new Error('Database unavailable');
    const now = sql`clock_timestamp() at time zone 'Europe/Moscow'`;
    const date =
      period ??
      (provider === 'airhint' ? sql`${now}::date` : sql`date_trunc('month',${now})::date`);
    const alert = await db.transaction(async (tx) => {
      const [usage] = await tx
        .insert(apiUsage)
        .values({ provider, period: date, kind, total: 1 })
        .onConflictDoUpdate({
          target: [apiUsage.provider, apiUsage.period, apiUsage.kind],
          set: { total: sql`${apiUsage.total}+1` },
        })
        .returning();
      if (provider === 'smartcaptcha') {
        const counter = kind === 'ok' ? 'captcha' : 'captcha429';
        await tx
          .insert(reportDays)
          .values({ day: period ?? sql`${now}::date`, [counter]: 1 })
          .onConflictDoUpdate({
            target: reportDays.day,
            set: { [counter]: sql`${reportDays[counter]}+1` },
          });
      }
      if (kind === '429' ? usage.total !== 1 : ![8000, 10000].includes(usage.total)) return;
      const [event] = await tx
        .insert(apiAlerts)
        .values({
          provider,
          period: usage.period,
          kind: kind === '429' ? kind : String(usage.total),
        })
        .onConflictDoNothing()
        .returning();
      return event;
    });
    if (alert) {
      console.warn('External API usage alert', alert);
      reportEvent({ type: 'provider', provider, kind: alert.kind });
    }
  } catch {
    console.warn('External API usage recording failed', provider);
  }
}
