import { recordDailyEvent } from '@/lib/analytics';
import { isCalendarDate } from '@/lib/price-check';

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') !== 'same-origin')
    return new Response(null, { status: 403 });
  const body = await request.text();
  if (body.length > 4096) return new Response(null, { status: 400 });
  let event = body;
  let tags: unknown;
  const stages = ['start', 'submit', 'advice', 'buy', 'share'];
  if (body.startsWith('{')) {
    try {
      tags = JSON.parse(body);
      const data = tags as { event?: string; day?: unknown };
      event = data?.event ?? 'open';
      if (event !== 'open' && (!stages.includes(event) || !isCalendarDate(data?.day)))
        return new Response(null, { status: 400 });
    } catch {
      return new Response(null, { status: 400 });
    }
  } else if (!['open', 'purchase', 'purchase_direct', 'purchase_partner'].includes(event)) {
    return new Response(null, { status: 400 });
  }
  const saved = await recordDailyEvent(event, tags);
  return new Response(null, {
    status: saved ? 204 : 503,
    headers: typeof saved === 'string' ? { 'x-opening-day': saved } : {},
  });
}
