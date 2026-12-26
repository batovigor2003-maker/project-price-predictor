import { driveScriptFor } from '@/lib/drive';
import { Analytics } from '@/components/analytics';
import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Чекбилет — когда покупать авиабилет',
  description: 'Демонстрационный прогноз изменения цены авиабилета на ближайшие 7 дней.',
};

export const viewport: Viewport = { viewportFit: 'cover', interactiveWidget: 'resizes-content' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const driveScript = driveScriptFor(process.env.ENABLE_TRAVELPAYOUTS_DRIVE);
  return (
    <html lang="ru" data-forecast-ads={process.env.ENABLE_FORECAST_ADS === '1' ? 'on' : 'off'}>
      <head>
        {driveScript && (
          <script data-cmp-ab="2" dangerouslySetInnerHTML={{ __html: driveScript }} />
        )}
      </head>
      <body>
        <Analytics>{children}</Analytics>
      </body>
    </html>
  );
}
