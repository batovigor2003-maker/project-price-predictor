import { sql } from 'drizzle-orm';
import { getUsageDb } from '@/db/client';
import { dailyEvents } from '@/db/schema';

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') !== 'same-origin')
    return new Response(null, { status: 403 });
  const event = await request.text();
  if (event !== 'open' && event !== 'purchase') return new Response(null, { status: 400 });
  const db = getUsageDb();
  if (!db) return new Response(null, { status: 503 });
  await db
    .insert(dailyEvents)
    .values({
      day: sql`(now() AT TIME ZONE 'Europe/Moscow')::date`,
      event,
      count: 1,
    })
    .onConflictDoUpdate({
      target: [dailyEvents.day, dailyEvents.event],
      set: { count: sql`${dailyEvents.count} + 1` },
    });
  return new Response(null, { status: 204 });
}
