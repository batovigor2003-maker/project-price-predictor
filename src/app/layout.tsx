import { driveScriptFor } from '@/lib/drive';
import { restorePullScript } from '@/lib/pull-to-refresh';
import { PullToRefresh } from '@/components/pull-to-refresh';
import { Analytics } from '@/components/analytics';
import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Чекбилет — когда покупать авиабилет',
  description:
    'Проверьте цену билета на прямой рейс для одного взрослого в экономклассе. Узнайте вероятность снижения цены до вылета.',
};

export const viewport: Viewport = { viewportFit: 'cover', interactiveWidget: 'resizes-content' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const driveScript = driveScriptFor(process.env.ENABLE_TRAVELPAYOUTS_DRIVE);
  return (
    <html
      suppressHydrationWarning
      lang="ru"
      data-forecast-ads={process.env.ENABLE_FORECAST_ADS === '1' ? 'on' : 'off'}
    >
      <head>
        <link
          rel="preload"
          href="/fonts/rubik-cyrillic-400.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/rubik-cyrillic-500.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <script dangerouslySetInnerHTML={{ __html: restorePullScript }} />
        {driveScript && (
          <script data-cmp-ab="2" dangerouslySetInnerHTML={{ __html: driveScript }} />
        )}
      </head>
      <body>
        <PullToRefresh />
        <Analytics>{children}</Analytics>
      </body>
    </html>
  );
}
