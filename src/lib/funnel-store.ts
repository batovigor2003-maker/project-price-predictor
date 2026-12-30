import { getUsageDb } from '@/db/client';
import { sql } from 'drizzle-orm';
import type { Stage } from './funnel';

export async function countFunnel(
  mode: 'daily' | 'linked',
  segment: string,
  stage: Stage | 'view' | 'click',
  day?: string,
) {
  const db = getUsageDb();
  if (!db) return false;
  const date = day ? sql`${day}::date` : sql`(now() AT TIME ZONE 'Europe/Moscow')::date`;
  const event = 'funnel:' + mode + ':' + segment + ':' + stage;
  const result = await db.execute<{ day: string }>(sql`
    INSERT INTO daily_events(day,event,count) VALUES (${date},${event},1)
    ON CONFLICT(day,event) DO UPDATE SET count=daily_events.count+1
    RETURNING day::text
  `);
  return result.rows[0].day;
}
