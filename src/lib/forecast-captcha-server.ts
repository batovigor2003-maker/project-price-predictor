import { trackedFetch } from './analytics';
import { reportEvent } from './report-event';
import { clientHash, recordApiUsage } from './api-usage';
import { isIP } from 'node:net';

const requirements = new Map<string, { expiresAt: number }>();
const requirementLifetime = 15 * 60 * 1000;
const maxRequirements = 10_000;

export const forecastClientHeader = 'x_checkbilet_forecast_client';
export const forecastRejectionHeader = 'x_checkbilet_forecast_rejected';

export function getForecastCaptchaSiteKey() {
  return process.env.SMARTCAPTCHA_SERVER_KEY?.trim() && process.env.SMARTCAPTCHA_SITE_KEY?.trim();
}

export function getForecastClient(headers: Headers) {
  const address = headers.get(forecastClientHeader);
  return address && isIP(address) ? address : null;
}

export function reportRateLimit(client: string | null) {
  if (!client || !process.env.MONITOR_URL) return;
  try {
    reportEvent({ type: 'blocked', client: clientHash(client).slice(0, 8) });
  } catch {
    console.warn('AirHint limit key unavailable');
  }
}

export function requireForecastCaptcha(client: string) {
  requirements.delete(client);
  if (requirements.size >= maxRequirements) {
    const oldest = requirements.keys().next();
    if (!oldest.done) requirements.delete(oldest.value);
  }
  requirements.set(client, { expiresAt: Date.now() + requirementLifetime });
}

function activeRequirement(client: string) {
  const requirement = requirements.get(client);
  if (requirement && requirement.expiresAt <= Date.now()) {
    requirements.delete(client);
    return undefined;
  }
  return requirement;
}

export function hasCaptchaRequirement(client: string) {
  return Boolean(activeRequirement(client));
}

export async function verifyForecastCaptcha(client: string, token: unknown, signal: AbortSignal) {
  const requirement = activeRequirement(client);
  if (!requirement) return 'allowed';
  if (typeof token !== 'string' || !token.trim() || token.length > 8192) return 'required';
  const secret = process.env.SMARTCAPTCHA_SERVER_KEY?.trim();
  if (!secret) return 'unavailable';

  try {
    const response = await trackedFetch(
      'smartcaptcha',
      'https://smartcaptcha.cloud.yandex.ru/validate',
      {
        method: 'POST',
        body: new URLSearchParams({ secret, token }),
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      },
    );
    if (response.status === 429) await recordApiUsage('smartcaptcha', '429');
    if (!response.ok || signal.aborted) return 'unavailable';
    const verification = await response.json();
    if (verification?.status === 'ok') await recordApiUsage('smartcaptcha', 'ok');
    if (signal.aborted) return 'unavailable';
    const validHost =
      process.env.NODE_ENV === 'development'
        ? /^localhost(?::[0-9]{1,5})?$/.test(verification?.host)
        : verification?.host === 'app.checkbilet.ru';
    if (verification?.status !== 'ok' || !validHost) return 'required';

    const latest = activeRequirement(client);
    if (latest && latest !== requirement) return 'required';
    requirements.delete(client);
    return 'allowed';
  } catch {
    return 'unavailable';
  }
}
