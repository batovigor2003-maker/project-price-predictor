'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { formatPriceInput } from '@/lib/price-check';

export function PriceInput({ value, onChange, inputRef, invalid }: {
  value: string;
  onChange: (value: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  invalid: boolean;
}) {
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

  return <input
    className="min-w-0 truncate bg-transparent text-base font-medium placeholder:text-[var(--muted)]"
    ref={inputRef}
    type="text"
    inputMode="decimal"
    autoComplete="off"
    maxLength={18}
    value={value ? `${value} ₽` : ''}
    placeholder="Например, 9 500 ₽"
    aria-invalid={invalid || undefined}
    onChange={(event) => update(event.target.value, event.target.selectionStart ?? event.target.value.length)}
    onSelect={(event) => {
      const field = event.currentTarget;
      if (field.selectionStart === field.selectionEnd && (field.selectionStart ?? 0) > value.length) {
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
  />;
}
