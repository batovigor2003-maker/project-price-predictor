import { consentId } from '@/lib/consent-store';
import { trackRequest } from '@/lib/daily-report';
import {
  getForecastClient,
  forecastRejectionHeader,
  reportRateLimit,
} from '@/lib/forecast-captcha-server';
import { markForecastShared, refreshSharedForecast } from '@/lib/shared-forecasts';

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await markForecastShared(id);
  return new Response(null, { status: 204 });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return trackRequest('refresh', () => handleRequest(request, { params }));
}

async function handleRequest(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const client = getForecastClient(request.headers);
  if (request.headers.get(forecastRejectionHeader) === '1') {
    reportRateLimit(client);
    return new Response(null, { status: 429 });
  }
  const { id } = await params;
  return Response.json(await refreshSharedForecast(id, client, consentId(request)), {
    headers: { 'cache-control': 'no-store' },
  });
}
