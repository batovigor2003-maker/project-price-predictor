import { PriceCheck } from '@/components/price-check';
import { airlineLogoSprite } from '@/lib/airline-logo-sprite';
import { moscowDate } from '@/lib/price-check';
import { dateAfter, demoTickets } from '@/lib/demo-data';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const reset = (await searchParams).new === '1';
  const featured = demoTickets().filter((_, index) => index % 10 === 0)
    .map(({ id, originCode, destinationCode }) => ({ id, originCode, destinationCode }));
  const today = new Date(moscowDate() + 'T00:00:00Z');
  return <>
    <link rel="preload" as="image" href={airlineLogoSprite}/>
    <PriceCheck featured={featured} defaultDepartureDate={dateAfter(7, today)} reset={reset}/>
  </>;
}
