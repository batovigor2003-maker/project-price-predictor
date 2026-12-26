'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { consentVersion, mayLoadAnalytics, type Choice } from '@/lib/consent';
import { Button } from './ui/button';
import { counter, countEvent, currentCampaign, trackStep } from '@/lib/attribution';

const ConsentContext = createContext<{
  choice: Choice | undefined;
  choose: (value: Choice) => void;
  busy: boolean;
  error: boolean;
}>({ choice: undefined, choose: () => {}, busy: false, error: false });

export function useConsent() {
  return useContext(ConsentContext);
}

export function Analytics({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [choice, setChoice] = useState<Choice>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [expires, setExpires] = useState(0);
  const [inline, setInline] = useState(false);
  const showBanner = path === '/' || path.startsWith('/forecast/') || path.startsWith('/search/');

  useEffect(() => {
    if (showBanner) countEvent('open');
  }, [path, showBanner]);

  useEffect(() => {
    if (!showBanner || choice !== null || inline) return;
    const release = () => setInline(true);
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof Element && event.target.closest('form')) release();
    };
    if (window.scrollY > 0 || document.activeElement?.closest('form')) release();
    window.addEventListener('scroll', release, { passive: true });
    document.addEventListener('focusin', onFocus);
    return () => {
      window.removeEventListener('scroll', release);
      document.removeEventListener('focusin', onFocus);
    };
  }, [showBanner, choice, inline]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch('/api/consent', { cache: 'no-store' });
        if (!response.ok) throw new Error('Consent unavailable');
        const data = await response.json();
        if (active) {
          setChoice(data.choice);
          setExpires(Date.parse(data.expiresAt) || 0);
        }
      } catch {
        if (active) setChoice(null);
      }
    };
    void load();
    const sync = (event: StorageEvent) => {
      if (event.key === 'checkbilet.consent-change') void load();
    };
    window.addEventListener('storage', sync);
    return () => {
      active = false;
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (!expires) return;
    let timeout: ReturnType<typeof setTimeout>;
    function checkExpiry() {
      const remaining = expires - Date.now();
      if (remaining <= 0) setChoice(null);
      else timeout = setTimeout(checkExpiry, Math.min(remaining, 2147483647));
    }
    checkExpiry();
    return () => clearTimeout(timeout);
  }, [expires]);

  async function choose(value: Choice) {
    if (!value || busy) return;
    setBusy(true);
    setError(false);
    if (value === 'declined') setChoice('declined');
    try {
      const response = await fetch('/api/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ choice: value, version: consentVersion }),
      });
      if (!response.ok) throw new Error('Consent unavailable');
      const data = await response.json();
      setChoice(data.choice);
      setExpires(Date.parse(data.expiresAt));
      try {
        localStorage.setItem('checkbilet.consent-change', value);
      } catch {
        // The server cookie still remembers the choice.
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (choice !== 'accepted') {
      try {
        sessionStorage.removeItem('checkbilet.campaign');
      } catch {
        // Storage may be disabled in the browser.
      }
    }
    if (!mayLoadAnalytics(location.hostname, choice) || window.ym) return;
    currentCampaign();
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
    return () => {
      flags['disableYaCounter' + counter] = true;
      window.ym?.(counter, 'destruct', {});
      script.remove();
      delete window.ym;
    };
  }, [choice]);

  return (
    <ConsentContext.Provider value={{ choice, choose, busy, error }}>
      {children}
      {showBanner && (choice === null || error || busy) && (
        <aside
          className="consent-banner"
          data-inline={inline}
          aria-label="Настройки cookie"
          role="region"
        >
          <p>
            Используем cookie для работы сайта, аналитики и рекламы.{' '}
            <a href="/consent" target="_blank" rel="noopener">
              Подробнее
            </a>
          </p>
          {error && <p role="alert">Не удалось сохранить выбор. Попробуйте ещё раз.</p>}
          <div>
            <Button
              disabled={busy}
              type="button"
              variant="subtle"
              onClick={() => choose('declined')}
            >
              Отклонить
            </Button>
            <Button disabled={busy} type="button" onClick={() => choose('accepted')}>
              Принять все
            </Button>
          </div>
        </aside>
      )}
    </ConsentContext.Provider>
  );
}

export function ConsentSettings() {
  const { choice, choose, busy, error } = useConsent();
  if (choice === undefined) return null;
  return (
    <section className="grid gap-3">
      <h2>Настройки cookie</h2>
      <p>
        {busy
          ? 'Сохраняем выбор…'
          : choice === 'accepted'
            ? 'Аналитика и реклама разрешены'
            : 'Аналитика и реклама отключены'}
      </p>
      <p>
        <a href="/consent">Согласие на обработку данных</a>
      </p>
      {error && <p role="alert">Не удалось сохранить выбор. Попробуйте ещё раз.</p>}
      <Button
        disabled={busy}
        type="button"
        onClick={() => choose(choice === 'accepted' ? 'declined' : 'accepted')}
      >
        {choice === 'accepted' ? 'Отозвать согласие' : 'Принять все'}
      </Button>
    </section>
  );
}
