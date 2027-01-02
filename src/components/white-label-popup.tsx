import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { FlightSheet } from './flight-sheet';
import { ForecastShareActions } from './forecast-share-actions';
import { forecastSharePath } from '@/lib/home-search';
import { createPriceCheckRequester } from '@/lib/forecast-captcha-client';
import type { PriceCheckResponse } from '@/lib/price-check';
import { ForecastCard, PurchaseDisclosure, PurchaseLabel } from './price-check-results';
import { Button } from './ui/button';
import { AirlineLogo } from './airline-logo';
import { carrierCode, forecastInput, type Card } from '@/lib/white-label';
import type { TicketInput } from '@/lib/demo-data';
import { localAirportOptions } from '@/lib/airport-options';
import styles from './white-label-results.module.css';

type Popup = {
  trigger: HTMLButtonElement;
  card: Card & { bagSelected: boolean };
  input: TicketInput;
  purchaseUrl: string;
  showForecast: boolean;
};
const rubles = (price: number) => price.toLocaleString('ru-RU') + ' ₽';

function Condition({ label, value }: { label: string; value: boolean | null }) {
  return (
    <p className={styles.condition} data-available={value === true}>
      {value === true ? (
        <Check size={18} aria-hidden className="text-[var(--success)]" />
      ) : value === false ? (
        <X size={18} aria-hidden />
      ) : (
        <span aria-hidden>·</span>
      )}
      {label}
    </p>
  );
}

function Itinerary({ leg }: { leg: Card['legs'][number] }) {
  const [origin, destination] = [leg.airports[0], leg.airports.at(-1)];
  const [from, to] = leg.cities;
  const airportName = (code?: string) =>
    code &&
    localAirportOptions(code, true)
      .find((a) => a.code === code)
      ?.label.split(' — ')
      .at(-1);
  return (
    <section className={styles.detailCard}>
      <div className={styles.carrierDetail}>
        <AirlineLogo code={carrierCode(leg.airline)} />
        <strong>
          {[...new Set(leg.carriers)].join(' · ') || leg.airline || 'Авиакомпания не указана'}
        </strong>
      </div>
      <p className={styles.muted}>
        {leg.duration ?? 'Время в пути не указано'} ·{' '}
        {leg.stops === 0
          ? 'Прямой'
          : leg.stops === null
            ? 'Пересадки не указаны'
            : leg.stops === 1
              ? '1 пересадка'
              : leg.stops + ' пересадки'}
      </p>
      {[origin, destination].map((code, index) => {
        const sourceName = leg.airportLabels[index];
        const airport =
          sourceName && sourceName !== leg.cities[index] ? sourceName : airportName(code);
        return (
          <div className={styles.point} key={index}>
            <div>
              <strong>{leg.times[index] ?? '—'}</strong>
              <p className={styles.muted}>{leg.dates[index]}</p>
            </div>
            <div>
              <strong>{index ? (to ?? destination) : (from ?? origin)}</strong>
              <p className={styles.muted}>
                {[airport !== leg.cities[index] && airport, code].filter(Boolean).join(', ')}
              </p>
            </div>
          </div>
        );
      })}
      {leg.airports.length > 2 && (
        <p className={styles.muted}>Пересадки · {leg.airports.slice(1, -1).join(' → ')}</p>
      )}
    </section>
  );
}

