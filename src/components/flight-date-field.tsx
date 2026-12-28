import { CalendarDays } from 'lucide-react';
import type { MouseEvent, RefObject } from 'react';
import { flightDateLabel } from '@/lib/flight-date-label';

export function FlightDateField({
  label,
  required,
  value,
  onClick,
  placeholder = 'Выберите дату',
  invalid = false,
  buttonRef,
}: {
  label: string;
  required?: boolean;
  value: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  placeholder?: string;
  invalid?: boolean;
  buttonRef?: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-haspopup="dialog"
      aria-invalid={invalid || undefined}
      data-field-invalid={invalid || undefined}
      onClick={onClick}
      className="date-control flex min-h-14 min-w-0 items-center justify-between gap-1 py-2 pl-4 pr-2.5 text-left sm:pr-4"
    >
      <span className="min-w-0">
        <span className="block text-xs font-medium text-[var(--muted)]">
          {label}
          {required && <span className="sr-only">, обязательное поле</span>}
        </span>
        <span
          className={`block truncate text-base font-medium ${value ? '' : 'text-[var(--muted)]'}`}
        >
          {value ? flightDateLabel(value, true) : placeholder}
        </span>
      </span>
      <CalendarDays
        size={16}
        className={`shrink-0 text-[var(--muted)] ${value ? 'max-[350px]:hidden' : 'hidden sm:block'}`}
        aria-hidden="true"
      />
    </button>
  );
}
