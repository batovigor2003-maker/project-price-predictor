'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { formatPriceInput } from '@/lib/price-check';

export function PriceField({
  children,
  inputId,
  invalid,
}: {
  children: ReactNode;
  inputId?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const hintId = useId();

  useEffect(() => {
    if (!open) return;
    const timeout = window.setTimeout(() => setOpen(false), 4000);
    function closeOutside(event: Event) {
      if (
        !container.current?.contains(event.target as Node) ||
        event.target instanceof HTMLInputElement
      )
        setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={container} className="relative">
      <div
        className="date-control relative grid min-h-14 min-w-0 content-center py-2 pl-4 pr-9 text-left price-check-price-field"
        data-field-invalid={invalid || undefined}
      >
        <label htmlFor={inputId} className="block text-xs font-medium text-[var(--muted)]">
          Цена билета
        </label>
        {children}
        {inputId && (
          <button
            type="button"
            className="price-help-button action-control"
            aria-label="Какую цену указать"
            aria-expanded={open}
            aria-controls={hintId}
            aria-describedby={open ? hintId : undefined}
            onClick={() => setOpen(!open)}
          >
            <span aria-hidden>?</span>
          </button>
        )}
      </div>
      {inputId && (
        <p id={hintId} aria-hidden={!open} className="price-help-text">
          Укажите цену с сайта авиакомпании или агрегатора за одного взрослого в экономе.{' '}
          <span className="mt-1 block">Туда-обратно — укажите общую цену за оба перелёта.</span>
        </p>
      )}
    </div>
  );
}

export function PriceInput({
  value,
  onChange,
  inputRef,
  invalid,
}: {
  value: string;
  onChange: (value: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  invalid: boolean;
}) {
  const inputId = useId();
  const nextCaret = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (nextCaret.current === null) return;
    inputRef.current?.setSelectionRange(nextCaret.current, nextCaret.current);
    nextCaret.current = null;
  }, [inputRef, value]);

  function update(raw: string, caret: number) {
    const formatted = formatPriceInput(raw);
    if (formatted === null) return;

    const characters = raw.slice(0, caret).replace(/[^0-9,.]/g, '').length;
    let position = 0;
    let seen = 0;
    while (position < formatted.length && seen < characters) {
      if (/[0-9,]/.test(formatted[position])) seen++;
      position++;
    }

    if (formatted === value) inputRef.current?.setSelectionRange(position, position);
    else {
      nextCaret.current = position;
      onChange(formatted);
    }
  }

  return (
    <PriceField inputId={inputId} invalid={invalid}>
      <input
        id={inputId}
        aria-required="true"
        className="min-w-0 truncate bg-transparent text-base font-medium placeholder:text-[var(--muted)]"
        ref={inputRef}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        maxLength={18}
        value={value ? `${value} ₽` : ''}
        placeholder="9 500 ₽"
        aria-invalid={invalid || undefined}
        onChange={(event) =>
          update(event.target.value, event.target.selectionStart ?? event.target.value.length)
        }
        onSelect={(event) => {
          const field = event.currentTarget;
          if (
            field.selectionStart === field.selectionEnd &&
            (field.selectionStart ?? 0) > value.length
          ) {
            field.setSelectionRange(value.length, value.length);
          }
        }}
        onKeyDown={(event) => {
          const field = event.currentTarget;
          const start = field.selectionStart;
          if (start === null || start !== field.selectionEnd) return;
          if (event.key === 'End') {
            event.preventDefault();
            field.setSelectionRange(value.length, value.length);
          } else if (event.key === 'Backspace' && value[start - 1] === ' ') {
            event.preventDefault();
            update(value.slice(0, start - 2) + value.slice(start), start - 2);
          } else if (event.key === 'Delete' && value[start] === ' ') {
            event.preventDefault();
            update(value.slice(0, start) + value.slice(start + 2), start);
          }
        }}
      />
    </PriceField>
  );
}
