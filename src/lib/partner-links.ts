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
  if (!token) return null;
  const now = Date.now();
  while (recentRequests.length && recentRequests[0]! <= now - 60_000) recentRequests.shift();
  if (recentRequests.length >= 100) return null;
  recentRequests.push(now);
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
    if (!response.ok) return null;
    const data = await response.json();
    return partnerUrl(data.result?.links?.[0], search);
  } catch {
    return null;
  }
}
