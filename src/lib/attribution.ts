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
