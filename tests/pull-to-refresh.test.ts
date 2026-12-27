import { describe, expect, it, vi } from 'vitest';
import { runInNewContext } from 'node:vm';
import {
  createPullGesture,
  refreshOutcome,
  rememberPull,
  restorePullScript,
} from '@/lib/pull-to-refresh';

describe('pull gesture', () => {
  it('shows the ring during a downward pull and reloads only once on release', () => {
    const reload = vi.fn();
    const gesture = createPullGesture(reload);
    gesture.start(10, 20);
    const short = gesture.move(12, 40);
    expect(short).toBeGreaterThan(0);
    expect(gesture.move(12, 92)).toBeGreaterThan(short);
    expect(gesture.move(12, 500)).toBeLessThanOrEqual(100);
    expect(reload).not.toHaveBeenCalled();
    gesture.end(92);
    gesture.start(10, 20);
    gesture.move(10, 120);
    gesture.end(120);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('ignores horizontal, upward, short and cancelled gestures', () => {
    const reload = vi.fn();
    const gesture = createPullGesture(reload);
    for (const [x, y] of [
      [100, 10],
      [0, -20],
    ]) {
      gesture.start(0, 0);
      expect(gesture.move(x, y)).toBe(0);
      expect(gesture.move(0, 100)).toBe(0);
      gesture.end(100);
    }
    gesture.start(0, 0);
    gesture.move(0, 90);
    gesture.end(71);
    gesture.start(0, 0);
    gesture.move(0, 100);
    gesture.cancel();
    gesture.end(100);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('reload handoff', () => {
  const url = 'https://example.test/?q=1';
  const storage = new Map<string, string>();
  const session = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  };

  function restorePull(sessionStorage: typeof session, href: string, type: string, now: number) {
    const dataset: Record<string, string> = {};
    runInNewContext(restorePullScript, {
      sessionStorage,
      document: { documentElement: { dataset } },
      location: { href },
      performance: { getEntriesByType: () => [{ type }] },
      Date: { now: () => now },
    });
    return dataset.pullRefresh === 'loading';
  }

  it('restores a pull once on reload of the same URL', () => {
    rememberPull(session, url, 1000);
    expect(restorePull(session, url, 'reload', 1200)).toBe(true);
    expect(restorePull(session, url, 'reload', 1200)).toBe(false);
  });

  it('discards an ordinary navigation, a different URL and an expired marker', () => {
    for (const [address, type, now] of [
      [url, 'navigate', 1200],
      [url + '#other', 'reload', 1200],
      [url, 'reload', 121001],
    ] as const) {
      rememberPull(session, url, 1000);
      expect(restorePull(session, address, type, now)).toBe(false);
      expect(restorePull(session, url, 'reload', 1200)).toBe(false);
    }
  });
});

it('waits for the document and forecast, and never confirms a failed refresh', () => {
  expect(refreshOutcome(false, 'ready')).toBe('loading');
  expect(refreshOutcome(true, 'loading')).toBe('loading');
  expect(refreshOutcome(true, 'ready')).toBe('success');
  expect(refreshOutcome(true, 'stale')).toBe('enabled');
  expect(refreshOutcome(true, 'rate-limited')).toBe('enabled');
  expect(refreshOutcome(true, 'error')).toBe('enabled');
});
