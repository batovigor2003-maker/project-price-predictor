import { recordDailyEvent } from '@/lib/analytics';

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') !== 'same-origin')
    return new Response(null, { status: 403 });
  const body = await request.text();
  if (body.length > 4096) return new Response(null, { status: 400 });
  let event = body;
  let tags: unknown;
  if (body.startsWith('{')) {
    try {
      tags = JSON.parse(body);
      event = 'open';
    } catch {
      return new Response(null, { status: 400 });
    }
  }
  if (!['open', 'purchase', 'purchase_direct', 'purchase_partner'].includes(event))
    return new Response(null, { status: 400 });
  return new Response(null, { status: (await recordDailyEvent(event, tags)) ? 204 : 503 });
}
