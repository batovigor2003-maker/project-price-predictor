import {
  countJourneyStage,
  countEvent,
  trackGoal,
  trackVisibleAdvice,
  observeVisibleAdvice,
} from '@/lib/attribution';
import { useConsent } from './analytics';
import { ArrowRight, ArrowRightLeft, Check, Clock } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type Ref } from 'react';
import type { AirportOption } from '@/lib/airport-options';
import { flightDateLabel } from '@/lib/flight-date-label';
import {
  aviasalesSearchUrl,
  type HistoricalPriceRange,
  type PriceCheckResult,
} from '@/lib/price-check';
import type { FlightDates } from './flight-date-calendar';
import { ForecastShareActions } from './forecast-share-actions';
import { AirlineLogo } from './airline-logo';
import { EditFlightButton } from './flight-result-card';
import { ForecastBanner } from './forecast-banner';
import { Button } from './ui/button';

const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function PriceCheckResults({
  origin,
  destination,
  dates,
  airline,
  amount,
  result,
  headingRef,
  onEdit,
  onCheckAnother,
  sharePath,
  prepareShare,
  showShareHint,
  ownCheck,
  animateEntry,
}: {
  origin: AirportOption;
  destination: AirportOption;
  dates: FlightDates;
  airline: { code: string; name: string };
  amount: number;
  result: PriceCheckResult | null;
  headingRef?: Ref<HTMLHeadingElement>;
  sharePath?: string;
  showShareHint?: boolean;
  ownCheck: boolean;
  animateEntry: boolean;
  prepareShare?: () => Promise<{ sharePath?: string; notice?: string } | undefined>;
  onEdit: () => void;
  onCheckAnother: () => void;
}) {
  const route = { originCode: origin.code, destinationCode: destination.code, ...dates };
  const search = aviasalesSearchUrl(route);
  const query = new URLSearchParams({
    originCode: route.originCode,
    destinationCode: route.destinationCode,
    departureDate: route.departureDate,
    ...(route.returnDate ? { returnDate: route.returnDate } : {}),
  }).toString();
  const [partner, setPartner] = useState<{ search: string; url: string }>();
  const ready = Boolean(result);
  const { decision } = useConsent();
  const advice = useRef<HTMLHeadingElement>(null);
  const recorded = useRef(false);
  const ownAdvice = ownCheck && Boolean(result?.forecast);
  const allowed = Boolean(decision?.analyticsUntil);
  useEffect(() => {
    const heading = advice.current;
    if (!heading || !ownAdvice || recorded.current) return;
    return observeVisibleAdvice(heading, () => {
      countJourneyStage('advice');
      if (allowed && window.ym) {
        recorded.current = true;
        trackVisibleAdvice();
      }
    });
  }, [ownAdvice, allowed]);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    fetch('/api/aviasales?' + query, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && data?.url && data.url !== search) {
          setPartner({ search, url: data.url });
        }
      })
      .catch(() => {
        // The direct search stays available if the partner service fails.
      });
    return () => controller.abort();
  }, [ready, query, search]);
  const partnerLink = partner && partner.search === search ? partner.url : undefined;

  const RouteArrow = dates.returnDate ? ArrowRightLeft : ArrowRight;

  return (
    <div className={`search-result-width grid gap-2 ${animateEntry ? 'forecast-entry' : ''}`}>
      <div className="price-check-result-viewport grid gap-3">
        <header className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-3">
          <div className="min-w-0">
            <p className="mb-1.5 flex items-center gap-1.5 text-sm leading-5 text-[var(--muted)]">
              <AirlineLogo code={airline.code} />
              <span className="min-w-0 break-words">{airline.name}</span>
            </p>
            <h1
              id="search-title"
              ref={headingRef}
              tabIndex={-1}
              className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 break-words text-xl font-semibold leading-tight"
            >
              <span className="inline-flex max-w-full items-baseline gap-2">
                <span className="min-w-0">{origin.city ?? origin.label}</span>
                <RouteArrow className="size-4 shrink-0 self-center" aria-hidden="true" />
              </span>
              <span className="max-w-full">{destination.city ?? destination.label}</span>
            </h1>
            <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
              {origin.code} {dates.returnDate ? '↔' : '→'} {destination.code}
            </p>
            <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
              {flightDateLabel(dates.departureDate)}
              {dates.returnDate && ` — ${flightDateLabel(dates.returnDate)}`}
            </p>
          </div>
          {result && <EditFlightButton onClick={onEdit} />}
        </header>
        {result ? (
          <>
            <ForecastWithNotice amount={amount} result={result} adviceRef={advice} />
            <ForecastShareActions
              disclosure={<PurchaseDisclosure />}
              showHint={showShareHint}
              sharePath={result.forecast ? sharePath : undefined}
              prepareShare={result.forecast ? prepareShare : undefined}
            >
              <Button
                asChild
                variant="highlight"
                size="lg"
                className="purchase-link relative w-full overflow-hidden px-4 text-center hover:bg-[var(--cta)]"
              >
                <a
                  data-tooltip-ignore="true"
                  onClick={() => {
                    countJourneyStage('buy');
                    countEvent(partnerLink ? 'purchase_partner' : 'purchase_direct');
                    trackGoal('aviasales_click');
                  }}
                  href={partnerLink ?? search}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <PurchaseLabel />
                </a>
              </Button>
            </ForecastShareActions>
            <ForecastBanner />
          </>
        ) : (
          <div className="result-card forecast-loading" role="status">
            <span className="forecast-plane" aria-hidden="true" />
            <p className="text-lg font-semibold">
              Проверяем цену
              <span className="forecast-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </p>
          </div>
        )}
      </div>
      {result && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full border-transparent bg-[var(--check-wait)]"
          onClick={onCheckAnother}
        >
          Проверить другой билет
        </Button>
      )}
    </div>
  );
}

