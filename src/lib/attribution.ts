const fields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
export function campaign(input: unknown) {
  const result: Record<string, string> = {};
  if (input && typeof input === 'object') {
    for (const field of fields) {
      const value = Reflect.get(input, field);
      if (
        typeof value === 'string' &&
        value.trim() &&
        value.length <= 128 &&
        !/[\p{Cc}@]/u.test(value)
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
export const counter = 115542691;

export function countEvent(event: 'open' | 'purchase_direct' | 'purchase_partner') {
  void fetch('/api/statistics', {
    method: 'POST',
    body: event,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
  }).catch(() => {});
}
declare global {
  interface Window {
    ym?: (id: number, method: string, params: unknown) => void;
  }
}
export function trackGoal(
  goal:
    | 'price_submit'
    | 'price_result'
    | 'price_error'
    | 'forecast_refresh'
    | 'forecast_share'
    | 'aviasales_click',
) {
  try {
    window.ym?.(counter, 'reachGoal', goal);
  } catch {
    /* Analytics must not interrupt the form. */
  }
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
    window.ym?.(counter, 'params', { journey: { [step]: value } });
  } catch {
    /* Analytics must not interrupt the form. */
  }
}
