import { createForecastPreviewImage } from '@/components/forecast-preview-image';
import { getSharedForecast } from '@/lib/shared-forecasts';
import { sharedForecastPreview } from '@/lib/shared-forecast-preview';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const saved = await getSharedForecast((await params).id);
  if (!saved || saved === 'expired' || !saved.originalResult.forecast)
    return new Response(null, { status: 404 });
  const response = await createForecastPreviewImage(sharedForecastPreview(saved));
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
