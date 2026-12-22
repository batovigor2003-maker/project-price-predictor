import { moscowDate, type PriceCheckResult } from './price-check.ts';

const validityMs = 24 * 60 * 60 * 1000;

type ForecastTiming = { fare: { departureDate: string }; refreshedAt: Date | null; sharedAt: Date | null; createdAt: Date };

export function sharedForecastTiming(saved: ForecastTiming, now = new Date()) {
  const calculatedAt = saved.refreshedAt ?? saved.createdAt;
  const validFrom = saved.refreshedAt ?? saved.sharedAt ?? saved.createdAt;
  return {
    expired: saved.fare.departureDate < moscowDate(now),
    needsRefresh: now.getTime() - validFrom.getTime() >= validityMs,
    calculatedAt: calculatedAt.toISOString(),
  };
}

export type SharedRefreshResponse =
  | { status: 'not_found' | 'expired' }
  | { status: 'ready' | 'stale'; result: PriceCheckResult; calculatedAt: string };
