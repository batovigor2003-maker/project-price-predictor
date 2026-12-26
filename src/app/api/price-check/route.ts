import { captchaConsentVersion } from '@/lib/captcha-consent';
import { consumeCaptchaConsent, registerCaptchaConsent } from '@/lib/captcha-consent-server';
import { consentId } from '@/lib/consent-store';
import { trackRequest } from '@/lib/daily-report';
import { reportEvent } from '@/lib/report-event';
import { NextResponse } from 'next/server';
import {
  forecastRejectionHeader,
  getForecastCaptchaSiteKey,
  getForecastClient,
  hasCaptchaRequirement,
  requireForecastCaptcha,
  reportRateLimit,
  verifyForecastCaptcha,
} from '@/lib/forecast-captcha-server';
import { saveSharedForecast } from '@/lib/shared-forecasts';
import { checkFareWithCache, parseCheckedFare } from '@/lib/price-check-service';

export async function POST(request: Request) {
  return trackRequest('price', () => handleRequest(request));
}

async function handleRequest(request: Request) {
  const siteKey = getForecastCaptchaSiteKey();
  const client = getForecastClient(request.headers);
  if (request.headers.get(forecastRejectionHeader) === '1') {
    reportRateLimit(client);
    if (siteKey && client) requireForecastCaptcha(client);
    return NextResponse.json(
      { code: 'rate_limited', captchaSiteKey: client ? siteKey : undefined },
      { status: 429, headers: { 'Retry-After': '5', 'Cache-Control': 'no-store' } },
    );
  }

  const body = await request.json().catch(() => null);
  if (body?.action === 'captcha_consent') {
    if (
      request.headers.get('sec-fetch-site') !== 'same-origin' ||
      request.headers.get('content-type') !== 'application/json'
    )
      return new Response(null, { status: 403 });

    if (body?.version !== captchaConsentVersion || body?.accepted !== true)
      return new Response(null, { status: 400 });

    if (!client || !hasCaptchaRequirement(client)) return new Response(null, { status: 409 });
    const id = await registerCaptchaConsent().catch(() => null);
    if (!id) return new Response(null, { status: 503 });
    return NextResponse.json({ id }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const fare = parseCheckedFare(body);
  if (!fare) return NextResponse.json({ code: 'invalid_price_check' }, { status: 400 });
  if (siteKey && !client) return unavailable();
  if (siteKey && client) {
    const needsConsent = hasCaptchaRequirement(client) && Boolean(body?.captchaToken);
    const consent = needsConsent
      ? await consumeCaptchaConsent(body.captchaConsent).catch(() => null)
      : true;
    const verification =
      consent === null
        ? 'unavailable'
        : consent
          ? await verifyForecastCaptcha(client, body?.captchaToken, request.signal)
          : 'required';
    if (verification !== 'allowed') {
      const unavailable = verification === 'unavailable';
      if (unavailable) reportEvent({ type: 'error', status: 503 });
      return NextResponse.json(
        { code: unavailable ? 'captcha_unavailable' : 'captcha_required', captchaSiteKey: siteKey },
        { status: unavailable ? 503 : 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  }

  const result = await checkFareWithCache(
    fare,
    request.signal,
    client,
    body.utm,
    consentId(request),
  );
  if (result === 'daily_limit')
    return NextResponse.json(
      { code: result },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  if (!result) return unavailable();

  const id = result.forecast ? await saveSharedForecast(fare, result).catch(() => null) : null;
  return NextResponse.json({ ...result, ...(id ? { sharePath: `/forecast/${id}` } : {}) });
}

function unavailable() {
  reportEvent({ type: 'error', status: 503 });
  return NextResponse.json({ code: 'unavailable' }, { status: 503 });
}
