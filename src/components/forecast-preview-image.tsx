import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { ArrowRight, ArrowRightLeft } from 'lucide-react';
import type { sharedForecastPreview } from '@/lib/shared-forecast-preview';

const assets = () => Promise.all([
  readFile(join(process.cwd(), 'src/app/icon.svg'), 'base64'),
  ...['cyrillic', 'latin', 'currency'].map((subset) => readFile(join(process.cwd(), `public/fonts/rubik-${subset}-og.ttf`))),
] as const);

export async function createForecastPreviewImage({ originName, destinationName, roundTrip, date, price, advice }: ReturnType<typeof sharedForecastPreview>) {
  const [logo, cyrillic, latin, currency] = await assets();
  const RouteArrow = roundTrip ? ArrowRightLeft : ArrowRight;
  return new ImageResponse(
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: '100%', height: '100%', padding: 72,
      color: '#172033', background: '#f1f4f7', fontFamily: 'Rubik Cyrillic, Rubik Latin, Rubik Currency', gap: 20 }}>
      <div style={{ display: 'flex', gap: 18, alignItems: 'center', color: '#1748ed', fontSize: 36 }}>
        <img src={`data:image/svg+xml;base64,${logo}`} alt="" width={64} height={64}/>
        Чекбилет
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16, fontSize: 56 }}>
        <span>{originName}</span><RouteArrow size={42} strokeWidth={2}/><span>{destinationName}</span>
      </div>
      <div style={{ display: 'flex', fontSize: 34, color: '#596476' }}>{date}</div>
      <div style={{ display: 'flex', fontSize: 64 }}>{price}</div>
      <div style={{ display: 'flex', fontSize: 38, color: '#1748ed' }}>{advice}</div>
    </div>,
    {
      width: 1200, height: 630,
      fonts: [
        { name: 'Rubik Cyrillic', data: cyrillic },
        { name: 'Rubik Latin', data: latin },
        { name: 'Rubik Currency', data: currency },
      ],
    },
  );
}
