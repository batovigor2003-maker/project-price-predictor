import { recordDailyEvent, recordLinkRequest } from './analytics';
import { isKnownAirport } from './airport-directory';
import { aviasalesSearchUrl, isCalendarDate, moscowDate } from './price-check';

export function searchFromQuery(query: URLSearchParams) {
  const originCode = query.get('originCode') ?? '';
  const destinationCode = query.get('destinationCode') ?? '';
  const departureDate = query.get('departureDate') ?? '';
  const returnDate = query.get('returnDate');
  if (
    !isKnownAirport(originCode) ||
    !isKnownAirport(destinationCode) ||
    originCode === destinationCode ||
    !isCalendarDate(departureDate) ||
    departureDate < moscowDate() ||
    (returnDate !== null && (!isCalendarDate(returnDate) || returnDate < departureDate))
  )
    return null;
  return aviasalesSearchUrl({ originCode, destinationCode, departureDate, returnDate });
}

export function partnerUrl(
  link: { code?: string; url?: string; partner_url?: string },
  search: string,
) {
  if (link?.code !== 'success' || link.url !== search || !link.partner_url) return null;
  try {
    const url = new URL(link.partner_url);
    if (
      url.origin !== 'https://aviasales.tpx.lt' ||
      url.username ||
      url.password ||
      !url.searchParams.get('erid')
    )
      return null;
    return link.partner_url;
  } catch {
    return null;
  }
}

// Travelpayouts allows 100 requests per minute per marker.
const recentRequests: number[] = [];

export async function createPartnerLink(search: string) {
  const token = process.env.TRAVELPAYOUTS_API_TOKEN;
  if (!token) {
    await recordDailyEvent('travelpayouts_missing_token').catch(() => false);
    return null;
  }
  const now = Date.now();
  while (recentRequests.length && recentRequests[0]! <= now - 60_000) recentRequests.shift();
  if (recentRequests.length >= 100) {
    await recordDailyEvent('travelpayouts_local_limit').catch(() => false);
    return null;
  }
  recentRequests.push(now);
  const started = performance.now();
  let status: number | null = null;
  let outcome = 'network_error';
  try {
    const response = await fetch('https://api.travelpayouts.com/links/v1/create', {
      method: 'POST',
      headers: { 'X-Access-Token': token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        marker: 826927,
        trs: 621932,
        shorten: true,
        links: [{ url: search }],
      }),
      signal: AbortSignal.timeout(2000),
      cache: 'no-store',
    });
    status = response.status;
    outcome = 'http_error';
    if (!response.ok) return null;
    outcome = 'invalid_link';
    const data = await response.json();
    const url = partnerUrl(data.result?.links?.[0], search);
    if (url) outcome = 'success';
    return url;
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError'))
      outcome = 'timeout';
    return null;
  } finally {
    await recordLinkRequest(status, outcome, Math.round(performance.now() - started));
  }
}
