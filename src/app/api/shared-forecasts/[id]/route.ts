import { markForecastShared, refreshSharedForecast } from '@/lib/shared-forecasts';

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await markForecastShared(id);
  return new Response(null, { status: 204 });
}

export async function PATCH(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return Response.json(await refreshSharedForecast(id), { headers: { 'cache-control': 'no-store' } });
}
