import type { Metadata } from 'next';
import { PriceCheck } from '@/components/price-check';
import { airlineLogoSprite } from '@/lib/airline-logo-sprite';
import { moscowDate } from '@/lib/price-check';
import { readCode, enabled } from '@/lib/white-label';
import { dateAfter } from '@/lib/demo-data';

export const dynamic = 'force-dynamic';
const title = 'Прогноз цены авиабилета — покупать сейчас или ждать? | Чекбилет';
const description =
  'Введите цену найденного билета на прямой рейс для одного взрослого в экономклассе. Узнайте вероятность снижения цены до вылета.';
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

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': url + '#website', name: 'Чекбилет', url, inLanguage: 'ru' },
    {
      '@type': 'WebPage',
      '@id': url + '#webpage',
      name: title,
      description,
      url,
      inLanguage: 'ru',
      isPartOf: { '@id': url + '#website' },
      mainEntity: { '@id': url + '#application' },
    },
    {
      '@type': 'WebApplication',
      '@id': url + '#application',
      name: 'Чекбилет',
      description,
      url,
      inLanguage: 'ru',
    },
  ],
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; edit?: string }>;
}) {
  const params = await searchParams;
  const reset = params.new === '1';
  const date = moscowDate();
  const edit =
    !reset && params.edit && enabled(process.env.NODE_ENV, process.env.ENABLE_HOME_SEARCH)
      ? readCode(params.edit, date)
      : null;
  const today = new Date(date + 'T00:00:00Z');
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replaceAll('<', '\\u003c'),
        }}
      />
      <link rel="preload" as="image" href={airlineLogoSprite} />
      <PriceCheck
        defaultDepartureDate={dateAfter(7, today)}
        reset={reset}
        edit={edit}
        searchFlag={process.env.ENABLE_HOME_SEARCH}
      />
    </>
  );
}
