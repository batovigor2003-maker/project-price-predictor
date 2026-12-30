'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Minus, Plus } from 'lucide-react';
import { AirportField } from './airport-field';
import { localAirportOptions, type AirportOption } from '@/lib/airport-options';
import { Button } from './ui/button';
import { FlightDateCalendar, type DateFieldName, type FlightDates } from './flight-date-calendar';
import { FlightDateField } from './flight-date-field';
import { EditFlightButton, FlightResultHeading } from './flight-result-card';
import { FeedbackButton } from './feedback-button';
import { FlightSheet } from './flight-sheet';
import { FeaturedRoutes } from './featured-routes';
import { HomeStories } from './home-stories';
import { cities, cityName, cabinClasses, type TicketInput } from '@/lib/demo-data';
import { flightDateLabel } from '@/lib/flight-date-label';
import type { StoryRoute } from '@/lib/home-stories';
import type { Flight } from '@/lib/search-contract';
import { TicketResults } from './ticket-results';
import { StateActions, StateScreen } from './search-states';
import { countJourneyStage, countSubmission } from '@/lib/attribution';
import { useFlightSearch } from './use-flight-search';

const classNames: Record<string, string> = {
  economy: 'Эконом',
  comfort: 'Комфорт',
  business: 'Бизнес',
  first: 'Первый класс',
};
const fromTicket = (ticket: Flight): TicketInput => ({
  originCode: ticket.originCode,
  destinationCode: ticket.destinationCode,
  departureDate: ticket.departureDate,
  returnDate: ticket.returnDate,
  adults: ticket.adults,
  children: ticket.children,
  infants: ticket.infants,
  cabinClass: ticket.cabinClass,
});

type RouteField = 'originCode' | 'destinationCode';

function routeOptions(input: Pick<TicketInput, RouteField>) {
  const option = (code: string) =>
    localAirportOptions(code).find((candidate) => candidate.code === code) ?? null;
  return { originCode: option(input.originCode), destinationCode: option(input.destinationCode) };
}

