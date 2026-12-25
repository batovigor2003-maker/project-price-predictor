import type { Metadata } from 'next';
import { PriceCheck } from '@/components/price-check';
import { airlineLogoSprite } from '@/lib/airline-logo-sprite';
import { moscowDate } from '@/lib/price-check';
import { dateAfter } from '@/lib/demo-data';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  verification: { yandex: '340969d8dc8e9a5d' },
};

export default async function Home({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const reset = (await searchParams).new === '1';
  const today = new Date(moscowDate() + 'T00:00:00Z');
  return (
    <>
      <link rel="preload" as="image" href={airlineLogoSprite} />
      <PriceCheck defaultDepartureDate={dateAfter(7, today)} reset={reset} />
    </>
  );
}
