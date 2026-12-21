import { PriceCheck } from '@/components/price-check';
import { moscowDate } from '@/lib/price-check';
import { dateAfter, demoTickets } from '@/lib/demo-data';

export const dynamic = 'force-dynamic';

export default function Home() {
  const featured = demoTickets().filter((_, index) => index % 10 === 0)
    .map(({ id, originCode, destinationCode }) => ({ id, originCode, destinationCode }));
  const today = new Date(moscowDate() + 'T00:00:00Z');
  return <PriceCheck featured={featured} defaultDepartureDate={dateAfter(7, today)}/>;
}