export function FlightApp({
  tickets,
  liveDepartureDate,
}: {
  tickets: Flight[];
  liveDepartureDate: string | null;
}) {
  const liveSearch = liveDepartureDate !== null;
  const modeLabel = liveSearch ? 'Тестовый поиск билетов' : 'Демо на тестовых данных';
  const initialForm = {
    ...fromTicket(tickets.find((ticket) => ticket.returnDate === null) ?? tickets[0]),
    returnDate: null,
    ...(liveDepartureDate && {
      departureDate: liveDepartureDate,
      adults: 1,
      children: 0,
      infants: 0,
      cabinClass: 'economy',
    }),
  };
  const [form, setForm] = useState<TicketInput>(initialForm);
  const [airports, setAirports] = useState(() => routeOptions(initialForm));
  const { state, reset, submit } = useFlightSearch();
  const previousStatus = useRef(state.status);
  const [calendar, setCalendar] = useState<{
    field: DateFieldName;
    trigger: HTMLButtonElement;
  } | null>(null);
  const [passengerTrigger, setPassengerTrigger] = useState<HTMLButtonElement | null>(null);
  const featured = tickets.filter((_, index) => index % 10 === 0);
  const cabinName =
    liveSearch && form.cabinClass === 'comfort' ? 'Премиум-эконом' : classNames[form.cabinClass];
  const passengerCount = form.adults + form.children + form.infants;
  const passengerWord =
    passengerCount % 100 >= 11 && passengerCount % 100 <= 14
      ? 'пассажиров'
      : passengerCount % 10 === 1
        ? 'пассажир'
        : passengerCount % 10 >= 2 && passengerCount % 10 <= 4
          ? 'пассажира'
          : 'пассажиров';

  useEffect(() => {
    if (previousStatus.current === state.status) return;
    const previous = previousStatus.current;
    previousStatus.current = state.status;
    if (previous === 'idle' || state.status === 'idle')
      window.scrollTo({ top: 0, behavior: 'instant' });
    document.getElementById('search-title')?.focus({ preventScroll: true });
  }, [state.status]);

  const set = <K extends keyof TicketInput>(key: K, value: TicketInput[K]) => {
    setForm((previous) => {
      const next = { ...previous, [key]: value };
      if (key === 'adults') next.infants = Math.min(next.infants, Number(value));
      return next;
    });
    if (state.status === 'idle' && state.invalid) reset();
  };

  function selectAirport(field: RouteField, option: AirportOption | null) {
    setAirports((previous) => ({ ...previous, [field]: option }));
    set(field, option?.code ?? '');
  }

  function confirmDates(dates: FlightDates) {
    setForm((previous) => ({ ...previous, ...dates }));
    if (state.status === 'idle' && state.invalid) reset();
  }

  function findAnotherFlight() {
    reset();
    setForm(initialForm);
    setAirports(routeOptions(initialForm));
  }

  function selectTicket(ticket: Flight) {
    const input = liveSearch
      ? { ...initialForm, originCode: ticket.originCode, destinationCode: ticket.destinationCode }
      : fromTicket(ticket);
    setForm(input);
    setAirports(routeOptions(input));
    void submit(input);
  }

  function selectStoryRoute(route: StoryRoute) {
    setForm((previous) => ({ ...previous, ...route }));
    setAirports(routeOptions(route));
    if (state.status === 'idle' && state.invalid) reset();
    document.getElementById('search-title')?.focus({ preventScroll: true });
    document.getElementById('search')?.scrollIntoView({ behavior: 'instant' });
  }

  const findAnotherAction = { label: 'Найти другой рейс', onClick: findAnotherFlight };

  function searchFeedback() {
    switch (state.status) {
      case 'loading_flights':
      case 'loading_forecast':
        return <StateScreen kind={state.status} />;
      case 'no_flights':
        return (
          <StateScreen
            kind={state.status}
            actions={<StateActions primary={{ label: 'Изменить поиск', onClick: reset }} />}
          />
        );
      case 'network_error':
      case 'service_error':
        return (
          <StateScreen
            kind={state.status}
            actions={
              <StateActions
                primary={{
                  label: 'Попробовать ещё раз',
                  onClick: () => void submit(state.input, state.stage),
                }}
                secondary={findAnotherAction}
              />
            }
          />
        );
      default:
        return null;
    }
  }

  const idle = state.status === 'idle';
  const feedback = !idle && state.status !== 'success';

  return (
    <div
      className={`app-shell${feedback ? ' app-shell-feedback' : ''}${state.status === 'success' ? ' app-shell-results' : ''}`}
    >
      <header className="app-header">
        <div className="app-header-content mx-auto flex max-w-6xl items-center justify-between gap-3">
          <a
            href="/flights"
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              findAnotherFlight();
              window.scrollTo({ top: 0, behavior: 'instant' });
            }}
            className="text-base font-semibold"
          >
            ЧЕКБИЛЕТ
          </a>
          <FeedbackButton
            context={{
              origin: form.originCode,
              destination: form.destinationCode,
              departureDate: form.departureDate,
              returnDate: form.returnDate,
            }}
          />
        </div>
      </header>

      <main
        className={`app-main mx-auto max-w-[960px] ${feedback ? 'app-main-feedback' : 'pb-6 sm:pb-8'}`}
      >
        {idle && <HomeStories onRoute={selectStoryRoute} />}

        <section
          id="search"
          className={feedback ? undefined : 'scroll-mt-4 pt-3 sm:pt-5'}
          aria-labelledby="search-title"
        >
          {state.status === 'success' && (
            <FlightResultHeading
              origin={(liveSearch ? airports.originCode?.label : null) ?? cityName(form.originCode)}
              destination={
                (liveSearch ? airports.destinationCode?.label : null) ??
                cityName(form.destinationCode)
              }
              summary={
                <>
                  {flightDateLabel(form.departureDate)}
                  {form.returnDate && ` — ${flightDateLabel(form.returnDate)}`} · {passengerCount}{' '}
                  {passengerWord} · {cabinName.toLowerCase()}
                </>
              }
              actions={<EditFlightButton onClick={reset} />}
            />
          )}
          {idle && (
            <div className="search-card">
              <div className="mb-3 max-w-2xl sm:mb-5">
                <h1 id="search-title" tabIndex={-1} className="search-heading">
                  {liveSearch ? 'Найдите авиабилет' : 'Покупать сейчас или подождать?'}
                </h1>
              </div>
              <form
                onInputCapture={() => countJourneyStage('start')}
                onSubmit={(event) => {
                  event.preventDefault();
                  countSubmission();
                  void submit(form);
                }}
              >
                <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                  <div
                    className={`route-fields sm:col-span-2${liveSearch ? ' route-fields-live' : ''}`}
                  >
                    {liveSearch ? (
                      <>
                        <AirportField
                          label="Откуда"
                          selection={airports.originCode}
                          onSelect={(option) => selectAirport('originCode', option)}
                        />
                        <AirportField
                          label="Куда"
                          selection={airports.destinationCode}
                          onSelect={(option) => selectAirport('destinationCode', option)}
                        />
                      </>
                    ) : (
                      <>
                        <Field label="Откуда">
                          <select
                            value={form.originCode}
                            onChange={(e) => set('originCode', e.target.value)}
                          >
                            {cities.map((city) => (
                              <option key={city.code} value={city.code}>
                                {city.name}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Куда">
                          <select
                            value={form.destinationCode}
                            onChange={(e) => set('destinationCode', e.target.value)}
                          >
                            {cities.map((city) => (
                              <option key={city.code} value={city.code}>
                                {city.name}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </>
                    )}
                  </div>
                  <div className="date-fields grid grid-cols-2 gap-3 sm:contents">
                    <FlightDateField
                      label="Туда"
                      value={form.departureDate}
                      onClick={(event) =>
                        setCalendar({ field: 'departure', trigger: event.currentTarget })
                      }
                    />
                    <FlightDateField
                      label="Обратно"
                      value={form.returnDate ?? ''}
                      placeholder="Выбрать"
                      onClick={(event) =>
                        setCalendar({ field: 'return', trigger: event.currentTarget })
                      }
                    />
                  </div>
                </div>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className="passenger-trigger mt-3 flex min-h-14 w-full items-center justify-between px-4 py-2.5 text-left sm:mt-4"
                  onClick={(event) => setPassengerTrigger(event.currentTarget)}
                >
                  <span className="text-base font-medium">
                    {passengerCount} {passengerWord}, {cabinName.toLowerCase()}
                  </span>
                  <ChevronDown
                    size={18}
                    className="shrink-0 text-[var(--muted)]"
                    aria-hidden="true"
                  />
                </button>
                <div className="mt-3 sm:mt-5">
                  {state.invalid && (
                    <p role="alert" className="mb-3 text-sm text-[#a03232]">
                      Проверьте маршрут, даты и пассажиров.
                    </p>
                  )}
                  <Button variant="highlight" size="lg" className="w-full">
                    {liveSearch ? 'Найти билеты' : 'Узнать прогноз'}
                  </Button>
                </div>
              </form>
            </div>
          )}
          {searchFeedback()}
        </section>

        {idle && <FeaturedRoutes routes={featured} onSelect={selectTicket} />}

        {state.status === 'success' && (
          <TicketResults
            tickets={state.flights}
            forecasts={state.forecasts}
            advice={state.advice}
            source={state.source}
          />
        )}
      </main>

      {calendar && (
        <FlightDateCalendar
          value={form}
          {...calendar}
          onConfirm={confirmDates}
          onClose={() => setCalendar(null)}
        />
      )}

      {passengerTrigger && (
        <FlightSheet
          className="passenger-dialog"
          title="Пассажиры и класс"
          titleId="passenger-dialog-title"
          closeLabel="Закрыть"
          trigger={passengerTrigger}
          onClose={() => setPassengerTrigger(null)}
        >
          <div className="min-h-0 overflow-y-auto overscroll-contain px-[var(--sheet-padding)] pb-2">
            <div className="grid gap-1">
              <Counter
                label="Взрослые"
                detail="От 12 лет"
                value={form.adults}
                min={1}
                max={liveSearch ? 9 - form.children - form.infants : 9}
                onChange={(value) => set('adults', value)}
              />
              <Counter
                label="Дети"
                detail="От 2 до 11 лет"
                value={form.children}
                min={0}
                max={liveSearch ? 9 - form.adults - form.infants : 9}
                onChange={(value) => set('children', value)}
              />
              <Counter
                label="Младенцы"
                detail="До 2 лет, без места"
                value={form.infants}
                min={0}
                max={
                  liveSearch ? Math.min(form.adults, 9 - form.adults - form.children) : form.adults
                }
                onChange={(value) => set('infants', value)}
              />
            </div>
            <div
              className="mt-2 border-t border-[var(--line)] pt-3"
              role="group"
              aria-labelledby="cabin-class-title"
            >
              <h3 id="cabin-class-title" className="mb-2 text-base font-medium">
                Класс обслуживания
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {cabinClasses.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={form.cabinClass === value}
                    onClick={() => set('cabinClass', value)}
                    className="cabin-option flex items-center justify-between gap-1 px-2.5 py-1.5 text-left text-base leading-tight"
                  >
                    <span>
                      {liveSearch && value === 'comfort' ? 'Премиум-эконом' : classNames[value]}
                    </span>
                    {form.cabinClass === value && (
                      <Check size={14} className="shrink-0" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </FlightSheet>
      )}
      <footer className="px-5 py-7 text-center text-xs text-[var(--muted)]">{modeLabel}</footer>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactElement }) {
  return (
    <label className="block min-w-0">
      <span className="mb-px block text-xs font-medium text-[var(--muted)]">{label}</span>
      <div className="field-control">{children}</div>
    </label>
  );
}

function Counter({
  label,
  detail,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  detail: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-2">
      <div>
        <p className="text-base font-medium">{label}</p>
        <p className="mt-0.5 text-sm text-[var(--muted)]">{detail}</p>
      </div>
      <div className="flex shrink-0 items-center rounded-full bg-[var(--field)]">
        <button
          type="button"
          aria-label={`Уменьшить: ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className="counter-button"
        >
          <Minus size={17} aria-hidden="true" />
        </button>
        <span className="w-6 text-center text-lg font-semibold tabular-nums">{value}</span>
        <button
          type="button"
          aria-label={`Увеличить: ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="counter-button"
        >
          <Plus size={17} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
