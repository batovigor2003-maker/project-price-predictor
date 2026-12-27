const threshold = 72;

export function createPullGesture(reload: () => void) {
  let start: { x: number; y: number } | undefined;
  let pulling = false;
  let refreshing = false;

  function cancel() {
    start = undefined;
    pulling = false;
  }

  return {
    start(x: number, y: number) {
      if (!refreshing) start = { x, y };
    },
    move(x: number, y: number) {
      if (!start) return 0;
      const distance = y - start.y;
      const horizontal = Math.abs(x - start.x);
      if (!pulling && Math.max(horizontal, Math.abs(distance)) < 6) return 0;
      if (distance <= horizontal) {
        cancel();
        return 0;
      }
      pulling = true;
      const extra = Math.max(0, distance - threshold);
      return Math.round(
        Math.min(distance, threshold) * (64 / threshold) + 32 * (1 - Math.exp(-extra / 100)),
      );
    },
    end(y: number) {
      const shouldReload = start && pulling && y - start.y >= threshold;
      cancel();
      if (shouldReload) {
        refreshing = true;
        reload();
      }
    },
    cancel,
  };
}

const marker = 'checkbilet.pullRefresh';

export function rememberPull(storage: Pick<Storage, 'setItem'>, url: string, now: number) {
  storage.setItem(marker, JSON.stringify({ url, expires: now + 120000 }));
}

// Run before hydration so the new document can paint the indicator immediately.
export const restorePullScript = `
try {
  const saved = sessionStorage.getItem('${marker}');
  if (saved) {
    sessionStorage.removeItem('${marker}');
    const { url, expires } = JSON.parse(saved);
    if (performance.getEntriesByType('navigation')[0]?.type === 'reload' &&
        location.href === url && Date.now() < expires) {
      document.documentElement.dataset.pullRefresh = 'loading';
    }
  }
} catch {}
`;

export function refreshOutcome(loaded: boolean, status: string) {
  if (status !== 'ready' && status !== 'loading') return 'enabled';
  return loaded && status === 'ready' ? 'success' : 'loading';
}
