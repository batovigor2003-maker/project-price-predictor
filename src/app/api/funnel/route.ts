import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { activeConsent, consentId } from '@/lib/consent-store';
import { funnelSteps, stages, validSegment, type Stage } from '@/lib/funnel';
import { countFunnel } from '@/lib/funnel-store';

const landing = 'https://checkbilet.ru';
const cookie = '__Secure-checkbilet-funnel';
const paths = new Map<
  string,
  {
    segment: string;
    day: string;
    expires: number;
    advance: ReturnType<typeof funnelSteps>;
    grant?: string;
  }
>();

function reply(status: number, crossOrigin: boolean) {
  const response = new NextResponse(null, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
  if (crossOrigin) {
    response.headers.set('Access-Control-Allow-Origin', landing);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    response.headers.set('Vary', 'Origin');
  }
  return response;
}

export async function POST(request: Request) {
  if (process.env.ENABLE_FUNNEL !== '1') return reply(404, false);
  const site = request.headers.get('sec-fetch-site');
  const crossOrigin = site === 'same-site' && request.headers.get('origin') === landing;
  if (!crossOrigin && site !== 'same-origin') return reply(403, false);
  const text = await request.text();
  if (text.length > 200) return reply(400, crossOrigin);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, crossOrigin);
  }
  if (!body || !validSegment(body.segment) || Object.keys(body).length !== 2)
    return reply(400, crossOrigin);
  const { event, segment } = body;
  if (typeof event !== 'string') return reply(400, crossOrigin);
  const now = Date.now();
  for (const [key, path] of paths) {
    if (path.expires <= now) paths.delete(key);
  }
  if (crossOrigin) {
    if (event === 'view' || event === 'click') {
      if (request.headers.has('cookie')) return reply(400, true);
      return reply((await countFunnel('daily', segment, event)) ? 204 : 503, true);
    }
    if (event !== 'link') return reply(400, true);
    if (paths.size >= 4096) return reply(503, true);
    const day = await countFunnel('linked', segment, 'click');
    if (!day) return reply(503, true);
    const key = randomUUID();
    const path = { segment, day, expires: now + 1800000, advance: funnelSteps() };
    paths.set(key, path);
    setTimeout(() => paths.delete(key), 1800000).unref();
    const response = reply(204, true);
    response.cookies.set(cookie, key, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/api/funnel',
      maxAge: 1800,
    });
    return response;
  }
  const linked = event.startsWith('linked_');
  const stage = (linked ? event.slice(7) : event) as Stage;
  if (!stages.includes(stage)) return reply(400, false);
  if (!linked && request.headers.has('cookie')) return reply(400, false);
  if (!linked) return reply((await countFunnel('daily', segment, stage)) ? 204 : 503, false);
  const key = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(cookie + '='))
    ?.slice(cookie.length + 1);
  const path = key && paths.get(key);
  const grant = consentId(request);
  if (!path || !grant || path.segment !== segment || (path.grant && path.grant !== grant))
    return reply(403, false);
  if (
    !(await activeConsent(grant))?.analyticsUntil ||
    path.expires <= Date.now() ||
    !paths.has(key)
  ) {
    paths.delete(key);
    return reply(403, false);
  }
  if (!path.advance(stage)) return reply(409, false);
  path.grant = grant;
  const saved = await countFunnel('linked', segment, stage, path.day);
  if (stage === 'buy' || !saved) paths.delete(key);
  return reply(saved ? 204 : 503, false);
}
