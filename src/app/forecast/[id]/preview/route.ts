import { createForecastPreviewImage } from '@/components/forecast-preview-image';
import { getSharedForecast } from '@/lib/shared-forecasts';
import { sharedForecastPreview } from '@/lib/shared-forecast-preview';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const saved = await getSharedForecast((await params).id);
  if (!saved?.originalResult.forecast) return new Response(null, { status: 404 });
  return createForecastPreviewImage(sharedForecastPreview(saved));
}
