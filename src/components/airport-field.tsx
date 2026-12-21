'use client';

import { localAirportOptions, type AirportOption } from '@/lib/airport-options';
import { SuggestionField } from './suggestion-field';

async function lookupAirports(path: string, query: string, signal: AbortSignal): Promise<{ options: AirportOption[]; incomplete?: boolean }> {
  const response = await fetch(`${path}?q=${encodeURIComponent(query)}`, { signal });
  if (!response.ok) throw new Error('Airport lookup failed');
  return response.json();
}

const searchAirports = (query: string, signal: AbortSignal) => lookupAirports('/api/airports', query, signal);
const searchDirectory = (query: string, signal: AbortSignal) => lookupAirports('/api/airport-directory', query, signal);

export function AirportField({ label, selection, onSelect, concreteOnly = false, initialText = '', invalid = false }: {
  label: string;
  concreteOnly?: boolean;
  initialText?: string;
  invalid?: boolean;
  selection: AirportOption | null;
  onSelect: (option: AirportOption | null) => void;
}) {
  return <SuggestionField
    label={label}
    placeholder="Город или аэропорт"
    selection={selection}
    onSelect={onSelect}
    initialText={initialText}
    invalid={invalid}
    findOptions={(query) => localAirportOptions(query, concreteOnly)}
    searchOptions={concreteOnly ? searchDirectory : searchAirports}
    queryForSelection={(option) => option.label.endsWith(', все аэропорты') ? option.label.split(',')[0] : option.code}
    formatSelection={concreteOnly ? ({ label, code, city }) => (city ?? label) + ', ' + code : undefined}
    renderOption={(option) => concreteOnly
      ? <span className="self-center">{option.label}, <span className="text-[var(--muted)]">{option.code}</span></span>
      : <><span>{option.label}</span><small>{option.detail}</small></>}
    noMatches="Аэропорты не найдены"
    loadingMessage="Ищем аэропорты…"
    failureMessage="Поиск аэропортов временно недоступен"
  />;
}
