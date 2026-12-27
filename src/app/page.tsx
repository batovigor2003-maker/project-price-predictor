import type { Metadata } from 'next';
import { PriceCheck } from '@/components/price-check';
import { airlineLogoSprite } from '@/lib/airline-logo-sprite';
import { moscowDate } from '@/lib/price-check';
import { dateAfter } from '@/lib/demo-data';

export const dynamic = 'force-dynamic';
const title = 'Прогноз цены авиабилета — покупать сейчас или ждать? | Чекбилет';
const description =
  'Проверьте цену билета на прямой рейс для одного взрослого в экономклассе. Узнайте вероятность снижения цены до вылета.';
const url = 'https://app.checkbilet.ru/';
const image = url + 'checkbilet.png';

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    type: 'website',
    siteName: 'Чекбилет',
    url,
    title,
    description,
    images: [{ url: image, width: 1200, height: 630, alt: 'Чекбилет — подешевеет ли авиабилет?' }],
  },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
  alternates: { canonical: url },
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
