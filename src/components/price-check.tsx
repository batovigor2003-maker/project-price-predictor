'use client';
import { ArrowDownUp } from 'lucide-react';
import { useRefreshStatus } from '@/components/pull-to-refresh';
import {
  countJourneyStage,
  countSubmission,
  trackGoal,
  trackPriceResult,
  trackStep,
} from '@/lib/attribution';

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import {
  findAirlines,
  moscowDate,
  parseRubles,
  type PriceCheckRequest,
  type PriceCheckResponse,
} from '@/lib/price-check';
import {
  readPriceCheckDraft,
  readSavedPriceCheck,
  savePriceCheck,
  savePriceCheckDraft,
} from '@/lib/price-check-session';
import { type AirportOption } from '@/lib/airport-options';
import { AirlineLogo } from './airline-logo';
import { AirportField } from './airport-field';
import { FlightDateCalendar, type DateFieldName, type FlightDates } from './flight-date-calendar';
import { FlightDateField } from './flight-date-field';
import {
  createPriceCheckRequester,
  registerConsent,
  waitForForecastDisplay,
} from '@/lib/forecast-captcha-client';
import { captchaConsentText } from '@/lib/captcha-consent';
import { FlightSheet } from './flight-sheet';
import { PriceCheckNotice } from './price-check-notice';
import { PriceCheckResults } from './price-check-results';
import { PriceInput } from './price-input';
import { SuggestionField } from './suggestion-field';
import { HomeStories } from './home-stories';
import { ConsentBanner } from './analytics';
import { FeedbackButton } from './feedback-button';
import { fareContext } from '@/lib/feedback';
import { LegalFooter } from './legal-footer';
import { Button } from './ui/button';
import { useKeyboardScrollRestore } from './use-keyboard-scroll-restore';

const fieldClass =
  'date-control relative grid min-h-14 min-w-0 content-center py-2 pl-4 pr-9 text-left';
type CheckField = 'origin' | 'destination' | 'departure' | 'return' | 'airline' | 'price';

