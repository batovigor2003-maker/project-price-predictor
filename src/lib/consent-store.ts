import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { getUsageDb } from '@/db/client';
import { analyticsConsents } from '@/db/schema';
import { consentVersion } from './consent';

export const consentCookie = 'checkbilet-consent';
export const declined = 'declined-' + consentVersion;

export function consentId(request: Request) {
  const id = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(consentCookie + '='))
    ?.slice(consentCookie.length + 1);
  return id && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) ? id : null;
}

export async function activeConsent(id: string | null) {
  if (!id) return null;
  const db = getUsageDb();
  if (!db) return null;
  const [grant] = await db
    .select({ expiresAt: analyticsConsents.expiresAt })
    .from(analyticsConsents)
    .where(
      and(
        eq(analyticsConsents.id, id),
        eq(analyticsConsents.version, consentVersion),
        isNull(analyticsConsents.revokedAt),
        gt(analyticsConsents.expiresAt, sql`now()`),
      ),
    );
  return grant ?? null;
}
