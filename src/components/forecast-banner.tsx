'use client';

import { useEffect, useRef } from 'react';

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
            onError: (event: { type: string }) => void;
          }) => void;
          destroy: (options: { blockId: string }) => void;
        };
      };
    };
  }
}

export function ForecastBanner() {
  const slot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = slot.current;
    if (!container || location.hostname !== 'app.checkbilet.ru') return;
    const callbacks = (window.yaContextCb ??= []);
    let active = true;
    let rendered = false;
    const hide = () => container.classList.remove('forecast-ad-active');
    const script =
      document.querySelector<HTMLScriptElement>(`script[src="${loader}"]`) ??
      document.createElement('script');
    const failed = () => {
      hide();
      script.remove();
    };
    script.addEventListener('error', failed);
    container.classList.add('forecast-ad-active');
    callbacks.push(() => {
      if (!active) return;
      const manager = window.Ya?.Context.AdvManager;
      if (!manager) return hide();
      manager.render({
        blockId,
        renderTo,
        onError: ({ type }) => {
          if (type === 'error') hide();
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
  }, []);

  return <div ref={slot} id={renderTo} className="forecast-ad" />;
}
