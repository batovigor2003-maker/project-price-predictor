import type { PriceCheckResult } from './price-check';

export const fields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
export function campaign(input: unknown) {
  const result: Record<string, string> = {};
  if (input && typeof input === 'object') {
    for (const field of fields) {
      const value = Reflect.get(input, field);
      if (
        typeof value === 'string' &&
        value.trim() &&
        value.length <= 128 &&
        /^[\p{L}\d_.-]+$/u.test(value.trim()) &&
        !/\d{7,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(value)
      )
        result[field] = value.trim();
    }
  }
  return result;
}
export function attribution(search: string, storage: Pick<Storage, 'getItem' | 'setItem'>) {
  const key = 'checkbilet.campaign';
  const previous = storage.getItem(key);
  if (previous) return campaign(JSON.parse(previous));
  const first = campaign(Object.fromEntries(new URLSearchParams(search)));
  if (Object.keys(first).length) storage.setItem(key, JSON.stringify(first));
  return first;
}
export function currentCampaign() {
  try {
    return attribution(window.location.search, window.sessionStorage);
  } catch {
    return {};
  }
}
export function analyticsLocation(path: string, referrer: string) {
  const url =
    path.startsWith('/forecast/') || path.startsWith('/search/')
      ? 'https://app.checkbilet.ru/forecast'
      : 'https://app.checkbilet.ru/';
  const publicOrigins = [
    'https://checkbilet.ru/',
    'https://yandex.ru/',
    'https://www.yandex.ru/',
    'https://ya.ru/',
    'https://www.google.com/',
    'https://google.com/',
    'https://www.google.ru/',
    'https://google.ru/',
  ];
  const referer =
    publicOrigins.find((origin) => referrer.startsWith(origin)) ?? 'https://app.checkbilet.ru/';
  return { url, referer };
}

export const counter = 115542691;

const sourceHosts: Record<string, string> = {
  'app.checkbilet.ru': 'internal',
  'checkbilet.ru': 'landing',
  'google.com': 'google',
  'google.ru': 'google',
  'yandex.ru': 'yandex',
  'ya.ru': 'yandex',
  'pikabu.ru': 'pikabu',
  'dzen.ru': 'dzen',
  'vc.ru': 'vc.ru',
  't.me': 'telegram',
  'telegram.org': 'telegram',
  'vk.com': 'vk',
  'vk.ru': 'vk',
  'bing.com': 'bing',
  'habr.com': 'habr',
  'max.ru': 'max',
  'youtube.com': 'youtube',
  'youtu.be': 'youtube',
  'vkvideo.ru': 'vkvideo',
  'rutube.ru': 'rutube',
  'chatgpt.com': 'chatgpt',
  'chat.openai.com': 'chatgpt',
  'perplexity.ai': 'perplexity',
  'alice.yandex.ru': 'alice',
  'chat.deepseek.com': 'deepseek',
  'deepseek.com': 'deepseek',
};
export function openingSource(referrer: string, pathname = '') {
  if (pathname.startsWith('/forecast/')) return 'shared_forecast';
  if (!referrer) return 'unknown';
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, '');
    return Object.hasOwn(sourceHosts, host) ? sourceHosts[host] : 'external';
  } catch {
    return 'unknown';
  }
}

export function openingCategory(source: unknown) {
  return typeof source === 'string' &&
    (Object.values(sourceHosts).includes(source) ||
      source === 'external' ||
      source === 'shared_forecast')
    ? source
    : 'unknown';
}

function sendStatistic(body: string) {
  return fetch('/api/statistics', {
    method: 'POST',
    body,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
  }).catch(() => null);
}

type JourneyStage = 'start' | 'submit' | 'advice' | 'buy' | 'share';
let journey: ((stage: JourneyStage) => void) | undefined;

