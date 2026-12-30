'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { TicketInput } from '@/lib/demo-data';
import { FlightSheet } from './flight-sheet';

export type FlightDates = Pick<TicketInput, 'departureDate' | 'returnDate'>;
export type DateFieldName = 'departure' | 'return';

import {
  calendarMonth,
  fromDate,
  monthIndex,
  rangeCell,
  toDate,
  weekdays,
} from '../../public/calendar.js';

const lastMonth = monthIndex('9999-12-01');
const monthBatch = 6;
const dayKeys: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function monthsAround(month: number, firstMonth: number) {
  return {
    first: Math.max(firstMonth, month - 1),
    last: Math.min(lastMonth, month + monthBatch - 1),
  };
}

function todayDate() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

type Props = {
  value: FlightDates;
  field: DateFieldName;
  trigger: HTMLButtonElement;
  onConfirm: (dates: FlightDates) => void;
  onClose: () => void;
  focusAfterConfirm?: () => void;
};

export function FlightDateCalendar({
  value,
  field,
  trigger,
  onConfirm,
  onClose,
  focusAfterConfirm,
}: Props) {
  const titleId = useId();
  const monthId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const earlierMonths = useRef<HTMLDivElement>(null);
  const laterMonths = useRef<HTMLDivElement>(null);
  const scrollAnchor = useRef<{ month: number; top: number } | null>(null);
  const focusDay = useRef<string | null>(null);
  const [today] = useState(todayDate);
  const [departure, setDeparture] = useState(
    value.departureDate >= today ? value.departureDate : '',
  );
  const [returnDate, setReturnDate] = useState(
    value.returnDate && value.returnDate >= today ? value.returnDate : null,
  );
  const [roundTrip, setRoundTrip] = useState(field === 'return' || Boolean(value.returnDate));
  const [activeField, setActiveField] = useState<DateFieldName>(
    field === 'return' && departure ? 'return' : 'departure',
  );
  const [focusedDay, setFocusedDay] = useState('');
  const firstMonth = monthIndex(today);
  const selectedDay = (activeField === 'return' && returnDate) || departure;
  const [initialMonth] = useState(() => monthIndex(selectedDay || today));
  const scrollTarget = useRef<number | null>(initialMonth);
  const [months, setMonths] = useState(() => monthsAround(initialMonth, firstMonth));
  const earliest = roundTrip && activeField === 'return' && departure ? departure : today;
  const end = roundTrip ? returnDate : null;
  const tabDay = focusedDay >= earliest ? focusedDay : selectedDay || earliest;

  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    if (scrollTarget.current !== null) {
      const month = scroll.querySelector<HTMLElement>(`[data-month="${scrollTarget.current}"]`);
      if (month) scroll.scrollTop = month.offsetTop - scroll.clientTop - 8;
      scrollTarget.current = null;
      scrollAnchor.current = null;
    } else if (scrollAnchor.current) {
      const { month, top } = scrollAnchor.current;
      const anchor = scroll.querySelector<HTMLElement>(`[data-month="${month}"]`);
      if (anchor) scroll.scrollTop += anchor.offsetTop - top;
      scrollAnchor.current = null;
    }
    if (focusDay.current) {
      scroll.querySelector<HTMLButtonElement>(`[data-date="${focusDay.current}"]`)?.focus();
      focusDay.current = null;
    }
  });

  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          if (entry.target === earlierMonths.current) {
            const anchor = scroll.querySelector<HTMLElement>(`[data-month="${months.first}"]`);
            if (anchor) scrollAnchor.current = { month: months.first, top: anchor.offsetTop };
            setMonths((current) => ({
              ...current,
              first: Math.max(firstMonth, current.first - monthBatch),
            }));
          } else {
            setMonths((current) => ({
              ...current,
              last: Math.min(lastMonth, current.last + monthBatch),
            }));
          }
        }
      },
      { root: scroll, rootMargin: '120px 0px' },
    );
    if (earlierMonths.current) observer.observe(earlierMonths.current);
    if (laterMonths.current) observer.observe(laterMonths.current);
    return () => observer.disconnect();
  }, [firstMonth, months]);

  function editDeparture() {
    setActiveField('departure');
    setFocusedDay(departure || today);
    const month = monthIndex(departure || today);
    const scroll = scrollRef.current;
    const section = scroll?.querySelector<HTMLElement>(`[data-month="${month}"]`);
    if (scroll && section) {
      scroll.scrollTop = section.offsetTop - scroll.clientTop - 8;
    } else {
      scrollTarget.current = month;
      setMonths(monthsAround(month, firstMonth));
    }
  }

  function selectDate(date: string) {
    if (roundTrip && activeField === 'return' && departure) {
      setReturnDate(date);
      setActiveField('departure');
    } else {
      setDeparture(date);
      if (returnDate && date > returnDate) setReturnDate(null);
      if (roundTrip) setActiveField('return');
    }
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, date: string) {
    const offset = dayKeys[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const next = fromDate(date);
    next.setUTCDate(next.getUTCDate() + offset);
    if (next.getUTCFullYear() > 9999) return;
    const nextDay = toDate(next);
    if (nextDay < earliest) return;
    focusDay.current = nextDay;
    setFocusedDay(nextDay);
    const month = monthIndex(nextDay);
    if (month < months.first || month > months.last) {
      setMonths(({ first, last }) => ({
        first: Math.min(first, month),
        last: Math.max(last, month),
      }));
    }
  }

  return (
    <FlightSheet
      className="flight-date-dialog"
      title="Выберите даты"
      titleId={titleId}
      closeLabel="Закрыть календарь"
      trigger={trigger}
      confirmDisabled={!departure}
      onConfirm={() =>
        onConfirm({ departureDate: departure, returnDate: roundTrip ? returnDate : null })
      }
      onClose={onClose}
      focusAfterConfirm={focusAfterConfirm}
    >
      <div className="flight-date-main">
        <div className="flight-date-controls">
          <div
            className="flight-date-modes"
            role="group"
            aria-label="Тип поездки"
            data-round-trip={roundTrip}
          >
            <button
              type="button"
              className="text-sm font-medium"
              aria-pressed={!roundTrip}
              onClick={() => {
                setRoundTrip(false);
                editDeparture();
              }}
            >
              Только туда
            </button>
            <button
              type="button"
              className="text-sm font-medium"
              aria-pressed={roundTrip}
              onClick={() => {
                if (!roundTrip) editDeparture();
                setRoundTrip(true);
              }}
            >
              Туда и обратно
            </button>
          </div>
        </div>

        <div className="flight-date-scroll" ref={scrollRef}>
          {months.first > firstMonth && (
            <div ref={earlierMonths} className="flight-date-sentinel" aria-hidden="true" />
          )}
          {Array.from({ length: months.last - months.first + 1 }, (_, index) => {
            const month = months.first + index;
            const { label: monthLabel, leadingDays, days } = calendarMonth(month);
            const headingId = `${monthId}-${month}`;
            return (
              <section key={month} data-month={month} className="flight-date-month">
                <h3 id={headingId} className="text-base font-semibold leading-6">
                  {monthLabel}
                </h3>
                <div
                  className="flight-date-grid flight-date-weekdays text-xs font-medium"
                  aria-hidden="true"
                >
                  {weekdays.map((day) => (
                    <span key={day}>{day}</span>
                  ))}
                </div>
                <div
                  className="flight-date-grid flight-date-days"
                  role="group"
                  aria-labelledby={headingId}
                >
                  {Array.from({ length: leadingDays }, (_, index) => (
                    <span key={index} aria-hidden="true" />
                  ))}
                  {days.map(({ day, date, label }) => {
                    const {
                      selected,
                      left: connectsLeft,
                      right: connectsRight,
                    } = rangeCell(date, departure, end);
                    return (
                      <div
                        key={date}
                        className="flight-date-cell"
                        data-from={connectsLeft}
                        data-to={connectsRight}
                      >
                        <button
                          type="button"
                          className="text-base font-normal"
                          data-date={date}
                          aria-label={label}
                          aria-current={date === today ? 'date' : undefined}
                          aria-pressed={selected}
                          disabled={date < earliest}
                          tabIndex={date === tabDay ? 0 : -1}
                          onFocus={() => setFocusedDay(date)}
                          onKeyDown={(event) => moveFocus(event, date)}
                          onClick={() => selectDate(date)}
                        >
                          {day}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {months.last < lastMonth && (
            <div ref={laterMonths} className="flight-date-sentinel" aria-hidden="true" />
          )}
        </div>
      </div>
    </FlightSheet>
  );
}
