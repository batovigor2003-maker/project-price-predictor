'use client';

import { useLayoutEffect, useRef } from 'react';
import { useConsent } from './analytics';
import { mayLoadAnalytics } from '@/lib/consent';

const blockId = 'R-A-20742273-1';
const renderTo = 'yandex_rtb_' + blockId;
const loader = 'https://yandex.ru/ads/system/context.js';

declare global {
  interface Window {
    yaContextCb?: Array<() => void>;
    Ya?: {
      Context: {
        AdvManager: {
          render: (options: {
            blockId: string;
            renderTo: string;
            onError: (event: { type: string; code: string }) => void;
          }) => void;
          destroy: (options: { blockId: string }) => void;
        };
      };
    };
  }
}

export function ForecastBanner() {
  const slot = useRef<HTMLDivElement>(null);
  const { choice } = useConsent();

  useLayoutEffect(() => {
    const container = slot.current;
    if (
      !container ||
      !mayLoadAnalytics(location.hostname, choice) ||
      document.documentElement.dataset.forecastAds !== 'on'
    )
      return;
    const callbacks = (window.yaContextCb ??= []);
    let active = true;
    let rendered = false;
    const hide = (code: string) => {
      if (!active) return;
      container.classList.add('forecast-ad-failed');
      console.warn('Yandex RTB', blockId, code);
    };
    const script =
      document.querySelector<HTMLScriptElement>(`script[src="${loader}"]`) ??
      document.createElement('script');
    const failed = () => {
      hide('LOADER_FAILED');
      script.remove();
    };
    script.addEventListener('error', failed);
    container.classList.add('forecast-ad-active');
    callbacks.push(() => {
      if (!active) return;
      const manager = window.Ya?.Context.AdvManager;
      if (!manager) return hide('MANAGER_UNAVAILABLE');
      manager.render({
        blockId,
        renderTo,
        onError: ({ type, code }) => {
          if (type === 'error') hide(code);
          else console.warn('Yandex RTB', blockId, code);
        },
      });
      rendered = true;
    });
    if (!script.isConnected) {
      script.async = true;
      script.src = loader;
      document.head.append(script);
    }
    return () => {
      active = false;
      script.removeEventListener('error', failed);
      if (rendered) window.Ya?.Context.AdvManager.destroy({ blockId });
    };
  }, [choice]);

  return <div ref={slot} id={renderTo} className="forecast-ad" />;
}
