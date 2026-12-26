import { recordDailyEvent } from '@/lib/analytics';

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') !== 'same-origin')
    return new Response(null, { status: 403 });
  const event = await request.text();
  if (!['open', 'purchase', 'purchase_direct', 'purchase_partner'].includes(event))
    return new Response(null, { status: 400 });
  return new Response(null, { status: (await recordDailyEvent(event)) ? 204 : 503 });
}
