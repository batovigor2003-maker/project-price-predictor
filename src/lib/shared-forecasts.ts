import { and, eq, isNull, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { sharedForecasts } from '@/db/schema';
import { moscowDate, type PriceCheckResult } from './price-check';
import { recordDemand } from './analytics';
import { checkFare, type CheckedFare } from './price-check-service';
import { sharedForecastTiming, type SharedRefreshResponse } from './shared-forecast-status';

const forecastId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function saveSharedForecast(fare: CheckedFare, result: PriceCheckResult) {
  const db = getDb();
  if (!db) return null;
  const [saved] = await db
    .insert(sharedForecasts)
    .values({ fare, originalResult: result, latestResult: result })
    .returning({ id: sharedForecasts.id });
  return saved.id;
}

export async function getSharedForecast(id: string) {
  const db = getDb();
  if (!db || !forecastId.test(id)) return null;
  const [saved] = await db.select().from(sharedForecasts).where(eq(sharedForecasts.id, id));
  if (!saved) return null;
  return sharedForecastTiming(saved).expired ? ('expired' as const) : saved;
}

export async function markForecastShared(id: string) {
  const db = getDb();
  if (!db || !forecastId.test(id)) return;
  await db
    .update(sharedForecasts)
    .set({ sharedAt: new Date() })
    .where(
      and(
        eq(sharedForecasts.id, id),
        isNull(sharedForecasts.sharedAt),
        sql`${sharedForecasts.fare}->>'departureDate' >= ${moscowDate()}`,
      ),
    );
}

export async function refreshSharedForecast(
  id: string,
  client: string | null,
  consent: string | null = null,
): Promise<SharedRefreshResponse> {
  const normalizedId = id.toLowerCase();
  return updateSharedForecast(normalizedId, client, consent);
}

async function updateSharedForecast(
  id: string,
  client: string | null,
  consent: string | null = null,
): Promise<SharedRefreshResponse> {
  const db = getDb();
  if (!db || !forecastId.test(id)) return { status: 'not_found' };

  return db.transaction(async (tx) => {
    const [saved] = await tx
      .select()
      .from(sharedForecasts)
      .where(eq(sharedForecasts.id, id))
      .for('update');
    if (!saved) return { status: 'not_found' };
    const { expired, needsRefresh, calculatedAt } = sharedForecastTiming(saved);
    if (expired) return { status: 'expired' };
    if (!needsRefresh) return { status: 'ready', result: saved.latestResult, calculatedAt };

    const result = await checkFare(saved.fare, AbortSignal.timeout(20_000), client);
    const refreshedAt = new Date();
    if (sharedForecastTiming(saved, refreshedAt).expired) return { status: 'expired' };
    await recordDemand(saved.fare, result, 'refresh', undefined, consent);
    if (!result || result === 'daily_limit')
      return { status: 'stale', result: saved.latestResult, calculatedAt };

    await tx
      .update(sharedForecasts)
      .set({ latestResult: result, refreshedAt })
      .where(eq(sharedForecasts.id, id));
    return { status: 'ready', result, calculatedAt: refreshedAt.toISOString() };
  });
}
