'use client';
import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from 'react';
import { usePathname, useSelectedLayoutSegments } from 'next/navigation';
import { consentVersion, settingsVersion, mayLoadAnalytics, type Choice } from '@/lib/consent';
import { Button } from './ui/button';
import {
  analyticsLocation,
  counter,
  countEvent,
  currentCampaign,
  isTestOpening,
  trackStep,
  setAnalyticsCheck,
  setFunnelConsent,
} from '@/lib/attribution';

type Decision = {
  choice: Choice;
  analyticsUntil: string | null;
  adsUntil: string | null;
  revision: string;
};
type Selection = 'accepted' | 'declined' | boolean;

const ConsentContext = createContext<{
  decision: Decision | undefined;
  ads: boolean;
  choose: (value: Selection, revision?: string) => Promise<boolean>;
  busy: boolean;
  error: boolean;
}>({ decision: undefined, ads: false, choose: async () => false, busy: false, error: false });

export function useConsent() {
  return useContext(ConsentContext);
}

function clearAnalyticsStorage() {
  try {
    sessionStorage.removeItem('checkbilet.campaign');
    for (const storage of [localStorage, sessionStorage]) {
      for (const key of Object.keys(storage)) {
        if (key.startsWith('_ym')) storage.removeItem(key);
      }
    }
  } catch {
    // Storage may be disabled in the browser.
  }
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0].trim();
    if (name.startsWith('_ym')) document.cookie = name + '=; Max-Age=0; Path=/';
  }
}

export function Analytics({ children }: { children: ReactNode }) {
  const path = usePathname();
  // Replacing the address with a share link does not change the rendered page.
  const route = useSelectedLayoutSegments().join('/');
  const [decision, setDecision] = useState<Decision>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [paused, setPaused] = useState(false);
  const request = useRef(0);
  const choice = !paused && decision?.analyticsUntil ? 'accepted' : 'declined';
  const ads = !paused && Boolean(decision?.adsUntil);
  const expiration = [decision?.analyticsUntil, decision?.adsUntil].filter(Boolean).sort()[0];
  const expires = expiration ? Date.parse(expiration) : 0;
  const showBanner = path === '/' || path.startsWith('/forecast/') || path.startsWith('/search/');

  const lastOpening = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (showBanner && lastOpening.current !== route) countEvent('open');
    lastOpening.current = showBanner ? route : undefined;
  }, [route, showBanner]);

  async function load() {
    const sequence = ++request.current;
    try {
      const response = await fetch('/api/consent', { cache: 'no-store' });
      if (!response.ok) throw new Error('Consent unavailable');
      const data = await response.json();
      if (sequence === request.current) {
        setDecision(data);
        setPaused(false);
        setError(false);
      }
    } catch {
      if (sequence === request.current) {
        setPaused(true);
        setError(true);
      }
    }
  }

  useEffect(() => {
    void load();
    const sync = (event: StorageEvent) => {
      if (event.key === 'checkbilet.consent-change') {
        setPaused(true);
        void load();
      }
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setPaused(true);
        void load();
      }
    };
    const resume = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('storage', sync);
    window.addEventListener('pageshow', restore);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('storage', sync);
      window.removeEventListener('pageshow', restore);
    };
  }, []);

  useEffect(() => {
    if (!expires) return;
    let timeout: ReturnType<typeof setTimeout>;
    function checkExpiry() {
      const remaining = expires - Date.now();
      if (remaining <= 0) {
        setPaused(true);
        void load();
      } else timeout = setTimeout(checkExpiry, Math.min(remaining, 2147483647));
    }
    checkExpiry();
    return () => clearTimeout(timeout);
  }, [expires]);

  async function choose(value: Selection, revision = decision?.revision) {
    if (busy) return false;
    setBusy(true);
    setError(false);
    if (value === 'declined') setPaused(true);
    const sequence = ++request.current;
    try {
      const response = await fetch('/api/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          typeof value === 'boolean'
            ? { analytics: value, revision, version: settingsVersion }
            : { choice: value, revision, version: consentVersion },
        ),
      });
      if (response.status === 409) await load();
      if (!response.ok) throw new Error('Consent unavailable');
      const data = await response.json();
      if (sequence === request.current) {
        setDecision(data);
        setPaused(false);
      } else await load();
      try {
        localStorage.setItem('checkbilet.consent-change', String(Date.now()));
      } catch {
        // The server cookie still remembers the choice.
      }
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    setFunnelConsent(choice === 'accepted');
    if (choice !== 'accepted') clearAnalyticsStorage();
    if (!mayLoadAnalytics(location.hostname, choice) || window.ym || isTestOpening()) return;
    const revision = decision?.revision;
    setAnalyticsCheck(async () => {
      try {
        const response = await fetch('/api/consent', { cache: 'no-store' });
        if (response.ok) {
          const latest = await response.json();
          if (latest.analyticsUntil && latest.revision === revision) return true;
          setDecision(latest);
        } else setPaused(true);
      } catch {
        setPaused(true);
      }
      return false;
    });
    const tags = currentCampaign();
    const flags = window as unknown as Record<string, unknown>;
    flags['disableYaCounter' + counter] = false;
    const queue: unknown[][] = [];
    window.ym = (...args) => {
      queue.push(args);
    };
    Object.assign(window.ym, { a: queue, l: Date.now() });
    window.ym(counter, 'init', {
      webvisor: false,
      clickmap: false,
      trackLinks: false,
      defer: true,
    });
    const { url, referer } = analyticsLocation(location.pathname, document.referrer, tags);
    window.ym(counter, 'hit', url, { referer, title: 'Чекбилет' });
    if (document.referrer && new URL(document.referrer).hostname === 'checkbilet.ru')
      trackStep('entry', 'landing');
    if (new URLSearchParams(location.search).get('expired') === '1')
      trackStep('shared_view', 'expired');
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counter;
    document.head.append(script);
    return () => {
      setAnalyticsCheck(undefined);
      flags['disableYaCounter' + counter] = true;
      window.ym?.(counter, 'destruct', {});
      script.remove();
      delete window.ym;
    };
  }, [choice, decision?.revision]);

  return (
    <ConsentContext.Provider value={{ ads, decision, choose, busy, error }}>
      {children}
      {showBanner && path !== '/' && <ConsentBanner />}
    </ConsentContext.Provider>
  );
}

export function ConsentBanner() {
  const { decision, choose, busy, error } = useConsent();
  if (decision?.choice !== null && (decision || !error)) return null;
  return (
    <aside className="consent-banner" aria-label="Настройки cookie" role="region">
      <p>
        Нажимая «Принять все», вы даёте согласие на обработку персональных данных и cookie для
        аналитики и персонализированной рекламы.{' '}
        <a href="/consent" target="_blank" rel="noopener">
          Подробнее
        </a>
      </p>
      {error && <p role="alert">Не удалось сохранить выбор. Попробуйте ещё раз.</p>}
      <div>
        <Button disabled={busy} type="button" variant="subtle" onClick={() => choose('declined')}>
          Только основные
        </Button>
        <Button disabled={busy} type="button" onClick={() => choose('accepted')}>
          Принять все
        </Button>
      </div>
    </aside>
  );
}
