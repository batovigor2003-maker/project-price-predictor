import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { getUsageDb } from '@/db/client';
import { analyticsConsents } from '@/db/schema';
import { consentDays, consentVersion, settingsVersion, permissions } from '@/lib/consent';
import { activeConsent, consentCookie, consentId, declined } from '@/lib/consent-store';

function state(value: string | undefined, grant: ReturnType<typeof permissions>) {
  const analyticsUntil = grant?.analyticsUntil ?? null;
  const adsUntil = grant?.adsUntil ?? null;
  const expiresAt =
    analyticsUntil && adsUntil
      ? new Date(Math.min(+analyticsUntil, +adsUntil))
      : (analyticsUntil ?? adsUntil);
  return {
    choice:
      analyticsUntil && adsUntil && !grant?.separate
        ? 'accepted'
        : grant || value === declined
          ? 'declined'
          : null,
    analyticsUntil,
    adsUntil,
    expiresAt,
    revision: createHash('sha256')
      .update(JSON.stringify([value, analyticsUntil, adsUntil]))
      .digest('hex'),
  };
}

function response(value: string | undefined, grant: ReturnType<typeof permissions>) {
  return NextResponse.json(state(value, grant), {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function GET(request: NextRequest) {
  return response(
    request.cookies.get(consentCookie)?.value,
    await activeConsent(consentId(request)),
  );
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
  const settings = typeof body?.analytics === 'boolean' && choice === undefined;
  if (
    settings
      ? body.version !== settingsVersion || typeof body.revision !== 'string'
      : (choice !== 'declined' && choice !== 'accepted') ||
        (choice === 'accepted' && body.version !== consentVersion)
  )
    return new Response(null, { status: 400 });

  const db = getUsageDb();
  const id = consentId(request);
  const previous = request.cookies.get(consentCookie)?.value;
  if (!db && (id || choice === 'accepted' || body.analytics))
    return new Response(null, { status: 503 });
  const deadline = new Date(Date.now() + consentDays * 86400000);
  const update = await db?.transaction(async (tx) => {
    const [row] = id
      ? await tx.select().from(analyticsConsents).where(eq(analyticsConsents.id, id)).for('update')
      : [];
    const grant = row ? permissions(row) : null;
    const current = state(previous, grant);
    if (
      (row?.revokedAt && body.revision === undefined && choice !== 'declined') ||
      (body.revision !== undefined && body.revision !== current.revision) ||
      (choice === 'accepted' &&
        grant &&
        row?.version === settingsVersion &&
        body.revision === undefined)
    )
      return null;
    if (settings && current.choice !== null && body.analytics === Boolean(grant?.analyticsUntil))
      return { value: previous, grant };
    if (row && !row.revokedAt)
      await tx
        .update(analyticsConsents)
        .set({ revokedAt: sql`now()` })
        .where(eq(analyticsConsents.id, row.id));
    const analyticsUntil = choice === 'accepted' || body.analytics ? deadline : null;
    const adsUntil = settings ? current.adsUntil : choice === 'accepted' ? deadline : null;
    if (!analyticsUntil && !adsUntil) return { value: declined, grant: null, expiresAt: deadline };
    const expiresAt = new Date(Math.max(Number(analyticsUntil), Number(adsUntil)));
    const [created] = await tx
      .insert(analyticsConsents)
      .values({
        version: settings ? settingsVersion : consentVersion,
        expiresAt,
        analyticsUntil,
        adsUntil,
      })
      .returning({ id: analyticsConsents.id });
    return {
      value: created.id,
      grant: settings ? { analyticsUntil, adsUntil, separate: true } : { analyticsUntil, adsUntil },
      expiresAt,
    };
  });
  if (update === null) return new Response(null, { status: 409 });
  const result = response(update?.value ?? declined, update?.grant ?? null);
  if (update && !update.expiresAt) return result;
  result.cookies.set(consentCookie, update?.value ?? declined, {
    expires: update?.expiresAt ?? deadline,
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
