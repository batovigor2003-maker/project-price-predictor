import { notFound } from 'next/navigation';
import { enabled, readCode } from '@/lib/white-label';
import { moscowDate } from '@/lib/price-check';
import { SearchResultsPage } from '@/components/search-results-page';
export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };
export default async function WhiteLabelPage({
  searchParams,
}: {
  searchParams: Promise<{ flightSearch?: string }>;
}) {
  if (!enabled(process.env.NODE_ENV, process.env.ENABLE_HOME_SEARCH)) notFound();
  const { flightSearch } = await searchParams;
  const input = flightSearch && readCode(flightSearch, moscowDate());
  if (!input || !flightSearch) notFound();
  return <SearchResultsPage input={input} code={flightSearch} />;
}
