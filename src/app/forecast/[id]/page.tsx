import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { SharedForecastView } from '@/components/shared-forecast-view';
import { sharedFareDetails } from '@/lib/shared-forecast-fare';
import { getSharedForecast } from '@/lib/shared-forecasts';
import { sharedForecastTiming } from '@/lib/shared-forecast-status';
import { sharedForecastPreview } from '@/lib/shared-forecast-preview';
import { searchTicket } from '@/lib/search-result-url';

export const dynamic = 'force-dynamic';

type ForecastPageProps = { params: Promise<{ id: string; ticket?: string }> };
const readForecast = cache(getSharedForecast);

export async function generateMetadata({ params }: ForecastPageProps): Promise<Metadata> {
  const saved = await readForecast((await params).id);
  const robots = { index: false, follow: false };
  if (!saved || saved === 'expired' || !saved.originalResult.forecast) return { robots };

  const { direction, date, price, advice, pageUrl, imageUrl } = sharedForecastPreview(saved);
  const title = `${direction} — Чекбилет`;
  const description = `${date} · ${price} · ${advice}`;
  return {
    title,
    description,
    robots,
    openGraph: {
      type: 'website',
      siteName: 'Чекбилет',
      title,
      description,
      url: pageUrl,
      images: [{ url: imageUrl, width: 1200, height: 630, alt: `${title}. ${description}` }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [imageUrl] },
  };
}

export default async function ForecastPage({ params }: ForecastPageProps) {
  const { id, ticket } = await params;
  const saved = await readForecast(id);
  if (saved === 'expired') redirect('/?new=1&expired=1');
  if (!saved || (ticket && ticket !== searchTicket(saved.fare))) notFound();
  if (ticket) redirect('/forecast/' + saved.id);
  const { expired, needsRefresh, calculatedAt } = sharedForecastTiming(saved);
  if (expired) redirect('/?new=1&expired=1');
  return (
    <div className="app-shell app-shell-results price-check-results-shell">
      <SharedForecastView
        id={saved.id}
        needsRefresh={needsRefresh}
        calculatedAt={calculatedAt}
        details={sharedFareDetails(saved.fare)}
        result={saved.latestResult}
      />
    </div>
  );
}