import { HomeTabs } from './home-tabs';
import { HomeSearch } from './home-search';
import type { TicketInput } from '@/lib/demo-data';
import { enabled } from '@/lib/white-label';
import { initialTab } from '@/lib/home-search';
export function PriceCheck({
  defaultDepartureDate,
  reset = false,
  searchFlag,
  edit,
}: {
  defaultDepartureDate: string;
  reset?: boolean;
  searchFlag?: string;
  edit?: TicketInput | null;
}) {
  const tabs = enabled(process.env.NODE_ENV, searchFlag);
  const editingSearch = Boolean(edit);
  const [tab, setTab] = useState(initialTab(process.env.NODE_ENV, searchFlag, reset));
  const [origin, setOrigin] = useState<AirportOption | null>(null);
  const [destination, setDestination] = useState<AirportOption | null>(null);
  const [dates, setDates] = useState<FlightDates>({
    departureDate: defaultDepartureDate,
    returnDate: null,
  });
  const [queries, setQueries] = useState({ origin: '', destination: '', airline: '' });
  const [restored, setRestored] = useState(false);
  const [selectedAirline, setSelectedAirline] = useState<{ code: string; label: string } | null>(
    null,
  );
  const airline = selectedAirline?.code ?? '';
  const [price, setPrice] = useState('');
  const amount = parseRubles(price);
  const [calendar, setCalendar] = useState<{
    field: DateFieldName;
    trigger: HTMLButtonElement;
  } | null>(null);
  const [result, setResult] = useState<PriceCheckResponse | null>(null);
  const [showShareHint, setShowShareHint] = useState(false);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const [invalid, setInvalid] = useState<Partial<Record<CheckField, string>>>({});
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const started = useRef(false);
  const datesConfirmed = useRef(false);
  const [challenge, setChallenge] = useState<{
    trigger: HTMLElement;
    finish: (accepted: boolean) => void;
  } | null>(null);
  const [checkPrice] = useState(() =>
    createPriceCheckRequester(undefined, async (signal) => {
      const trigger = document.activeElement;
      if (signal.aborted) return null;
      const accepted = await new Promise<boolean>((resolve) => {
        const cancel = () => finish(false);
        function finish(accepted: boolean) {
          signal.removeEventListener('abort', cancel);
          setChallenge(null);
          resolve(accepted);
        }
        signal.addEventListener('abort', cancel, { once: true });
        setChallenge({
          trigger: trigger instanceof HTMLElement ? trigger : document.body,
          finish,
        });
      });
      if (signal.aborted) return null;
      return accepted ? registerConsent(signal) : false;
    }),
  );
  const searchHeading = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const destinationInput = useRef<HTMLInputElement>(null);
  const departureButton = useRef<HTMLButtonElement>(null);
  const airlineInput = useRef<HTMLInputElement>(null);
  const priceInput = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const returnToForm = useRef(false);

  useKeyboardScrollRestore(formRef, !result);
  useRefreshStatus(restored ? 'ready' : 'loading');
  useEffect(
    () => () => {
      if (request.current) trackStep('request_cancelled');
      request.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (reset) {
      savePriceCheck(null);
      savePriceCheckDraft(null);
      window.history.replaceState(null, '', '/');
      setRestored(true);
      return;
    }
    const savedResult = editingSearch ? null : readSavedPriceCheck();
    const savedDraft = savedResult ? null : readPriceCheckDraft();
    const saved = savedResult ?? savedDraft;
    if (saved) {
      if (!editingSearch) setTab('check');
      setOrigin(saved.origin);
      setDestination(saved.destination);
      setSelectedAirline(saved.airline);
      setDates(saved.dates);
      setPrice(saved.price);
    }
    if (savedResult) trackStep('restore', 'result');
    if (savedDraft) trackStep('restore', 'draft');
    if (savedResult) setResult(savedResult.result);
    if (savedDraft) setQueries(savedDraft.queries);
    setRestored(true);
  }, [reset, editingSearch]);
  useEffect(() => {
    if (!restored || result) return;
    const hasDraft =
      origin ||
      destination ||
      selectedAirline ||
      price ||
      queries.origin ||
      queries.destination ||
      queries.airline ||
      dates.departureDate !== defaultDepartureDate ||
      dates.returnDate;
    savePriceCheckDraft(
      hasDraft ? { origin, destination, airline: selectedAirline, dates, price, queries } : null,
    );
  }, [
    restored,
    result,
    origin,
    destination,
    selectedAirline,
    price,
    queries,
    dates,
    defaultDepartureDate,
  ]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 1800);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  useLayoutEffect(() => {
    if (result || pending) {
      resultHeading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
      const viewport = window.visualViewport;
      if (!viewport || viewport.scale !== 1 || !window.matchMedia('(pointer: coarse)').matches)
        return;
      // The keyboard may still be closing when the forecast replaces the form.
      const restore = () => {
        if (viewport.scale === 1) window.scrollTo({ top: 0, behavior: 'instant' });
      };
      const stop = () => {
        viewport.removeEventListener('resize', restore);
        window.removeEventListener('pointerdown', stop);
      };
      viewport.addEventListener('resize', restore);
      window.addEventListener('pointerdown', stop, { once: true });
      const timeout = window.setTimeout(stop, 500);
      return () => {
        stop();
        window.clearTimeout(timeout);
      };
    } else if (returnToForm.current) {
      returnToForm.current = false;
      window.scrollTo({ top: 0, behavior: 'instant' });
      searchHeading.current?.focus({ preventScroll: true });
    }
  }, [result, pending]);

  useEffect(() => {
    const id = result?.sharePath?.match(/^\/forecast\/([a-f0-9-]{36})$/i)?.[1];
    if (!id || !origin || !destination || !airline || amount === null) return;
    window.history.replaceState(null, '', `/forecast/${id}`);
  }, [result, origin, destination, dates, airline, amount]);

  function openForm(clearPrice: boolean) {
    setTab('check');
    if (window.location.pathname.startsWith('/forecast/'))
      window.history.replaceState(null, '', '/');
    trackStep('return_to_form', clearPrice ? 'another' : 'edit');
    savePriceCheck(null);
    returnToForm.current = true;
    if (clearPrice) setPrice('');
    setResult(null);
    started.current = false;
    setShowShareHint(false);
  }

  function swapRoute() {
    setOrigin(destination);
    setDestination(origin);
    setQueries((previous) => ({
      ...previous,
      origin: previous.destination,
      destination: previous.origin,
    }));
    setPrice('');
    setInvalid((previous) => ({
      ...previous,
      origin: undefined,
      destination: undefined,
      price: undefined,
    }));
  }

  function clearInvalid(field: CheckField) {
    setInvalid((previous) => (previous[field] ? { ...previous, [field]: undefined } : previous));
  }

  function focusSearchForm() {
    searchHeading.current?.focus({ preventScroll: true });
    document.getElementById('search')?.scrollIntoView({ behavior: 'instant' });
  }

  async function prepareShare() {
    if (!origin || !destination || !selectedAirline || !result) return;
    try {
      const outcome = await checkPrice(
        {
          originCode: origin.code,
          destinationCode: destination.code,
          airline,
          price,
          ...dates,
        },
        new AbortController().signal,
      );
      if ('notice' in outcome) return { notice: outcome.notice };
      const checked = outcome.result;
      if (!checked.sharePath) return;
      savePriceCheck({
        origin,
        destination,
        airline: selectedAirline,
        dates,
        price,
        result: checked,
      });
      setResult(checked);
      return { sharePath: checked.sharePath };
    } catch {
      return undefined;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;

    const input: PriceCheckRequest = {
      originCode: origin?.code ?? '',
      destinationCode: destination?.code ?? '',
      airline,
      price,
      ...dates,
    };
    const nextInvalid: Partial<Record<CheckField, string>> = {};
    if (!origin) nextInvalid.origin = 'Выберите аэропорт вылета.';
    if (!destination) nextInvalid.destination = 'Выберите аэропорт прилёта.';
    if (origin && destination && origin.code === destination.code) {
      nextInvalid.origin = 'Выберите разные аэропорты.';
      nextInvalid.destination = nextInvalid.origin;
    }
    if (!dates.departureDate || dates.departureDate < moscowDate())
      nextInvalid.departure = 'Выберите дату вылета.';
    if (dates.returnDate && dates.returnDate < dates.departureDate)
      nextInvalid.return = 'Проверьте обратную дату.';
    if (!airline) nextInvalid.airline = 'Выберите авиакомпанию.';
    if (amount === null) nextInvalid.price = 'Введите цену больше нуля.';

    setInvalid(nextInvalid);
    const messages = [...new Set(Object.values(nextInvalid))];
    if (messages.length) {
      if (origin && destination && origin.code === destination.code)
        trackStep('validation_error', 'same_airport');
      for (const field of Object.keys(nextInvalid)) trackStep('validation_error', field);
      setNotice({ text: messages.length === 1 ? messages[0] : 'Проверьте выделенные поля.' });
      return;
    }

    if (!origin || !destination || !selectedAirline) return;

    const controller = new AbortController();
    request.current = controller;
    setNotice(null);
    const started = performance.now();
    setPending(true);
    try {
      countSubmission();
      trackGoal('price_submit');
      const outcome = await checkPrice(input, controller.signal);
      if (controller.signal.aborted) return;
      if ('notice' in outcome) {
        if (!outcome.declined) trackGoal('price_error');
        setNotice({ text: outcome.notice });
      } else {
        await waitForForecastDisplay(started, controller.signal);
        if (controller.signal.aborted) return;
        trackPriceResult(outcome.result.forecast);
        trackStep('advice', outcome.result.forecast?.suggestion ?? 'none');
        if (outcome.result.forecast && !outcome.result.sharePath) trackStep('share_link_missing');
        const checked = outcome.result;
        savePriceCheck({
          origin,
          destination,
          airline: selectedAirline,
          dates,
          price,
          result: checked,
        });
        setShowShareHint(true);
        setResult(checked);
      }
    } catch {
      if (controller.signal.aborted) return;
      trackStep('request_error', 'network_or_timeout');
      trackGoal('price_error');
      setNotice({ text: 'Не удалось получить прогноз. Попробуйте ещё раз.' });
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setPending(false);
      }
    }
  }

  return (
    <div
      data-restored={restored}
      data-tab={tab}
      className={
        result || pending
          ? 'app-shell app-shell-results price-check-results-shell'
          : 'app-shell price-check-form-shell'
      }
    >
      <header className="app-header">
        <div className="app-header-content mx-auto flex max-w-6xl items-center gap-3">
          <a
            href="/"
            onClick={(event) => {
              if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)
                savePriceCheck(null);
            }}
            className="text-base font-semibold"
          >
            ЧЕКБИЛЕТ
          </a>
          <FeedbackButton
            context={fareContext({
              origin: origin?.code,
              destination: destination?.code,
              ...dates,
              amount,
              suggestion: result?.forecast?.suggestion,
            })}
          />
        </div>
      </header>
      <main className="app-main mx-auto max-w-[960px] pb-6 sm:pb-8">
        <section id="search" className="scroll-mt-4" aria-labelledby="search-title">
          {(result || pending) && origin && destination && selectedAirline && amount !== null ? (
            <PriceCheckResults
              origin={origin}
              destination={destination}
              dates={dates}
              airline={{ code: selectedAirline.code, name: selectedAirline.label }}
              amount={amount}
              result={result}
              sharePath={result?.sharePath}
              animateEntry={showShareHint}
              ownCheck={showShareHint}
              showShareHint={showShareHint}
              prepareShare={prepareShare}
              headingRef={resultHeading}
              onEdit={() => openForm(false)}
              onCheckAnother={() => openForm(true)}
            />
          ) : null}
          {!result && (
            <div hidden={pending}>
              <div className="price-check-hero">
                <h1 id="search-title" ref={searchHeading} tabIndex={-1} className="search-heading">
                  Покупать сейчас или подождать?
                </h1>
                <img src="/checkbilet-plane.webp" width="600" height="308" alt="" />
              </div>
              <div className="search-card search-card-price-check">
                {tabs && <HomeTabs tab={tab} select={setTab} />}
                {tabs && (
                  <div
                    role="tabpanel"
                    id="search-panel"
                    aria-labelledby="search-tab"
                    hidden={tab !== 'search'}
                  >
                    <HomeSearch
                      edit={edit ?? undefined}
                      defaultDepartureDate={defaultDepartureDate}
                    />
                  </div>
                )}
                <div
                  hidden={tab === 'search'}
                  role={tabs ? 'tabpanel' : undefined}
                  id={tabs ? 'check-panel' : undefined}
                  aria-labelledby={tabs ? 'check-tab' : undefined}
                >
                  <form
                    ref={formRef}
                    onSubmit={submit}
                    onInputCapture={() => countJourneyStage('start')}
                    onFocusCapture={() => {
                      if (!started.current) {
                        started.current = true;
                        trackStep('form_start');
                      }
                    }}
                    aria-labelledby="search-title"
                    aria-describedby="price-check-scope"
                  >
                    <span id="price-check-scope" className="sr-only">
                      Проверка прямого билета одного взрослого в экономе. Для билета туда-обратно
                      укажите полную цену перелётов одной авиакомпанией между теми же аэропортами.
                    </span>
                    <fieldset disabled={pending} className="grid min-w-0 gap-2 sm:gap-3">
                      <div className="route-fields route-fields-live">
                        <AirportField
                          label="Откуда"
                          selection={origin}
                          invalid={Boolean(invalid.origin)}
                          draftInput={{
                            value: queries.origin,
                            onChange: (value) =>
                              setQueries((previous) => ({ ...previous, origin: value })),
                          }}
                          onSelect={(option) => {
                            if (option) countJourneyStage('start');
                            if (option) trackStep('field', 'origin');
                            setOrigin(option);
                            if (option && option.code !== destination?.code) {
                              clearInvalid('origin');
                              if (destination) clearInvalid('destination');
                              destinationInput.current?.focus();
                            }
                          }}
                          concreteOnly
                        />
                        <button
                          type="button"
                          className="route-swap action-control"
                          aria-label="Поменять направление"
                          onClick={swapRoute}
                        >
                          <ArrowDownUp size={18} aria-hidden />
                        </button>
                        <AirportField
                          label="Куда"
                          inputRef={destinationInput}
                          selection={destination}
                          invalid={Boolean(invalid.destination)}
                          draftInput={{
                            value: queries.destination,
                            onChange: (value) =>
                              setQueries((previous) => ({ ...previous, destination: value })),
                          }}
                          onSelect={(option) => {
                            if (option) countJourneyStage('start');
                            if (option) trackStep('field', 'destination');
                            setDestination(option);
                            if (option && option.code !== origin?.code) {
                              clearInvalid('destination');
                              if (origin) clearInvalid('origin');
                              departureButton.current?.click();
                            }
                          }}
                          concreteOnly
                        />
                      </div>
                      <div className="date-fields grid grid-cols-2 gap-2 sm:gap-3">
                        <FlightDateField
                          label="Туда"
                          required
                          buttonRef={departureButton}
                          value={dates.departureDate}
                          invalid={Boolean(invalid.departure)}
                          onClick={(event) =>
                            setCalendar({ field: 'departure', trigger: event.currentTarget })
                          }
                        />
                        <FlightDateField
                          label="Обратно"
                          value={dates.returnDate ?? ''}
                          invalid={Boolean(invalid.return)}
                          placeholder="Выбрать"
                          onClick={(event) =>
                            setCalendar({ field: 'return', trigger: event.currentTarget })
                          }
                        />
                      </div>
                      <div className="grid min-w-0 gap-2 sm:gap-3">
                        <SuggestionField
                          className={fieldClass + ' airport-field price-airline-field'}
                          label="Авиакомпания"
                          required
                          inputRef={airlineInput}
                          placeholder="Название или код"
                          selection={selectedAirline}
                          draftInput={{
                            value: queries.airline,
                            onChange: (value) =>
                              setQueries((previous) => ({ ...previous, airline: value })),
                          }}
                          invalid={Boolean(invalid.airline)}
                          onSelect={(option) => {
                            if (option) countJourneyStage('start');
                            if (option) trackStep('field', 'airline');
                            setSelectedAirline(option);
                            if (option) {
                              clearInvalid('airline');
                              priceInput.current?.focus();
                            }
                          }}
                          findOptions={findAirlines}
                          keepListWithinPage
                          noMatches="Авиакомпании не найдены"
                          renderOption={(option) => (
                            <span className="flex items-center gap-2">
                              <AirlineLogo code={option.code} localOnly />
                              <span>
                                {option.label}{' '}
                                <span className="text-[var(--muted)]">({option.code})</span>
                              </span>
                            </span>
                          )}
                        />
                        <PriceInput
                          inputRef={priceInput}
                          value={price}
                          invalid={Boolean(invalid.price)}
                          onChange={(next) => {
                            if (parseRubles(price) === null && parseRubles(next) !== null)
                              trackStep('field', 'price');
                            setPrice(next);
                            if (parseRubles(next) !== null) clearInvalid('price');
                          }}
                        />
                      </div>
                    </fieldset>
                    <div className="mt-3">
                      <Button
                        type="submit"
                        variant="highlight"
                        size="lg"
                        disabled={pending}
                        aria-busy={pending}
                        className="w-full gap-2 disabled:opacity-80"
                      >
                        Проверить цену
                      </Button>
                    </div>
                  </form>
                </div>
              </div>
              <div className="price-check-guides">
                <HomeStories coverLabels onForm={focusSearchForm} />
                <LegalFooter />
                <ConsentBanner />
              </div>
            </div>
          )}
        </section>
        {(result || pending) && <LegalFooter />}
        {result && <ConsentBanner />}
        {challenge && (
          <FlightSheet
            title="Проверка на ботов"
            titleId="captcha-consent-title"
            closeLabel="Закрыть проверку"
            trigger={challenge.trigger}
            className="cookie-sheet"
            onClose={() => challenge.finish(false)}
            footer={
              <div className="grid gap-2">
                <Button type="button" onClick={() => challenge.finish(true)}>
                  Согласен, пройти проверку
                </Button>
                <Button type="button" variant="subtle" onClick={() => challenge.finish(false)}>
                  Отказаться
                </Button>
              </div>
            }
          >
            <div className="cookie-content">
              <p>{captchaConsentText}</p>
              <p>
                Если отказаться, можно повторить проверку цены позже, когда ограничение снимется.
              </p>
              <a href="/privacy" target="_blank" rel="noopener">
                Политика конфиденциальности
              </a>
            </div>
          </FlightSheet>
        )}
        {calendar && (
          <FlightDateCalendar
            value={dates}
            {...calendar}
            onConfirm={(next) => {
              countJourneyStage('start');
              datesConfirmed.current = true;
              trackStep('dates', next.returnDate ? 'round_trip' : 'one_way');
              setDates(next);
              clearInvalid('departure');
              clearInvalid('return');
            }}
            onClose={() => {
              if (!datesConfirmed.current) trackStep('dates', 'cancelled');
              datesConfirmed.current = false;
              setCalendar(null);
            }}
            focusAfterConfirm={
              calendar.field === 'departure' ? () => airlineInput.current?.focus() : undefined
            }
          />
        )}
      </main>
      {notice && <PriceCheckNotice text={notice.text} />}
    </div>
  );
}
