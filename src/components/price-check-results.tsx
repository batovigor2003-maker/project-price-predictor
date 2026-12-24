import { trackGoal } from '@/lib/attribution';
import { ArrowRight, ArrowRightLeft, Check, Clock } from 'lucide-react';
import type { CSSProperties, Ref } from 'react';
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
}: {
  origin: AirportOption;
  destination: AirportOption;
  dates: FlightDates;
  airline: { code: string; name: string };
  amount: number;
  result: PriceCheckResult;
  headingRef?: Ref<HTMLHeadingElement>;
  sharePath?: string;
  showShareHint?: boolean;
  prepareShare?: () => Promise<{ sharePath?: string; notice?: string } | undefined>;
  onEdit: () => void;
  onCheckAnother: () => void;
}) {
  const RouteArrow = dates.returnDate ? ArrowRightLeft : ArrowRight;

  return (
    <div className="search-result-width grid gap-1.5 sm:gap-3">
      <div className="price-check-result-viewport flex flex-col gap-3">
        <header className="state-enter relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b border-[var(--line)] py-3">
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
          <EditFlightButton onClick={onEdit} />
        </header>
        <ForecastAdvice forecast={result.forecast} />
        <ForecastCard amount={amount} result={result} />
        <ForecastShareActions
          showHint={showShareHint}
          sharePath={result.forecast ? sharePath : undefined}
          prepareShare={result.forecast ? prepareShare : undefined}
        >
          <Button
            asChild
            variant="highlight"
            size="lg"
            className="w-full px-2 text-center leading-5 hover:bg-[var(--cta)] sm:px-4"
          >
            <a
              onClick={() => trackGoal('aviasales_click')}
              href={aviasalesSearchUrl({
                originCode: origin.code,
                destinationCode: destination.code,
                ...dates,
              })}
              target="_blank"
              rel="noopener noreferrer"
            >
              Купить билет на Авиасейлс
            </a>
          </Button>
        </ForecastShareActions>
      </div>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full border-transparent bg-[#e0e7fc] hover:bg-[#d6e0fb]"
        onClick={onCheckAnother}
      >
        Проверить другой билет
      </Button>
    </div>
  );
}

function ForecastCard({ amount, result }: { amount: number; result: PriceCheckResult }) {
  const { forecast, historicalRange } = result;

  return (
    <section
      className="result-card price-forecast-card state-enter"
      aria-label="Цена и вероятность снижения"
    >
      {forecast && (
        <div className="text-center">
          <h2 className="mb-4 text-base font-semibold leading-snug">
            Вероятность снижения цены до вылета
          </h2>
          <div
            className="price-forecast-gauge mx-auto w-[6.25rem] max-w-full"
            role="img"
            aria-label={`Вероятность снижения цены до вылета — ${forecast.dropProbability}%`}
          >
            <svg
              viewBox="0 0 100 55"
              className="price-forecast-gauge-arc"
              fill="none"
              strokeWidth="7"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M 5 50 A 45 45 0 0 1 95 50" stroke="var(--line)" />
              {forecast.dropProbability > 0 && (
                <path
                  d="M 5 50 A 45 45 0 0 1 95 50"
                  stroke="var(--brand)"
                  pathLength="100"
                  strokeDasharray={`${forecast.dropProbability} 100`}
                />
              )}
            </svg>
            <span className="relative text-xl font-medium leading-none tabular-nums">
              {forecast.dropProbability}%
            </span>
          </div>
        </div>
      )}
      <div className={forecast ? 'mt-5 border-t border-[var(--line)] pt-5' : undefined}>
        {historicalRange ? (
          <HistoricalPrices amount={amount} range={historicalRange} />
        ) : (
          <p className="text-sm text-[var(--muted)]">
            Ваша цена{' '}
            <strong className="ml-1 font-medium text-[var(--ink)]">
              <HistoricalPrice amount={amount} />
            </strong>
          </p>
        )}
      </div>
    </section>
  );
}

function ForecastAdvice({ forecast }: { forecast: PriceCheckResult['forecast'] }) {
  if (!forecast)
    return <p className="text-sm text-[var(--muted)]">Для этого билета пока нет прогноза.</p>;

  const shouldWait = forecast.suggestion === 'Wait';
  const AdviceIcon = shouldWait ? Clock : Check;

  return (
    <div className="px-3 py-2 text-center">
      <span
        className={`mx-auto mb-2 grid size-12 place-items-center rounded-full ${shouldWait ? 'bg-[#e0e7fc] text-[var(--brand)]' : 'bg-[#d9efe3] text-[#226442]'}`}
        aria-hidden="true"
      >
        <AdviceIcon className="size-6" />
      </span>
      <h2 className="text-xl font-semibold leading-snug">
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
  const singlePrice = min === max;
  const percent = singlePrice
    ? 50
    : Math.max(0, Math.min(100, ((amount - min) / (max - min)) * 100));

  return (
    <>
      <h2 className="text-center text-base font-semibold leading-snug">
        Исторический диапазон цен
      </h2>
      <div
        className="price-history"
        style={{ '--history-position': `${percent}%` } as CSSProperties}
      >
        <div className="price-history-value text-center tabular-nums">
          <p className="text-lg font-medium leading-tight">
            <HistoricalPrice amount={amount} />
          </p>
          <p className="text-xs text-[var(--muted)]">Ваша цена</p>
        </div>
        {!singlePrice && (
          <div className="price-history-track" aria-hidden="true">
            <span />
            <span />
            <span />
            <span className="price-history-marker" />
          </div>
        )}
      </div>
      {!singlePrice && amount < min && (
        <p className="mt-2 text-xs text-[var(--muted)]">Цена ниже исторического диапазона</p>
      )}
      {!singlePrice && amount > max && (
        <p className="mt-2 text-xs text-[var(--muted)]">Цена выше исторического диапазона</p>
      )}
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
