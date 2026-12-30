'use client';
import { useRefreshStatus } from '@/components/pull-to-refresh';
import { trackGoal, trackStep } from '@/lib/attribution';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { forecastRateLimitNotice, isForecastRateLimited } from '@/lib/forecast-rate-limit';
import type { SharedRefreshResponse } from '@/lib/shared-forecast-status';
import type { PriceCheckResult } from '@/lib/price-check';
import { savePriceCheck, savePriceCheckDraft } from '@/lib/price-check-session';
import type { sharedFareDetails } from '@/lib/shared-forecast-fare';
import { FeedbackButton } from './feedback-button';
import { LegalFooter } from './legal-footer';
import { fareContext } from '@/lib/feedback';
import { PriceCheckResults } from './price-check-results';

export function SharedForecastView({
  id,
  details,
  result,
  needsRefresh,
  calculatedAt,
}: {
  id: string;
  needsRefresh: boolean;
  calculatedAt: string;
  details: ReturnType<typeof sharedFareDetails>;
  result: PriceCheckResult;
}) {
  const [animateEntry, setAnimateEntry] = useState(false);
  const viewedId = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (viewedId.current === id) return;
    viewedId.current = id;
    const key = 'checkbilet:forecast-viewed:' + id;
    try {
      setAnimateEntry(!sessionStorage.getItem(key));
      sessionStorage.setItem(key, '1');
    } catch {
      setAnimateEntry(true);
    }
  }, [id]);

  const [current, setCurrent] = useState({ result, calculatedAt });
  const [status, setStatus] = useState(needsRefresh ? 'loading' : 'ready');
  useRefreshStatus(status);

  useEffect(() => {
    trackStep('shared_view', needsRefresh ? 'needs_refresh' : 'ready');
    if (!needsRefresh) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/shared-forecasts/${id}`, {
          method: 'PATCH',
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (isForecastRateLimited(response.status)) {
          trackStep('refresh', 'rate_limit');
          setStatus('rate-limited');
          return;
        }
        if (!response.ok) throw new Error('Forecast refresh failed');
        const refreshed = (await response.json()) as SharedRefreshResponse;
        if (controller.signal.aborted) return;
        trackStep('refresh', refreshed.status);
        if (refreshed.status === 'expired') {
          window.location.replace('/?new=1');
        } else if ('result' in refreshed) {
          setCurrent({ result: refreshed.result, calculatedAt: refreshed.calculatedAt });
          setStatus(refreshed.status);
          if (refreshed.status === 'ready') trackGoal('forecast_refresh');
        } else {
          setStatus('stale');
        }
      } catch {
        if (!controller.signal.aborted) {
          trackStep('refresh', 'failed');
          setStatus('stale');
        }
      }
    })();
    return () => controller.abort();
  }, [id, needsRefresh]);

  function openForm(clearPrice: boolean) {
    trackStep('return_to_form', clearPrice ? 'another' : 'edit');
    savePriceCheck(null);
    savePriceCheckDraft({
      origin: details.origin,
      destination: details.destination,
      airline: { code: details.airline.code, label: details.airline.name },
      dates: details.dates,
      price: clearPrice ? '' : String(details.amount).replace('.', ','),
      queries: { origin: '', destination: '', airline: '' },
    });
    window.location.assign('/');
  }

  const refreshMessage =
    status === 'rate-limited' ? forecastRateLimitNotice : 'Обновление недоступно.';

  return (
    <>
      <header className="app-header">
        <div className="app-header-content mx-auto flex max-w-6xl items-center gap-3">
          <a href="/?new=1" className="text-base font-semibold">
            ЧЕКБИЛЕТ
          </a>
          <FeedbackButton
            context={fareContext({
              origin: details.origin.code,
              destination: details.destination.code,
              ...details.dates,
              amount: details.amount,
              suggestion: current.result.forecast?.suggestion,
            })}
          />
        </div>
      </header>
      <main className="app-main mx-auto max-w-[960px] pb-6 sm:pb-8">
        <section id="search" className="scroll-mt-4" aria-labelledby="search-title">
          {status !== 'ready' && (
            <p role="status" className="search-result-width pt-3 text-sm text-[var(--muted)]">
              {status === 'loading'
                ? 'Обновляем прогноз…'
                : `${refreshMessage} Последний расчёт ${new Intl.DateTimeFormat('ru-RU', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: 'Europe/Moscow',
                  }).format(new Date(current.calculatedAt))} (мск).`}
            </p>
          )}
          <PriceCheckResults
            {...details}
            animateEntry={animateEntry}
            ownCheck={false}
            result={current.result}
            sharePath={`/forecast/${id}`}
            onEdit={() => openForm(false)}
            onCheckAnother={() => openForm(true)}
          />
        </section>
        <LegalFooter />
      </main>
    </>
  );
}
