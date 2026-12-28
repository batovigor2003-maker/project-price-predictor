'use client';

import type { RefObject } from 'react';
import { localAirportOptions, type AirportOption } from '@/lib/airport-options';
import { SuggestionField, type SuggestionDraft } from './suggestion-field';

async function lookupAirports(
  path: string,
  query: string,
  signal: AbortSignal,
): Promise<{ options: AirportOption[]; incomplete?: boolean }> {
  const response = await fetch(`${path}?q=${encodeURIComponent(query)}`, { signal });
  if (!response.ok) throw new Error('Airport lookup failed');
  return response.json();
}

const searchAirports = (query: string, signal: AbortSignal) =>
  lookupAirports('/api/airports', query, signal);
const searchDirectory = (query: string, signal: AbortSignal) =>
  lookupAirports('/api/airport-directory', query, signal);

export function AirportField({
  label,
  selection,
  onSelect,
  concreteOnly = false,
  draftInput,
  invalid = false,
  inputRef,
}: {
  label: string;
  concreteOnly?: boolean;
  draftInput?: SuggestionDraft;
  invalid?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  selection: AirportOption | null;
  onSelect: (option: AirportOption | null) => void;
}) {
  const selectedAirport = concreteOnly ? selection : null;

  return (
    <SuggestionField
      label={label}
      required={concreteOnly}
      placeholder="Город или аэропорт"
      selection={selection}
      onSelect={onSelect}
      draftInput={draftInput}
      inputRef={inputRef}
      invalid={invalid}
      findOptions={(query) =>
        selectedAirport ? [selectedAirport] : localAirportOptions(query, concreteOnly)
      }
      searchOptions={selectedAirport ? undefined : concreteOnly ? searchDirectory : searchAirports}
      queryForSelection={(option) =>
        option.label.endsWith(', все аэропорты') ? option.label.split(',')[0] : option.code
      }
      formatSelection={
        concreteOnly ? ({ label, code, city }) => (city ?? label) + ', ' + code : undefined
      }
      renderSelection={
        concreteOnly
          ? ({ label, code, city }) => (
              <>
                <span className="truncate">{city ?? label},</span>{' '}
                <span className="shrink-0 text-[var(--muted)]">{code}</span>
              </>
            )
          : undefined
      }
      renderOption={(option) =>
        concreteOnly ? (
          <span className="self-center">
            {option.label}, <span className="text-[var(--muted)]">{option.code}</span>
          </span>
        ) : (
          <>
            <span>{option.label}</span>
            <small>{option.detail}</small>
          </>
        )
      }
      noMatches="Аэропорты не найдены"
      loadingMessage="Ищем аэропорты…"
      failureMessage="Поиск аэропортов временно недоступен"
    />
  );
}
