import { enabled, searchCode } from './white-label';
export function initialTab(
  mode: string,
  flag: string | undefined,
  restore: boolean,
): 'search' | 'check' {
  return enabled(mode, flag) && !restore ? 'search' : 'check';
}

import type { TicketInput } from './demo-data';
export function prepareSearch(input: TicketInput, today: string) {
  try {
    return searchCode(input, today);
  } catch {
    return null;
  }
}

export function widgetUrl(code: string) {
  return '/flight-widget?flightSearch=' + encodeURIComponent(code);
}

import { localAirportOptions } from './airport-options';
export function resultsPath(code: string) {
  return '/flights/white-label?flightSearch=' + encodeURIComponent(code);
}
export function editPath(code: string) {
  return '/?edit=' + encodeURIComponent(code);
}
export function searchAirport(code: string) {
  return (
    localAirportOptions(code).find((option) => option.code === code) ?? {
      code,
      label: code,
      detail: code,
    }
  );
}

import type { PriceCheckResponse } from './price-check';
export function forecastSharePath(result?: PriceCheckResponse) {
  return result?.forecast && result.sharePath?.match(/^\/forecast\/[a-f0-9-]{36}$/i)
    ? result.sharePath
    : undefined;
}
