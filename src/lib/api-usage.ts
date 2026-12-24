import { createHash } from 'node:crypto';
import { reportEvent } from './report-event';
import { isIP } from 'node:net';
import { sql } from 'drizzle-orm';
import { getUsageDb } from '@/db/client';
import { airhintUsage, apiUsage, apiAlerts, reportDays } from '@/db/schema';

export function clientHash(ip: string) {
  const address = isIP(ip) === 6 ? new URL('http://[' + ip + ']').hostname : ip;
  return createHash('sha256').update(address).digest('hex');
}

export async function reserveAirHint(ip: string | null) {
  if (!ip || !isIP(ip)) return false;
  const db = getUsageDb();
  if (!db) return false;
  const client = clientHash(ip);
  const result = await db
    .insert(airhintUsage)
    .values({
      client,
      day: sql`(clock_timestamp() at time zone 'Europe/Moscow')::date`,
      attempts: 1,
    })
    .onConflictDoUpdate({
      target: [airhintUsage.client, airhintUsage.day],
      set: { attempts: sql`${airhintUsage.attempts}+1` },
      setWhere: sql`${airhintUsage.attempts}<20`,
    })
    .returning({ attempts: airhintUsage.attempts });
  const attempts = result[0]?.attempts;
  if (attempts === 20) reportEvent({ type: 'daily', client: client.slice(0, 8) });
  if (!attempts) reportEvent({ type: 'blocked', client: client.slice(0, 8) });
  return result.length === 1;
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
