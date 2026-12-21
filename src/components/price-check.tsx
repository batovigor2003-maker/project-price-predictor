'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { cityName } from '@/lib/demo-data';
import type { StoryRoute } from '@/lib/home-stories';
import { flightDateLabel } from '@/lib/flight-date-label';
import { airlines, findAirlines, moscowDate, parseRubles, type PriceCheckRequest, type PriceCheckResult } from '@/lib/price-check';
import { localAirportOptions, type AirportOption } from '@/lib/airport-options';
import { AirlineLogo } from './airline-logo';
import { AirportField } from './airport-field';
import { FlightDateCalendar, type DateFieldName, type FlightDates } from './flight-date-calendar';
import { FlightDateField } from './flight-date-field';
import { FeaturedRoutes } from './featured-routes';
import { PriceInput } from './price-input';
import { SuggestionField } from './suggestion-field';
import { HomeStories } from './home-stories';
import { Button } from './ui/button';

const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2,
});

const fieldClass = 'date-control relative grid min-h-14 min-w-0 content-center py-2 pl-4 pr-9 text-left';
type CheckField = 'origin' | 'destination' | 'departure' | 'return' | 'airline' | 'price';

const labelClass = 'block text-xs font-medium text-[var(--muted)]';

export function PriceCheck({ featured, defaultDepartureDate }: {
  featured: (StoryRoute & { id: number })[];
  defaultDepartureDate: string;
}) {
  const [origin, setOrigin] = useState<AirportOption | null>(null);
  const [destination, setDestination] = useState<AirportOption | null>(null);
  const [dates, setDates] = useState<FlightDates>({ departureDate: defaultDepartureDate, returnDate: null });
  const [routePrefill, setRoutePrefill] = useState({ origin: '', destination: '', revision: 0 });
  const [selectedAirline, setSelectedAirline] = useState<{ code: string; label: string } | null>(null);
  const airline = selectedAirline?.code ?? '';
  const [price, setPrice] = useState('');
  const [calendar, setCalendar] = useState<{ field: DateFieldName; trigger: HTMLButtonElement } | null>(null);
  const [result, setResult] = useState<PriceCheckResult | null>(null);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const [invalid, setInvalid] = useState<Partial<Record<CheckField, string>>>({});
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const searchHeading = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const priceInput = useRef<HTMLInputElement>(null);
  const focusPrice = useRef(false);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 1800);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    if (result) resultHeading.current?.focus();
    else if (focusPrice.current) {
      focusPrice.current = false;
      priceInput.current?.focus();
      priceInput.current?.select();
    }
  }, [result]);

  function clearInvalid(field: CheckField) {
    setInvalid((previous) => previous[field] ? { ...previous, [field]: undefined } : previous);
  }

  function selectFeaturedRoute({ originCode, destinationCode }: StoryRoute) {
    if (request.current) return;
    const originAirport = localAirportOptions(originCode, true).find(({ code }) => code === originCode) ?? null;
    const destinationAirport = localAirportOptions(destinationCode, true).find(({ code }) => code === destinationCode) ?? null;

    setOrigin(originAirport);
    setDestination(destinationAirport);
    setRoutePrefill((previous) => ({
      origin: originAirport ? '' : cityName(originCode),
      destination: destinationAirport ? '' : cityName(destinationCode),
      revision: previous.revision + 1,
    }));
    setNotice(null);
    clearInvalid('origin');
    clearInvalid('destination');
    searchHeading.current?.focus({ preventScroll: true });
    document.getElementById('search')?.scrollIntoView({ behavior: 'instant' });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;

    const input: PriceCheckRequest = {
      originCode: origin?.code ?? '', destinationCode: destination?.code ?? '', airline, price, ...dates,
    };
    const nextInvalid: Partial<Record<CheckField, string>> = {};
    if (!origin) nextInvalid.origin = 'Выберите аэропорт вылета.';
    if (!destination) nextInvalid.destination = 'Выберите аэропорт прилёта.';
    if (origin && destination && origin.code === destination.code) {
      nextInvalid.origin = 'Выберите разные аэропорты.';
      nextInvalid.destination = nextInvalid.origin;
    }
    if (!dates.departureDate || dates.departureDate < moscowDate()) nextInvalid.departure = 'Выберите дату вылета.';
    if (dates.returnDate && dates.returnDate < dates.departureDate) nextInvalid.return = 'Проверьте обратную дату.';
    if (!airline) nextInvalid.airline = 'Выберите авиакомпанию.';
    if (parseRubles(price) === null) nextInvalid.price = 'Введите цену больше нуля.';

    setInvalid(nextInvalid);
    const messages = [...new Set(Object.values(nextInvalid))];
    if (messages.length) {
      setNotice({ text: messages.length === 1 ? messages[0] : 'Проверьте выделенные поля.' });
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setNotice(null);
    setPending(true);
    try {
      const response = await fetch('/api/price-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)]),
      });
      if (controller.signal.aborted) return;
      if (response.status === 400) {
        setNotice({ text: 'Проверьте аэропорты, даты и цену билета.' });
      } else if (response.ok) {
        setResult(await response.json() as PriceCheckResult);
      } else {
        setNotice({ text: 'Не удалось получить прогноз. Попробуйте ещё раз.' });
      }
    } catch {
      if (!controller.signal.aborted) setNotice({ text: 'Не удалось получить прогноз. Попробуйте ещё раз.' });
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setPending(false);
      }
    }
  }

  return <div className="app-shell">
    <header className="app-header">
      <div className="app-header-content mx-auto flex max-w-6xl items-center gap-3">
        <a href="/" className="flex items-center gap-2.5 text-base font-semibold">
          <span className="brand-mark" aria-hidden="true"><span className="size-2 rounded-full bg-white"/></span>
          Чекбилет
        </a>
      </div>
    </header>
    <main className="app-main mx-auto max-w-[960px] pb-6 sm:pb-8">
      {!result && <HomeStories iconsOnly onRoute={selectFeaturedRoute} routeActionLabel="Проверить цену"/>}
      <section id="search" className="scroll-mt-4 pt-3 sm:pt-5" aria-labelledby="search-title">
        <div className="search-card">
          {result && origin && destination ? <>
            <h1 id="search-title" ref={resultHeading} tabIndex={-1} className="search-heading flex flex-wrap items-center gap-2">
              <span>{origin.label} <span className="whitespace-nowrap text-base font-medium text-[var(--muted)]">({origin.code})</span></span>
              <ArrowRight size={18} aria-hidden="true"/>
              <span>{destination.label} <span className="whitespace-nowrap text-base font-medium text-[var(--muted)]">({destination.code})</span></span>
            </h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {airlines.find(({ code }) => code === airline)?.name} ({airline})
              {' · '}{flightDateLabel(dates.departureDate)}{dates.returnDate && ` — ${flightDateLabel(dates.returnDate)}`}
            </p>
            <div className="mt-5 rounded-xl bg-[var(--field)] p-4">
              <p className="text-sm text-[var(--muted)]">Цена, которую вы нашли</p>
              <p className="mt-1 text-2xl font-semibold">{rubles.format(parseRubles(price) ?? 0)}</p>
              {result.forecast ? <div className="mt-3">
                <p className={`ticket-forecast ticket-forecast-${result.forecast.suggestion === 'Buy' ? 'stable' : 'down'}`}>
                  {result.forecast.suggestion === 'Buy' ? 'Купить сейчас' : 'Подождать'}
                </p>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Вероятность снижения цены до вылета — {result.forecast.dropProbability}%
                </p>
              </div> : <p className="mt-3 text-sm">Для этого билета пока нет прогноза.</p>}
            </div>
            <Button type="button" variant="highlight" size="lg" className="mt-4 w-full" onClick={() => {
              focusPrice.current = true;
              setResult(null);
            }}>Проверить другую цену</Button>
          </> : <>
            <div className="mb-3 max-w-2xl sm:mb-5">
              <h1 id="search-title" ref={searchHeading} tabIndex={-1} className="search-heading">Покупать сейчас или подождать?</h1>
            </div>
            <form onSubmit={submit} aria-labelledby="search-title" aria-describedby="price-check-scope">
              <span id="price-check-scope" className="sr-only">
                Проверка прямого билета одного взрослого в экономе. Для билета туда-обратно укажите полную цену перелётов одной авиакомпанией между теми же аэропортами.
              </span>
              <fieldset disabled={pending} className="grid min-w-0 gap-3 sm:grid-cols-2 sm:gap-4">
                <div className="route-fields route-fields-live sm:col-span-2">
                  <AirportField key={`origin-${routePrefill.revision}`} initialText={routePrefill.origin} label="Откуда" selection={origin} invalid={Boolean(invalid.origin)} onSelect={(option) => {
                    setOrigin(option);
                    if (option && option.code !== destination?.code) {
                      clearInvalid('origin');
                      if (destination) clearInvalid('destination');
                    }
                  }} concreteOnly/>
                  <AirportField key={`destination-${routePrefill.revision}`} initialText={routePrefill.destination} label="Куда" selection={destination} invalid={Boolean(invalid.destination)} onSelect={(option) => {
                    setDestination(option);
                    if (option && option.code !== origin?.code) {
                      clearInvalid('destination');
                      if (origin) clearInvalid('origin');
                    }
                  }} concreteOnly/>
                </div>
                <div className="date-fields grid grid-cols-2 gap-3 sm:contents">
                  <FlightDateField label="Туда" value={dates.departureDate} invalid={Boolean(invalid.departure)}
                    onClick={(event) => setCalendar({ field: 'departure', trigger: event.currentTarget })}/>
                  <FlightDateField label="Обратно" value={dates.returnDate ?? ''} invalid={Boolean(invalid.return)} placeholder="Выбрать"
                    onClick={(event) => setCalendar({ field: 'return', trigger: event.currentTarget })}/>
                </div>
                <div className="grid min-w-0 gap-3 sm:col-span-2 sm:grid-cols-2 sm:gap-4">
                  <SuggestionField
                    className={fieldClass + ' airport-field price-airline-field'}
                    label="Авиакомпания"
                    placeholder="Название или код"
                    selection={selectedAirline}
                    invalid={Boolean(invalid.airline)}
                    onSelect={(option) => {
                      setSelectedAirline(option);
                      if (option) clearInvalid('airline');
                    }}
                    findOptions={findAirlines}
                    noMatches="Авиакомпании не найдены"
                    renderOption={(option) => <span className="flex items-center gap-2">
                      <AirlineLogo code={option.code}/>
                      <span>{option.label} <span className="text-[var(--muted)]">({option.code})</span></span>
                    </span>}
                  />
                  <label className={fieldClass} data-field-invalid={Boolean(invalid.price) || undefined}>
                    <span className={labelClass}>{dates.returnDate ? 'Полная цена туда-обратно' : 'Цена найденного билета'}</span>
                    <PriceInput inputRef={priceInput} value={price} invalid={Boolean(invalid.price)} onChange={(next) => {
                      setPrice(next);
                      if (parseRubles(next) !== null) clearInvalid('price');
                    }}/>
                  </label>
                </div>
              </fieldset>
              <div className="mt-3 sm:mt-5">
                <Button type="submit" variant="highlight" size="lg" disabled={pending} className="w-full">
                  {pending ? 'Проверяем цену…' : 'Проверить цену'}
                </Button>
              </div>
            </form>
          </>}
        </div>
      </section>
      {!result && <FeaturedRoutes routes={featured} onSelect={selectFeaturedRoute}/>}
      {calendar && <FlightDateCalendar value={dates} {...calendar} onConfirm={(next) => {
        setDates(next);
        clearInvalid('departure');
        clearInvalid('return');
      }} onClose={() => setCalendar(null)}/>}
    </main>
    {notice && <div role="alert" className="price-check-toast">{notice.text}</div>}
  </div>;
}
