'use client';
import Image from 'next/image';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FlightResultCard, FlightResultLeg } from './flight-result-card';
import { startWidget, type Snapshot } from '@/lib/white-label-widget';
import { WhiteLabelFilters } from './white-label-filters';
import { AirlineLogo } from './airline-logo';
import { Button } from './ui/button';
import { useTicketPopup } from './white-label-popup';
import type { TicketInput } from '@/lib/demo-data';
import {
  forecastInput,
  purchaseSearch,
  dayOffset,
  carrierCode,
  filterOffers,
  type Filters,
} from '@/lib/white-label';
import styles from './white-label-results.module.css';

const money = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
});
import { widgetUrl } from '@/lib/home-search';
export function WhiteLabelResults({ input, code }: { input: TicketInput; code: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const roundTrip = Boolean(input.returnDate);
  const year = Number(input.departureDate.slice(0, 4));
  const popup = useTicketPopup();
  const [snapshot, setSnapshot] = useState<Snapshot>({ cards: [], state: 'loading' });
  const list = useRef<HTMLUListElement>(null);
  const position = useRef<{ element: Element; offset: number } | null>(null);
  useEffect(() => {
    const widget = frame.current!;
    let stop: (() => void) | undefined;
    function load() {
      stop?.();
      const doc = widget.contentDocument;
      if (!doc?.getElementById('tpwl-search')) {
        setSnapshot({ cards: [], state: 'error', message: 'Не удалось загрузить поиск.' });
        return;
      }
      stop = startWidget(doc, roundTrip, (next) => {
        const element = Array.from(list.current?.children ?? []).find(
          (el) => el.getBoundingClientRect().bottom > 0,
        );
        position.current = element
          ? { element, offset: element.getBoundingClientRect().top }
          : null;
        setSnapshot(next);
      });
    }
    widget.addEventListener('load', load);
    widget.src = widgetUrl(code);
    return () => {
      widget.removeEventListener('load', load);
      stop?.();
    };
  }, [code, roundTrip]);
  useLayoutEffect(() => {
    const anchor = position.current;
    if (anchor?.element.isConnected)
      window.scrollBy({
        top: anchor.element.getBoundingClientRect().top - anchor.offset,
        behavior: 'instant',
      });
    position.current = null;
  }, [snapshot]);
  const [filters, setFilters] = useState<Filters>({});
  const { state, message } = snapshot;
  const cards = filterOffers(snapshot.cards, filters);
  const firstTransfer = cards.findIndex((card) =>
    card.legs.some((leg) => leg.stops !== null && leg.stops > 0),
  );
  const hasDirect = cards.some((card) => card.legs.every((leg) => leg.stops === 0));
  return (
    <section className="ticket-results search-result-width mt-1">
      {state === 'loading' && (
        <div role="progressbar" aria-label="Ищем билеты" className={styles.progress} />
      )}
      {state !== 'loading' && state !== 'complete' && (
        <p role="status" className="ticket-count">
          {state === 'empty'
            ? 'Билетов не найдено'
            : state === 'partial'
              ? 'Показаны не все билеты'
              : 'Ошибка поиска'}
          {message && <> {message}</>}
        </p>
      )}
      {snapshot.cards.length > 0 && (
        <WhiteLabelFilters cards={snapshot.cards} filters={filters} onChange={setFilters} />
      )}
      <div className={styles.resultCount} data-visible={snapshot.cards.length !== cards.length}>
        <div className={styles.summary}>
          <div className={styles.summaryRow}>
            <span role="status">
              Показано {cards.length} из {snapshot.cards.length}
            </span>
            <button
              type="button"
              onClick={() => setFilters({})}
              disabled={snapshot.cards.length === cards.length}
            >
              Сбросить фильтры
            </button>
          </div>
        </div>
      </div>
      {snapshot.cards.length > 0 && !cards.length && (
        <p role="status">По этим фильтрам билетов нет. Попробуйте изменить условия.</p>
      )}
      <ul ref={list} className="grid grid-cols-1 gap-3">
        {cards.map((card, index) => {
          const { id, price, legs } = card;
          const fare = forecastInput(card, input);
          const purchaseUrl =
            '/flights/white-label/purchase?flightSearch=' +
            purchaseSearch(input, card).split('/').at(-1);
          const airline = legs[0].airline;
          const singleAirline = legs.every((leg) => leg.airline === airline);
          return (
            <li
              key={id}
              className={styles.offer}
              data-direct={legs.every((leg) => leg.stops === 0)}
            >
              {hasDirect && index === firstTransfer && (
                <p className={styles.transition}>
                  <Image
                    src="/state-illustrations/flight-transfer.webp"
                    alt=""
                    width={540}
                    height={180}
                    unoptimized
                  />
                  <span>
                    <strong>Дальше — рейсы с пересадками.</strong> Прогнозы доступны только для
                    прямых перелётов.
                  </span>
                </p>
              )}
              <FlightResultCard
                label={'Билет ' + (index + 1)}
                price={money.format(price)}
                openDetails={
                  <button
                    type="button"
                    className={styles.detailTrigger}
                    aria-label={'Открыть детали билета ' + (index + 1)}
                    onClick={(e) =>
                      popup.open({
                        input,
                        card,
                        purchaseUrl,
                        trigger: e.currentTarget,
                        showForecast: false,
                      })
                    }
                  />
                }
                priceNote={
                  singleAirline && (
                    <div className={styles.carrier}>
                      <span>{airline || 'Авиакомпания не указана'}</span>
                      <AirlineLogo code={carrierCode(airline)} />
                    </div>
                  )
                }
                actions={
                  <div className={styles.actions}>
                    {fare && (
                      <Button
                        type="button"
                        size="default"
                        onClick={(e) =>
                          popup.open({
                            input,
                            card,
                            purchaseUrl,
                            trigger: e.currentTarget,
                            showForecast: true,
                          })
                        }
                      >
                        Прогноз цены
                      </Button>
                    )}
                    <Button asChild size="default" variant="highlight">
                      <a
                        href={purchaseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Купить билет на Авиасейлс"
                      >
                        Купить
                      </a>
                    </Button>
                  </div>
                }
              >
                {legs.map((leg, i) => {
                  const offset = dayOffset(leg.dates, year);
                  return (
                    <FlightResultLeg
                      hideAirline={singleAirline}
                      key={i}
                      label={roundTrip ? (i ? 'Обратно' : 'Туда') : undefined}
                      origin={leg.airports[0] ?? '—'}
                      destination={leg.airports.length > 1 ? leg.airports.at(-1)! : '—'}
                      time={
                        leg.times.length === 2 ? (
                          <>
                            {leg.times.join(' – ')}
                            {offset !== null && offset > 0 && (
                              <sup
                                className="ticket-day-offset"
                                aria-label={'Прилёт через ' + offset + ' дн.'}
                              >
                                +{offset}
                              </sup>
                            )}
                          </>
                        ) : (
                          'Время не указано'
                        )
                      }
                      details={[
                        leg.duration,
                        leg.stops === 0
                          ? 'Прямой'
                          : leg.stops === null
                            ? 'Пересадки не указаны'
                            : leg.stops === 1
                              ? '1 пересадка'
                              : leg.stops < 5
                                ? leg.stops + ' пересадки'
                                : leg.stops + ' пересадок',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      airline={{
                        name: leg.airline || 'Авиакомпания не указана',
                        code: carrierCode(leg.airline),
                      }}
                    />
                  );
                })}
              </FlightResultCard>
            </li>
          );
        })}
      </ul>
      {popup.dialog}
      <iframe ref={frame} title="Поиск билетов" hidden />
    </section>
  );
}
