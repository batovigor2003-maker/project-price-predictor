'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect } from 'react';
import { createPullGesture, refreshOutcome, rememberPull } from '@/lib/pull-to-refresh';

export function useRefreshStatus(status: string) {
  useEffect(() => {
    document.dispatchEvent(new CustomEvent('pull-refresh-status', { detail: status }));
  }, [status]);
}

export function RefreshReady() {
  useRefreshStatus('ready');
  return null;
}

export function PullToRefresh() {
  const path = usePathname();

  useLayoutEffect(() => {
    if (!/^\/(?:flights|forecast\/[^/]+|search\/[^/]+\/[^/]+)?\/?$/.test(path)) return;
    const root = document.documentElement;
    const restoring = root.dataset.pullRefresh === 'loading';
    if (!restoring) root.dataset.pullRefresh = 'enabled';
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    let status = 'loading';

    function finish() {
      root.style.removeProperty('--pull-distance');
      root.dataset.pullRefresh = 'enabled';
    }

    function update() {
      if (root.dataset.pullRefresh !== 'loading') return;
      const outcome = refreshOutcome(document.readyState === 'complete', status);
      if (outcome === 'loading') return;
      if (outcome === 'enabled') return finish();
      root.dataset.pullRefresh = 'success';
      timer = window.setTimeout(finish, 400);
    }

    if (restoring) {
      window.addEventListener('load', update, { signal });
      document.addEventListener(
        'pull-refresh-status',
        (event) => {
          status = (event as CustomEvent<string>).detail;
          update();
        },
        { signal },
      );
    }

    const gesture = createPullGesture(() => {
      root.style.removeProperty('--pull-distance');
      root.dataset.pullRefresh = 'loading';
      try {
        rememberPull(sessionStorage, location.href, Date.now());
      } catch {
        // Storage can be disabled in private browsing.
      }
      location.reload();
    });
    function cancel() {
      gesture.cancel();
      if (root.dataset.pullRefresh === 'pulling') finish();
    }
    function start(event: TouchEvent) {
      cancel();
      if (
        root.dataset.pullRefresh !== 'enabled' ||
        event.touches.length !== 1 ||
        window.scrollY > 0 ||
        document.querySelector('dialog[open]') ||
        root.classList.contains('flight-sheet-open')
      )
        return;
      const touch = event.touches[0];
      gesture.start(touch.clientX, touch.clientY);
    }
    function move(event: TouchEvent) {
      if (root.dataset.pullRefresh !== 'enabled' && root.dataset.pullRefresh !== 'pulling') return;
      const touch = event.touches[0];
      if (event.touches.length !== 1 || window.scrollY > 0) return cancel();
      const offset = gesture.move(touch.clientX, touch.clientY);
      if (!offset) return cancel();
      if (event.cancelable) event.preventDefault();
      root.style.setProperty('--pull-distance', offset + 'px');
      root.dataset.pullRefresh = 'pulling';
    }
    function end(event: TouchEvent) {
      gesture.end(event.changedTouches[0].clientY);
      cancel();
    }
    document.addEventListener('touchstart', start, { signal, passive: true });
    document.addEventListener('touchmove', move, { signal, passive: false });
    document.addEventListener('touchend', end, { signal });
    document.addEventListener('touchcancel', cancel, { signal });
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      root.style.removeProperty('--pull-distance');
      delete root.dataset.pullRefresh;
    };
  }, [path]);

  return (
    <div className="pull-refresh" aria-hidden="true">
      <span className="pull-refresh-ring" />
      <span className="pull-refresh-check" />
    </div>
  );
}
