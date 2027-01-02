import { isTestOpening } from '@/lib/attribution';
import { useRef, useState } from 'react';
import { ArrowDownUp, Check, ChevronDown } from 'lucide-react';
import { AirportField } from './airport-field';
import type { AirportOption } from '@/lib/airport-options';
import { FlightDateField } from './flight-date-field';
import { FlightDateCalendar, type DateFieldName } from './flight-date-calendar';
import { FlightSheet } from './flight-sheet';
import { Counter } from './passenger-counter';
import { Button } from './ui/button';
import { cabinClasses, type TicketInput } from '@/lib/demo-data';

import { prepareSearch, resultsPath, searchAirport, editPath } from '@/lib/home-search';
import { moscowDate } from '@/lib/price-check';
export const classNames: Record<string, string> = {
  economy: 'Эконом',
  comfort: 'Комфорт',
  business: 'Бизнес',
  first: 'Первый класс',
};

export function HomeSearch({
  defaultDepartureDate,
  edit,
}: {
  defaultDepartureDate: string;
  edit?: TicketInput;
}) {
  const [origin, setOrigin] = useState<AirportOption | null>(() =>
    edit ? searchAirport(edit.originCode) : null,
  );
  const [destination, setDestination] = useState<AirportOption | null>(() =>
    edit ? searchAirport(edit.destinationCode) : null,
  );
  const [form, setForm] = useState<TicketInput>(
    edit ?? {
      originCode: '',
      destinationCode: '',
      departureDate: defaultDepartureDate,
      returnDate: null,
      adults: 1,
      children: 0,
      infants: 0,
      cabinClass: 'economy',
    },
  );
  const [calendar, setCalendar] = useState<{
    field: DateFieldName;
    trigger: HTMLButtonElement;
  } | null>(null);
  const [passengerTrigger, setPassengerTrigger] = useState<HTMLButtonElement | null>(null);
  const destinationInput = useRef<HTMLInputElement>(null);
  const departureButton = useRef<HTMLButtonElement>(null);
  const passengerButton = useRef<HTMLButtonElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState(false);
  function set<K extends keyof TicketInput>(key: K, value: TicketInput[K]) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
      infants:
        key === 'adults'
          ? Math.min(previous.infants, Number(value))
          : key === 'infants'
            ? Number(value)
            : previous.infants,
    }));
  }
  const passengerCount = form.adults + form.children + form.infants;
  const cabinName = form.cabinClass === 'comfort' ? 'Премиум-эконом' : classNames[form.cabinClass];
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const next = prepareSearch(
            { ...form, originCode: origin?.code ?? '', destinationCode: destination?.code ?? '' },
            moscowDate(),
          );
          setError(!next);
          if (next) {
            window.history.replaceState(
              window.history.state,
              '',
              editPath(next) + (isTestOpening() ? '&utm_source=qa&utm_campaign=analytics' : ''),
            );
            window.location.assign(resultsPath(next, isTestOpening()));
          }
        }}
      >
        <div className="grid min-w-0 gap-2 sm:gap-3">
          <div className="route-fields route-fields-live">
            <AirportField
              label="Откуда"
              selection={origin}
              onSelect={(option) => {
                setOrigin(option);
                if (option && option.code !== destination?.code) destinationInput.current?.focus();
              }}
              invalid={error && !origin}
            />
            <button
              type="button"
              className="route-swap action-control"
              aria-label="Поменять направление"
              onClick={() => {
                setOrigin(destination);
                setDestination(origin);
              }}
            >
              <ArrowDownUp size={18} aria-hidden />
            </button>
            <AirportField
              label="Куда"
              selection={destination}
              inputRef={destinationInput}
              onSelect={(option) => {
                setDestination(option);
                if (option && option.code !== origin?.code) departureButton.current?.click();
              }}
              invalid={error && (!destination || origin?.code === destination.code)}
            />
          </div>
          <div className="date-fields grid grid-cols-2 gap-2 sm:gap-3">
            <FlightDateField
              label="Туда"
              buttonRef={departureButton}
              required
              value={form.departureDate}
              onClick={(event) => setCalendar({ field: 'departure', trigger: event.currentTarget })}
            />
            <FlightDateField
              label="Обратно"
              placeholder="Выбрать"
              value={form.returnDate ?? ''}
              onClick={(event) => setCalendar({ field: 'return', trigger: event.currentTarget })}
            />
          </div>
          <button
            type="button"
            ref={passengerButton}
            aria-haspopup="dialog"
            className="passenger-trigger flex min-h-14 w-full items-center justify-between px-4 py-2.5 text-left"
            onClick={(event) => setPassengerTrigger(event.currentTarget)}
          >
            <span className="text-base font-normal">
              {passengerCount}{' '}
              {passengerCount === 1 ? 'пассажир' : passengerCount < 5 ? 'пассажира' : 'пассажиров'},{' '}
              {cabinName.toLowerCase()}
            </span>
            <ChevronDown size={18} aria-hidden />
          </button>
          {error && <p role="alert">Выберите разные пункты и даты в пределах текущего года.</p>}
          <Button
            ref={submitButton}
            type="submit"
            variant="highlight"
            size="lg"
            className="mt-1 w-full"
          >
            Найти авиабилеты
          </Button>
        </div>
      </form>
      {calendar && (
        <FlightDateCalendar
          value={form}
          {...calendar}
          onConfirm={(dates) => setForm({ ...form, ...dates })}
          onClose={() => setCalendar(null)}
          focusAfterConfirm={() => {
            if (passengerButton.current) setPassengerTrigger(passengerButton.current);
          }}
        />
      )}
      {passengerTrigger && (
        <FlightSheet
          className="passenger-dialog home-passenger-dialog"
          title="Пассажиры и класс"
          titleId="passenger-dialog-title"
          closeLabel="Закрыть"
          trigger={passengerTrigger}
          onClose={() => setPassengerTrigger(null)}
          focusAfterConfirm={() => submitButton.current?.focus()}
        >
          <div className="min-h-0 overflow-y-auto overscroll-contain px-[var(--sheet-padding)] pb-2">
            <div className="grid gap-1">
              <Counter
                label="Взрослые"
                detail="От 12 лет"
                value={form.adults}
                min={1}
                max={9 - form.children - form.infants}
                onChange={(value) => set('adults', value)}
              />
              <Counter
                label="Дети"
                detail="От 2 до 11 лет"
                value={form.children}
                min={0}
                max={9 - form.adults - form.infants}
                onChange={(value) => set('children', value)}
              />
              <Counter
                label="Младенцы"
                detail="До 2 лет, без места"
                value={form.infants}
                min={0}
                max={Math.min(form.adults, 9 - form.adults - form.children)}
                onChange={(value) => set('infants', value)}
              />
            </div>
            <div
              className="mt-2 border-t border-[var(--line)] pt-3"
              role="group"
              aria-labelledby="cabin-class-title"
            >
              <h3 id="cabin-class-title" className="mb-2 text-base font-normal">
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
                    <span>{value === 'comfort' ? 'Премиум-эконом' : classNames[value]}</span>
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
    </>
  );
}
