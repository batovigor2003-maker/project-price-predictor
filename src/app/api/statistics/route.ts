import { recordDailyEvent } from '@/lib/analytics';
import { isCalendarDate } from '@/lib/price-check';

// One key per delivery, never shared across events or persisted in the database.
const deliveries = new Map<
  string,
  {
    expires: number;
    result: ReturnType<typeof recordDailyEvent>;
  }
>();

async function saveOnce(key: string | null, event: string, tags: unknown) {
  if (!key) return recordDailyEvent(event, tags);
  const now = Date.now();
  for (const [id, delivery] of deliveries) {
    if (delivery.expires > now) break;
    deliveries.delete(id);
  }
  const cached = deliveries.get(key);
  if (cached && cached.expires > now) return cached.result;
  if (deliveries.size >= 4096) deliveries.delete(deliveries.keys().next().value!);
  const result = recordDailyEvent(event, tags).catch(() => false);
  deliveries.set(key, { expires: now + 60_000, result });
  if (!(await result) && deliveries.get(key)?.result === result) deliveries.delete(key);
  return result;
}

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
  } else if (
    ![
      'open',
      'purchase',
      'purchase_direct',
      'purchase_partner',
      'white_label_search_error',
    ].includes(event)
  ) {
    return new Response(null, { status: 400 });
  }
  const key = request.headers.get('x-delivery-key');
  if (key && !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key))
    return new Response(null, { status: 400 });
  const saved = await saveOnce(key, event, tags);
  const headers: Record<string, string> = {};
  if (typeof saved === 'string') {
    headers['x-opening-day'] = saved;
    if (process.env.ENABLE_FUNNEL === '1') headers['x-funnel-enabled'] = '1';
  }
  return new Response(null, {
    status: saved ? 204 : 503,
    headers,
  });
}