function TicketDetails({ popup, close }: { popup: Popup; close: () => void }) {
  const { card, input, trigger, purchaseUrl } = popup;
  const [bag, setBag] = useState(card.bagSelected);
  const [showForecast, setShowForecast] = useState(popup.showForecast);
  const block = useRef<HTMLDivElement>(null);
  const amount = card.price + ((bag ? 1 : 0) - (card.bagSelected ? 1 : 0)) * (card.baggage ?? 0);
  const fare = forecastInput(card, input);
  const { conditions } = card;
  const [check] = useState(() => createPriceCheckRequester(undefined, undefined, false));
  const [outcome, setOutcome] = useState<{ result?: PriceCheckResponse; notice?: string } | null>(
    null,
  );
  const sharePath = forecastSharePath(outcome?.result);
  useEffect(() => {
    if (!showForecast) return;
    const request = forecastInput(card, input);
    if (!request) return;
    const controller = new AbortController();
    void check(request, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setOutcome(value);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setOutcome({
            notice: 'Не удалось получить прогноз. Поделиться можно после получения прогноза.',
          });
      });
    return () => controller.abort();
  }, [showForecast, card, input, check]);
  useLayoutEffect(() => {
    if (!showForecast || !block.current) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const container = block.current.parentElement;
    if (!container) return;
    const frame = requestAnimationFrame(() => {
      container.scrollTo({ top: container.scrollHeight, behavior: reduced ? 'instant' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [showForecast, outcome]);
  const purchase = (
    <Button
      asChild
      variant="highlight"
      size="default"
      className={showForecast ? 'w-full text-right' : ''}
    >
      <a
        className={showForecast ? styles.fullPurchase : undefined}
        href={purchaseUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Купить билет на Авиасейлс"
      >
        {showForecast ? <PurchaseLabel compact /> : 'Купить'}
      </a>
    </Button>
  );
  return (
    <FlightSheet
      className={styles.sheet + ' ' + styles.ticketSheet}
      title="Детали билета"
      titleId="white-label-ticket-title"
      closeLabel="Закрыть"
      trigger={trigger}
      onClose={close}
      footer={
        showForecast ? (
          <ForecastShareActions
            sharePath={sharePath}
            track={false}
            showDisabledShare
            disclosure={<PurchaseDisclosure />}
          >
            {purchase}
          </ForecastShareActions>
        ) : (
          <div className="grid gap-2">
            <div className={styles.actions}>
              {fare && (
                <Button type="button" onClick={() => setShowForecast(true)}>
                  Прогноз цены
                </Button>
              )}
              {purchase}
            </div>
            <PurchaseDisclosure />
          </div>
        )
      }
    >
      <div className={styles.details}>
        <section className={styles.detailCard}>
          <div className={styles.priceLine}>
            <h3>Тариф</h3>
            <strong>{rubles(amount)}</strong>
          </div>
          <Condition
            label={
              conditions.handLuggage
                ? 'Ручная кладь ' +
                  conditions.handLuggage +
                  (conditions.dimensions ? ' · ' + conditions.dimensions : '')
                : 'Ручная кладь не указана'
            }
            value={conditions.handLuggage ? true : null}
          />
          <Condition
            label={
              bag || card.included
                ? 'Багаж включён' + (conditions.checkedBag ? ' · ' + conditions.checkedBag : '')
                : card.baggage !== null
                  ? 'Без багажа'
                  : 'Багаж не указан'
            }
            value={bag || card.included ? true : card.baggage === null ? null : false}
          />
          <Condition
            label={
              conditions.exchange === null
                ? 'Обмен не указан'
                : conditions.exchange
                  ? 'С обменом'
                  : 'Без обмена'
            }
            value={conditions.exchange}
          />
          <Condition
            label={
              conditions.refund === null
                ? 'Возврат не указан'
                : conditions.refund
                  ? 'С возвратом'
                  : 'Не возмещается'
            }
            value={conditions.refund}
          />
          {Boolean(card.baggage) && (
            <label className={styles.bagToggle}>
              Добавить багаж <strong>+{rubles(card.baggage!)}</strong>
              <input
                type="checkbox"
                role="switch"
                checked={bag}
                onChange={(e) => {
                  setBag(e.target.checked);
                }}
              />
            </label>
          )}
        </section>
        {card.legs.map((leg, i) => (
          <div key={i} className={styles.route}>
            <h3>
              {leg.cities[0] ?? leg.airports[0]} — {leg.cities[1] ?? leg.airports.at(-1)}
            </h3>
            <Itinerary leg={leg} />
          </div>
        ))}
        {showForecast && fare && (
          <div ref={block} className={'price-check-results-shell ' + styles.forecast}>
            {outcome?.result ? (
              <>
                {card.baggage ? <p className={styles.muted}>Прогноз без доплаты за багаж</p> : null}
                <ForecastCard
                  amount={Number(fare.price)}
                  result={outcome.result}
                  adviceRef={null}
                />
                {outcome.result.forecast && !sharePath && (
                  <p role="status">Ссылка на прогноз временно недоступна.</p>
                )}
              </>
            ) : (
              <p role="status">{outcome?.notice ?? 'Получаем прогноз…'}</p>
            )}
            {outcome?.notice && (
              <Button
                type="button"
                onClick={() => {
                  setShowForecast(false);
                  setOutcome(null);
                }}
              >
                Вернуться к билету
              </Button>
            )}
          </div>
        )}
      </div>
    </FlightSheet>
  );
}

export function useTicketPopup() {
  const [popup, setPopup] = useState<Popup | null>(null);
  return {
    open: setPopup,
    dialog: popup && <TicketDetails popup={popup} close={() => setPopup(null)} />,
  };
}
