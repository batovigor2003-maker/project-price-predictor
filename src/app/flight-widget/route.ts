import { enabled, readCode } from '@/lib/white-label';
import { moscowDate } from '@/lib/price-check';
export function GET(request: Request) {
  if (!enabled(process.env.NODE_ENV, process.env.ENABLE_HOME_SEARCH))
    return new Response(null, { status: 404 });
  const code = new URL(request.url).searchParams.get('flightSearch');
  if (!code || !readCode(code, moscowDate())) return new Response(null, { status: 400 });
  return new Response(
    '<!doctype html><html lang="ru"><body><div id="tpwl-search"></div><div id="tpwl-tickets"></div></body></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}
