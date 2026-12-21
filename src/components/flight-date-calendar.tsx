'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { TicketInput } from '@/lib/demo-data';
import { FlightSheetFooter, FlightSheetHeader } from './flight-sheet';

export type FlightDates = Pick<TicketInput, 'departureDate' | 'returnDate'>;
export type DateFieldName = 'departure' | 'return';

const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const monthFormat = new Intl.DateTimeFormat('ru-RU', {
  month: 'long', year: 'numeric', timeZone: 'UTC',
});
const accessibleDate = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'full', timeZone: 'UTC',
});
const fromDate = (value: string) => new Date(value + 'T00:00:00Z');
const toDate = (value: Date) => value.toISOString().slice(0, 10);
const monthIndex = (value: string) => Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1;
const monthStart = (index: number) => new Date(Date.UTC(Math.floor(index / 12), index % 12, 1));
const lastMonth = monthIndex('9999-12-01');
const monthBatch = 6;
const dayKeys: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function monthsAround(month: number, firstMonth: number) {
  return { first: Math.max(firstMonth, month - 1), last: Math.min(lastMonth, month + monthBatch - 1) };
}

function todayDate() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

type Props = {
  value: FlightDates;
  field: DateFieldName;
  trigger: HTMLButtonElement;
  onConfirm: (dates: FlightDates) => void;
  onClose: () => void;
};