function probabilityColor(probability: number) {
  if (probability <= 30) return 'var(--check-red)';
  if (probability < 70) return 'var(--check-yellow)';
  return 'var(--check-green)';
}

export function ProbabilityTrack({ probability }: { probability: number }) {
  return (
    <div
      className="probability-track"
      style={
        {
          '--probability-color': probabilityColor(probability),
        } as CSSProperties
      }
      aria-hidden="true"
    >
      {Array.from({ length: 10 }, (_, index) => (
        <span
          key={index}
          style={
            {
              '--fill': `${Math.max(0, Math.min(100, (probability - index * 10) * 10))}%`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

export function PriceHistoryTrack({ percent }: { percent: number }) {
  return (
    <div
      className="price-history-track"
      style={{ '--history-position': `${percent}%` } as CSSProperties}
      aria-hidden="true"
    >
      <span />
      <span />
      <span />
      <span className="price-history-marker" />
    </div>
  );
}

export function ForecastWithNotice(props: React.ComponentProps<typeof ForecastCard>) {
  return (
    <div className="grid gap-2">
      <ForecastCard {...props} />
      {props.result.forecast && (
        <p className="text-center text-xs text-[var(--disclosure-color)]">
          Прогноз носит рекомендательный характер, не гарантирует изменения цены.
        </p>
      )}
    </div>
  );
}

export function ForecastCard({
  amount,
  result,
  adviceRef,
}: {
  amount: number;
  result: PriceCheckResult;
  adviceRef: Ref<HTMLHeadingElement>;
}) {
  const { forecast, historicalRange } = result;

  return (
    <section className="result-card price-forecast-card" aria-label="Цена и вероятность снижения">
      {forecast ? (
        <ForecastAdvice shouldWait={forecast.suggestion === 'Wait'} adviceRef={adviceRef} />
      ) : (
        <p className="text-center text-base font-semibold">Для этого билета пока нет прогноза.</p>
      )}
      <div className="forecast-metrics">
        {forecast && (
          <div className="forecast-metric">
            <strong>{forecast.dropProbability}%</strong>
            <p>
              Вероятность снижения цены <span className="inline-block">до вылета</span>
            </p>
            <ProbabilityTrack probability={forecast.dropProbability} />
            <p>
              {forecast.suggestion === 'Buy' ? 'Цена вряд ли снизится' : 'Цена может снизиться'}
            </p>
          </div>
        )}
        <div className="forecast-metric">
          <strong>
            <HistoricalPrice amount={amount} />
          </strong>
          <p>
            Цена <span className="inline-block">найденного билета</span>
          </p>
          {historicalRange && historicalRange.min < historicalRange.max && (
            <HistoricalPrices amount={amount} range={historicalRange} />
          )}
        </div>
      </div>
    </section>
  );
}

export function PurchaseLabel({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <span className="grid text-center leading-tight">
        <span>Купить</span>
        <span className="text-xs font-normal">на Авиасейлс</span>
      </span>
    );
  }
  return (
    <span className="grid">
      <span className="text-[length:var(--check-value)] leading-tight">Купить билет</span>
      <span className="text-sm font-normal leading-tight">на Авиасейлс</span>
    </span>
  );
}

export function ForecastAdvice({
  shouldWait,
  adviceRef,
}: {
  shouldWait: boolean;
  adviceRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="px-3 py-2 text-center">
      {shouldWait ? (
        <span
          className="mx-auto mb-2 grid size-12 place-items-center rounded-full bg-[var(--check-wait)] text-[var(--brand)]"
          aria-hidden="true"
        >
          <Clock className="size-6" />
        </span>
      ) : (
        <span
          className="purchase-badge mx-auto mb-2 grid size-12 place-items-center"
          aria-hidden="true"
        >
          <Check className="size-6" />
          {Array.from({ length: 12 }, (_, index) => (
            <span key={index} style={{ transform: `rotate(${index * 30}deg)` }}>
              <i />
            </span>
          ))}
        </span>
      )}
      <h2 ref={adviceRef} className="text-xl font-semibold leading-snug">
        {shouldWait ? 'Можно подождать' : 'Лучше купить сейчас'}
      </h2>
      <p className="mt-0.5 text-sm leading-5 text-[var(--muted)]">
        {shouldWait ? 'Цена может снизиться' : 'Снижение цены маловероятно'}
      </p>
    </div>
  );
}

function HistoricalPrices({
  amount,
  range: { min, max },
}: {
  amount: number;
  range: HistoricalPriceRange;
}) {
  const percent = Math.max(0, Math.min(100, ((amount - min) / (max - min)) * 100));
  const comparison =
    amount < min ? 'Дешевле обычного' : amount > max ? 'Дороже обычного' : 'Обычная цена';

  return (
    <>
      <PriceHistoryTrack percent={percent} />
      <p>
        {comparison} <span className="block">для этого рейса</span>
      </p>
    </>
  );
}

function HistoricalPrice({ amount }: { amount: number }) {
  return rubles.formatToParts(amount).map(({ type, value }, index) =>
    type === 'currency' ? (
      <span key={index} className="font-[system-ui]">
        {value}
      </span>
    ) : (
      value
    ),
  );
}

export function PurchaseDisclosure() {
  return (
    <div className="purchase-disclosure text-center text-xs text-[var(--disclosure-color)]">
      <div className="tp-advertiser-info" />
      <p>Реклама. Go Travel Un Limited. ИНН 9909520797</p>
    </div>
  );
}