export function countEvent(event: 'open' | 'purchase_direct' | 'purchase_partner') {
  if (event !== 'open') {
    void sendStatistic(event);
    return;
  }
  const tags = campaign(Object.fromEntries(new URLSearchParams(location.search)));
  const source = openingSource(document.referrer, location.pathname);
  const opening = sendStatistic(JSON.stringify({ ...tags, source, funnel: true, journey: true }));
  const reached = new Set<JourneyStage>();
  journey = (stage) => {
    if (reached.has(stage)) return;
    if (stage === 'advice' && (!reached.has('submit') || !reached.has('start'))) return;
    if (stage === 'start' && reached.has('submit')) return;
    if ((stage === 'buy' || stage === 'share') && !reached.has('advice')) return;
    const started = reached.has('start');
    reached.add(stage);
    void opening.then((response) => {
      const day = response?.headers.get('x-opening-day');
      if (!response?.ok || !day) return;
      const body =
        stage === 'submit'
          ? { ...tags, source, event: stage, day, ...(started ? { journey: true } : {}) }
          : { event: stage, day };
      return sendStatistic(JSON.stringify(body));
    });
  };
}

export function countJourneyStage(stage: JourneyStage) {
  journey?.(stage);
}

export function countSubmission() {
  countJourneyStage('submit');
}

declare global {
  interface Window {
    ym?: (
      id: number,
      method: string,
      params: unknown,
      options?: { referer: string; title: string },
    ) => void;
  }
}
let analyticsCheck: (() => Promise<boolean>) | undefined;

export function setAnalyticsCheck(check: (() => Promise<boolean>) | undefined) {
  analyticsCheck = check;
}

function sendAnalytics(method: string, params: unknown) {
  const send = window.ym;
  if (!send) return;
  const check = analyticsCheck;
  if (!check) {
    send(counter, method, params);
    return;
  }
  void check()
    .then((allowed) => {
      if (allowed && analyticsCheck === check && window.ym === send) send(counter, method, params);
    })
    .catch(() => undefined);
}

export function trackGoal(
  goal:
    | 'price_submit'
    | 'price_result'
    | 'forecast_success'
    | 'price_error'
    | 'forecast_refresh'
    | 'forecast_share'
    | 'aviasales_click',
) {
  try {
    sendAnalytics('reachGoal', goal);
  } catch {
    /* Analytics must not interrupt the form. */
  }
}

export function observeVisibleAdvice(heading: HTMLHeadingElement, report: () => void) {
  let sent = false;
  let visible = false;
  let stopped = false;
  const check = () => {
    if (stopped || sent || !visible || document.hidden) return;
    const card = heading.closest('.price-forecast-card');
    if (!card || getComputedStyle(card).opacity === '0') return;
    sent = true;
    report();
    observer.disconnect();
  };
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio > 0;
    check();
  });
  observer.observe(heading);
  document.addEventListener('visibilitychange', check);
  const card = heading.closest('.price-forecast-card');
  card?.addEventListener('animationend', check);
  return () => {
    stopped = true;
    observer.disconnect();
    document.removeEventListener('visibilitychange', check);
    card?.removeEventListener('animationend', check);
  };
}
export function trackVisibleAdvice() {
  try {
    sendAnalytics('params', { advice_visible: 'yes' });
  } catch {
    /* Analytics must not interrupt the form. */
  }
}

export function trackPriceResult(forecast: PriceCheckResult['forecast']) {
  trackGoal('price_result');
  if (forecast) trackGoal('forecast_success');
}

export function trackStep(
  step:
    | 'entry'
    | 'shared_view'
    | 'restore'
    | 'return_to_form'
    | 'featured_route'
    | 'validation_error'
    | 'advice'
    | 'share_link_missing'
    | 'request_error'
    | 'field'
    | 'dates'
    | 'form_start'
    | 'request_cancelled'
    | 'captcha'
    | 'share'
    | 'refresh'
    | 'suggestions',
  value = 'yes',
) {
  try {
    sendAnalytics('params', { journey: { [step]: value } });
  } catch {
    /* Analytics must not interrupt the form. */
  }
}
