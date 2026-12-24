'use client';
import { useEffect } from 'react';
import { counter, currentCampaign } from '@/lib/attribution';

export function Analytics() {
  useEffect(() => {
    currentCampaign();
    if (location.hostname !== 'app.checkbilet.ru' || window.ym) return;
    const queue: unknown[][] = [];
    window.ym = (...args) => {
      queue.push(args);
    };
    Object.assign(window.ym, { a: queue, l: Date.now() });
    window.ym(counter, 'init', {
      webvisor: false,
      clickmap: false,
      trackLinks: false,
      accurateTrackBounce: true,
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counter;
    document.head.append(script);
  }, []);
  return null;
}
