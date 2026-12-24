'use client';
import { useLayoutEffect } from 'react';
import { counter, currentCampaign, trackStep } from '@/lib/attribution';

export function Analytics() {
  useLayoutEffect(() => {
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
    if (document.referrer && new URL(document.referrer).hostname === 'checkbilet.ru')
      trackStep('entry', 'landing');
    if (new URLSearchParams(location.search).get('expired') === '1')
      trackStep('shared_view', 'expired');
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counter;
    document.head.append(script);
  }, []);
  return null;
}