export function FlightDateCalendar({ value, field, trigger, onConfirm, onClose }: Props) {
  const titleId = useId();
  const monthId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const earlierMonths = useRef<HTMLDivElement>(null);
  const laterMonths = useRef<HTMLDivElement>(null);
  const scrollTarget = useRef<number | null>(null);
  const scrollAnchor = useRef<{ month: number; top: number } | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const focusDay = useRef<string | null>(null);
  const [today] = useState(todayDate);
  const [departure, setDeparture] = useState(value.departureDate >= today ? value.departureDate : '');
  const [returnDate, setReturnDate] = useState(value.returnDate && value.returnDate >= today ? value.returnDate : null);
  const [roundTrip, setRoundTrip] = useState(field === 'return' || Boolean(value.returnDate));
  const [activeField, setActiveField] = useState<DateFieldName>(field === 'return' && departure ? 'return' : 'departure');
  const [focusedDay, setFocusedDay] = useState('');
  const [confirming, setConfirming] = useState(false);
  const firstMonth = monthIndex(today);
  const selectedDay = (activeField === 'return' && returnDate) || departure;
  const [initialMonth] = useState(() => monthIndex(selectedDay || today));
  const [months, setMonths] = useState(() => monthsAround(initialMonth, firstMonth));
  const earliest = roundTrip && activeField === 'return' && departure ? departure : today;
  const end = roundTrip ? returnDate : null;
  const tabDay = focusedDay >= earliest ? focusedDay : selectedDay || earliest;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const scrollY = window.scrollY;
    const scrollX = window.scrollX;
    const gutter = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.setProperty('--date-calendar-scroll', `-${scrollY}px`);
    document.body.style.setProperty('--date-calendar-gutter', `${gutter}px`);
    document.documentElement.classList.add('date-calendar-open');
    dialog.showModal();
    scrollTarget.current = initialMonth;
    return () => {
      window.clearTimeout(closeTimer.current);
      document.documentElement.classList.remove('date-calendar-open');
      document.body.style.removeProperty('--date-calendar-scroll');
      document.body.style.removeProperty('--date-calendar-gutter');
      dialog.close();
      window.scrollTo({ top: scrollY, left: scrollX, behavior: 'instant' });
      trigger.focus({ preventScroll: true });
    };
  }, [initialMonth, trigger]);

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
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        if (entry.target === earlierMonths.current) {
          const anchor = scroll.querySelector<HTMLElement>(`[data-month="${months.first}"]`);
          if (anchor) scrollAnchor.current = { month: months.first, top: anchor.offsetTop };
          setMonths((current) => ({ ...current, first: Math.max(firstMonth, current.first - monthBatch) }));
        } else {
          setMonths((current) => ({ ...current, last: Math.min(lastMonth, current.last + monthBatch) }));
        }
      }
    }, { root: scroll, rootMargin: '120px 0px' });
    if (earlierMonths.current) observer.observe(earlierMonths.current);
    if (laterMonths.current) observer.observe(laterMonths.current);
    return () => observer.disconnect();
  }, [firstMonth, months]);

  function close(confirm = false) {
    const dialog = dialogRef.current;
    if (!dialog || closeTimer.current !== undefined) return;
    const finish = () => {
      if (confirm) onConfirm({ departureDate: departure, returnDate: roundTrip ? returnDate : null });
      onClose();
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    if (confirm) setConfirming(true);
    dialog.classList.add('is-closing');
    closeTimer.current = window.setTimeout(finish, 270);
  }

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
    if (closeTimer.current !== undefined) return;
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
      setMonths(({ first, last }) => ({ first: Math.min(first, month), last: Math.max(last, month) }));
    }
  }

  return <dialog
    ref={dialogRef}
    className="flight-sheet flight-date-dialog"
    aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); close(); }}
    onClick={(event) => { if (event.target === event.currentTarget) close(); }}
  >
    <div className="flight-date-sheet">
      <FlightSheetHeader title="Выберите даты" titleId={titleId} closeLabel="Закрыть календарь" onClose={() => close()} autoFocus/>

      <div className="flight-date-main">
        <div className="flight-date-controls">
          <div className="flight-date-modes" role="group" aria-label="Тип поездки" data-round-trip={roundTrip}>
            <button type="button" className="text-sm font-medium" aria-pressed={!roundTrip} onClick={() => { setRoundTrip(false); editDeparture(); }}>Только туда</button>
            <button type="button" className="text-sm font-medium" aria-pressed={roundTrip} onClick={() => { if (!roundTrip) editDeparture(); setRoundTrip(true); }}>Туда и обратно</button>
          </div>
        </div>

        <div className="flight-date-scroll" ref={scrollRef}>
          {months.first > firstMonth && <div ref={earlierMonths} className="flight-date-sentinel" aria-hidden="true"/>}
          {Array.from({ length: months.last - months.first + 1 }, (_, index) => {
            const month = months.first + index;
            const firstDay = monthStart(month);
            const prefix = toDate(firstDay).slice(0, 8);
            const leadingDays = (firstDay.getUTCDay() + 6) % 7;
            const monthLength = new Date(monthStart(month + 1).getTime() - 86_400_000).getUTCDate();
            const monthLabel = monthFormat.formatToParts(firstDay)
              .filter(({ type }) => type === 'month' || type === 'year')
              .map(({ value }) => value).join(' ');
            const headingId = `${monthId}-${month}`;
            return (
              <section key={month} data-month={month} className="flight-date-month">
                <h3 id={headingId} className="text-base font-semibold leading-6">{monthLabel[0].toUpperCase() + monthLabel.slice(1)}</h3>
                <div className="flight-date-grid flight-date-weekdays text-xs font-medium" aria-hidden="true">
                  {weekdays.map((day) => <span key={day}>{day}</span>)}
                </div>
                <div className="flight-date-grid flight-date-days" role="group" aria-labelledby={headingId}>
                  {Array.from({ length: leadingDays }, (_, index) => <span key={index} aria-hidden="true"/>)}
                  {Array.from({ length: monthLength }, (_, index) => {
                    const day = index + 1;
                    const date = prefix + String(day).padStart(2, '0');
                    const selected = date === departure || date === end;
                    const connectsLeft = Boolean(end && date > departure && date <= end && day > 1);
                    const connectsRight = Boolean(end && date >= departure && date < end && day < monthLength);
                    return <div key={date} className="flight-date-cell" data-from={connectsLeft} data-to={connectsRight}>
                      <button type="button" className="text-base font-normal" data-date={date} aria-label={accessibleDate.format(fromDate(date))} aria-current={date === today ? 'date' : undefined}
                        aria-pressed={selected} disabled={date < earliest} tabIndex={date === tabDay ? 0 : -1}
                        onFocus={() => setFocusedDay(date)} onKeyDown={(event) => moveFocus(event, date)} onClick={() => selectDate(date)}>
                        {day}
                      </button>
                    </div>;
                  })}
                </div>
              </section>
            );
          })}
          {months.last < lastMonth && <div ref={laterMonths} className="flight-date-sentinel" aria-hidden="true"/>}
        </div>
      </div>

      <FlightSheetFooter disabled={!departure} busy={confirming} onConfirm={() => close(true)}/>
    </div>
  </dialog>;
}
