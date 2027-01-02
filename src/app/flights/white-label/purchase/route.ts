import { createPartnerLink } from '@/lib/partner-links';
import { moscowDate } from '@/lib/price-check';
import { enabled, readCode } from '@/lib/white-label';

export async function GET(request: Request) {
  if (!enabled(process.env.NODE_ENV, process.env.ENABLE_HOME_SEARCH))
    return new Response(null, { status: 404 });
  const code = new URL(request.url).searchParams.get('flightSearch');
  if (!code || !readCode(code, moscowDate())) return new Response(null, { status: 400 });
  const search = 'https://www.aviasales.ru/search/' + code;
  const partner = await createPartnerLink(search);
  return new Response(null, {
    status: 302,
    headers: { Location: partner ?? search, 'Cache-Control': 'no-store' },
  });
}
