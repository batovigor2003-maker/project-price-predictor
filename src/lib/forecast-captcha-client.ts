import { captchaConsentVersion } from './captcha-consent';
import { currentCampaign, isTestOpening, trackStep } from './attribution';
import type { PriceCheckRequest, PriceCheckResponse } from './price-check';
import { forecastRateLimitNotice, isForecastRateLimited } from './forecast-rate-limit';

type CaptchaWidget = {
  render(
    container: HTMLElement,
    options: { sitekey: string; invisible: true; callback: (token: string) => void },
  ): number;
  execute(id: number): void;
  destroy(id: number): void;
  subscribe(
    id: number,
    event: 'network-error' | 'javascript-error' | 'challenge-hidden',
    callback: () => void,
  ): void;
};

declare global {
  interface Window {
    smartCaptcha?: CaptchaWidget;
    checkbiletCaptchaLoaded?: () => void;
  }
}

let widgetLoading: Promise<CaptchaWidget> | undefined;

function loadWidget() {
  if (window.smartCaptcha) return Promise.resolve(window.smartCaptcha);
  if (!widgetLoading) {
    widgetLoading = new Promise<CaptchaWidget>((resolve, reject) => {
      const script = document.createElement('script');
      const fail = () => {
        script.remove();
        reject(new Error('SmartCaptcha failed to load'));
      };
      const timeout = window.setTimeout(fail, 10000);
      window.checkbiletCaptchaLoaded = () => {
        window.clearTimeout(timeout);
        if (window.smartCaptcha) resolve(window.smartCaptcha);
        else fail();
      };
      script.onerror = fail;
      script.src =
        'https://smartcaptcha.cloud.yandex.ru/captcha.js?render=onload&onload=checkbiletCaptchaLoaded';
      document.head.append(script);
    }).finally(() => {
      delete window.checkbiletCaptchaLoaded;
      widgetLoading = undefined;
    });
  }
  return widgetLoading;
}

async function requestCaptchaToken(sitekey: string, signal: AbortSignal) {
  const widget = await loadWidget();
  signal.throwIfAborted();
  const container = document.createElement('div');
  document.body.append(container);
  let id: number | undefined;
  let timeout: number | undefined;
  let onAbort: (() => void) | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error('SmartCaptcha verification interrupted'));
      onAbort = fail;
      signal.addEventListener('abort', fail, { once: true });
      timeout = window.setTimeout(fail, 5 * 60 * 1000);
      id = widget.render(container, { sitekey, invisible: true, callback: resolve });
      widget.subscribe(id, 'network-error', fail);
      widget.subscribe(id, 'javascript-error', fail);
      widget.subscribe(id, 'challenge-hidden', () => window.setTimeout(fail, 250));
      widget.execute(id);
    });
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort);
    window.clearTimeout(timeout);
    if (id !== undefined) widget.destroy(id);
    container.remove();
  }
}

const captchaNotice = 'Не удалось подтвердить проверку. Попробуйте ещё раз.';
const unavailableNotice = 'Не удалось получить прогноз. Попробуйте ещё раз.';
type PriceCheckOutcome = { result: PriceCheckResponse } | { notice: string; declined?: boolean };

export async function waitForForecastDisplay(start: number, signal: AbortSignal) {
  const remaining = 2000 - (performance.now() - start);
  if (remaining <= 0 || signal.aborted) return;
  await new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, remaining);
    signal.addEventListener('abort', finish, { once: true });
  });
}

export async function registerConsent(signal: AbortSignal) {
  const response = await fetch('/api/price-check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'captcha_consent',
      accepted: true,
      version: captchaConsentVersion,
    }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  });
  if (!response.ok) return null;
  const { id } = await response.json();
  return typeof id === 'string' && id ? id : null;
}

export function createPriceCheckRequester(
  verify = requestCaptchaToken,
  ask: (signal: AbortSignal) => Promise<string | null | false> = async () => null,
  track = true,
) {
  let requirement: { siteKey: string; retryAt: number; expiresAt: number } | undefined;

  return async (input: PriceCheckRequest, signal: AbortSignal): Promise<PriceCheckOutcome> => {
    const now = Date.now();
    if (requirement && now >= requirement.expiresAt) requirement = undefined;
    if (requirement && now < requirement.retryAt) {
      if (track) trackStep('request_error', 'retry_too_soon');
      return { notice: forecastRateLimitNotice };
    }
    let captchaToken: string | undefined;
    let captchaConsent: string | undefined;
    if (requirement) {
      try {
        const receipt = await ask(signal);
        if (receipt === false && !signal.aborted) {
          if (track) trackStep('captcha', 'declined');
          return { notice: 'Проверку можно повторить позже.', declined: true };
        }
        if (!receipt || signal.aborted) return { notice: 'Проверку можно повторить позже.' };
        if (Date.now() >= requirement.expiresAt) {
          requirement = undefined;
          return { notice: 'Повторите проверку цены.' };
        }
        captchaConsent = receipt;
        if (track) trackStep('captcha', 'start');
        captchaToken = await verify(requirement.siteKey, signal);
      } catch {
        if (track) trackStep('captcha', 'failed');
        return { notice: captchaNotice };
      }
      if (!captchaToken) {
        if (track) trackStep('captcha', 'empty');
        return { notice: captchaNotice };
      }
      if (track) trackStep('captcha', 'token_received');
    }

    const utm = isTestOpening()
      ? { utm_source: 'qa', utm_campaign: 'analytics' }
      : track && typeof window !== 'undefined' && window.ym
        ? currentCampaign()
        : {};
    const response = await fetch('/api/price-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...input,
        captchaToken,
        captchaConsent,
        utm: Object.keys(utm).length ? utm : undefined,
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
    });
    if (response.ok) {
      requirement = undefined;
      return { result: (await response.json()) as PriceCheckResponse };
    }
    if (response.status === 403 && !response.headers.get('content-type')) {
      return { notice: 'На этом стенде прогноз недоступен. Ссылка для отправки не создана.' };
    }
    if (response.status === 400 && track) trackStep('request_error', 'invalid');
    if (response.status === 400) return { notice: 'Проверьте аэропорты, даты и цену билета.' };
    const limited = isForecastRateLimited(response.status);
    const error = await response.json().catch(() => null);
    if (track)
      trackStep(
        'request_error',
        limited
          ? 'rate_limit'
          : error?.code === 'daily_limit'
            ? 'daily_limit'
            : error?.code === 'captcha_required'
              ? 'captcha_required'
              : error?.code === 'captcha_unavailable'
                ? 'captcha_unavailable'
                : 'unavailable',
      );
    if (error?.code === 'daily_limit') {
      requirement = undefined;
      return { notice: 'Прогноз временно недоступен' };
    }
    if (
      typeof error?.captchaSiteKey === 'string' &&
      error.captchaSiteKey &&
      (limited || error.code === 'captcha_required' || error.code === 'captcha_unavailable')
    ) {
      const receivedAt = Date.now();
      const retrySeconds = limited ? Number(response.headers.get('Retry-After')) || 5 : 0;
      requirement = {
        siteKey: error.captchaSiteKey,
        retryAt: receivedAt + retrySeconds * 1000,
        expiresAt: limited
          ? receivedAt + 15 * 60 * 1000
          : (requirement?.expiresAt ?? receivedAt + 15 * 60 * 1000),
      };
      return { notice: limited ? forecastRateLimitNotice : captchaNotice };
    }
    requirement = undefined;
    return { notice: limited ? forecastRateLimitNotice : unavailableNotice };
  };
}
