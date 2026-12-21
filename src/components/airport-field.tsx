'use client';

import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { localAirportOptions, type AirportOption } from '@/lib/airport-options';

export function AirportField({ label, selection, onSelect }: {
  label: string;
  selection: AirportOption | null;
  onSelect: (option: AirportOption | null) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [remote, setRemote] = useState<{ query: string; options: AirportOption[]; incomplete?: boolean } | null>(null);
  const text = selection?.label ?? draft;
  const query = selection ? (selection.label.endsWith(', все аэропорты') ? selection.label.split(',')[0] : selection.code) : draft.trim();
  const local = localAirportOptions(query);
  const current = remote?.query === query ? remote : null;
  const options = current?.options ?? local;
  const expanded = open;
  const listId = `${id}-options`;

  useEffect(() => {
    if (!open || query.length < 2) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/airports?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Airport lookup failed');
        const result = await response.json();
        if (!controller.signal.aborted) setRemote({ query, options: result.options, incomplete: result.incomplete });
      } catch {
        if (!controller.signal.aborted) setRemote({ query, options: localAirportOptions(query), incomplete: true });
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [open, query]);

  function choose(option: AirportOption) {
    onSelect(option);
    setDraft('');
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((previous) => Math.max(0, Math.min(options.length - 1, previous + step)));
    }
    if (event.key === 'Enter' && open && options[active]) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === 'Enter' && !selection) {
      event.preventDefault();
      setOpen(true);
    }
  }

  return <div className="airport-field">
    <label htmlFor={id} className="mb-px block text-xs font-medium text-[var(--muted)]">{label}</label>
    <input
      id={id} role="combobox" aria-autocomplete="list" aria-expanded={expanded}
      aria-controls={expanded ? listId : undefined}
      aria-activedescendant={expanded && options[active] ? `${id}-${options[active].code}` : undefined}
      autoComplete="off" maxLength={80} placeholder="Город или аэропорт" value={text}
      onFocus={(event) => { event.target.select(); setOpen(true); setActive(-1); }}
      onClick={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onChange={(event) => {
        setDraft(event.target.value);
        if (selection) onSelect(null);
        setOpen(true);
        setActive(-1);
      }}
      onKeyDown={onKeyDown}
    />
    {expanded && <div className="airport-options">
      <ul id={listId} role="listbox" aria-label={label}>
        {options.map((option, index) => <li
          id={`${id}-${option.code}`} role="option" aria-selected={active === index} key={option.code}
          onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}
        >
          <span>{option.label}</span>
          <small>{option.detail}</small>
        </li>)}
      </ul>
      {options.length === 0 && <p role="status">{current?.incomplete ? 'Поиск аэропортов временно недоступен' :
        current || query.length < 2 ? 'Аэропорты не найдены' : 'Ищем аэропорты…'}</p>}
    </div>}
  </div>;
}
