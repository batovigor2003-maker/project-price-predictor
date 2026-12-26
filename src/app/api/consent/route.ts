import { and, eq, isNull, sql } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { getUsageDb } from '@/db/client';
import { analyticsConsents } from '@/db/schema';
import { consentDays, consentVersion, type Choice } from '@/lib/consent';
import { activeConsent, consentCookie, consentId, declined } from '@/lib/consent-store';

const headers = { 'Cache-Control': 'private, no-store' };

function response(choice: Choice, expiresAt?: Date) {
  return NextResponse.json({ choice, expiresAt }, { headers });
}

export async function GET(request: NextRequest) {
  if (request.cookies.get(consentCookie)?.value === declined) return response('declined');
  const grant = await activeConsent(consentId(request));
  return grant ? response('accepted', grant.expiresAt) : response(null);
}

export async function POST(request: NextRequest) {
  if (
    request.headers.get('sec-fetch-site') !== 'same-origin' ||
    request.headers.get('content-type') !== 'application/json'
  ) {
    return new Response(null, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const choice = body?.choice;
  if (
    (choice !== 'declined' && choice !== 'accepted') ||
    (choice === 'accepted' && body.version !== consentVersion)
  ) {
    return new Response(null, { status: 400 });
  }
  const db = getUsageDb();
  const id = consentId(request);
  if (!db && (id || choice === 'accepted')) return new Response(null, { status: 503 });
  const expiresAt = new Date(Date.now() + consentDays * 86400000);
  const value = await db?.transaction(async (tx) => {
    if (id) {
      await tx
        .update(analyticsConsents)
        .set({ revokedAt: sql`now()` })
        .where(and(eq(analyticsConsents.id, id), isNull(analyticsConsents.revokedAt)));
    }
    if (choice === 'declined') return declined;
    const [grant] = await tx
      .insert(analyticsConsents)
      .values({ version: consentVersion, expiresAt })
      .returning({ id: analyticsConsents.id });
    return grant.id;
  });
  const result = response(choice, expiresAt);
  result.cookies.set(consentCookie, value ?? declined, {
    expires: expiresAt,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure:
      request.headers.get('host') === 'app.checkbilet.ru' ||
      request.headers.get('x-forwarded-proto') === 'https' ||
      request.nextUrl.protocol === 'https:',
  });
  return result;
}
