'use client';

import { useEffect, useId, useState, type KeyboardEvent } from 'react';

type Suggestion = { code: string; label: string };
type LookupResult<T> = { options?: T[]; incomplete?: boolean };

export function SuggestionField<T extends Suggestion>({
  label, placeholder, selection, onSelect, findOptions, searchOptions, queryForSelection, formatSelection,
  renderOption, noMatches, loadingMessage, failureMessage, initialText = '', className = 'airport-field', invalid = false,
}: {
  label: string;
  placeholder: string;
  selection: T | null;
  onSelect: (option: T | null) => void;
  findOptions: (query: string) => T[];
  searchOptions?: (query: string, signal: AbortSignal) => Promise<LookupResult<T>>;
  queryForSelection?: (selected: T) => string;
  formatSelection?: (selected: T) => string;
  renderOption: (option: T) => React.ReactNode;
  noMatches: string;
  loadingMessage?: string;
  failureMessage?: string;
  initialText?: string;
  className?: string;
  invalid?: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState(initialText);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [remote, setRemote] = useState<(LookupResult<T> & { query: string }) | null>(null);
  const text = selection ? formatSelection?.(selection) ?? selection.label : draft;
  const query = selection ? queryForSelection?.(selection) ?? '' : draft.trim();
  const local = findOptions(query);
  const current = remote?.query === query ? remote : null;
  const options = current?.options ?? local;
  const expanded = open;
  const listId = `${id}-options`;

  useEffect(() => {
    if (!searchOptions || !open || query.length < 2) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const result = await searchOptions(query, controller.signal);
        if (!controller.signal.aborted) setRemote({ query, ...result });
      } catch {
        if (!controller.signal.aborted) setRemote({ query, incomplete: true });
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [searchOptions, open, query]);

  function choose(option: T) {
    onSelect(option);
    setDraft('');
    setOpen(false);
    setActive(-1);
  }

  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, id, open]);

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
    const candidate = options[active] ?? (options.length === 1 ? options[0] : undefined);
    if (event.key === 'Enter' && open && candidate) {
      event.preventDefault();
      choose(candidate);
    } else if (event.key === 'Enter' && !selection) {
      event.preventDefault();
      setOpen(true);
    }
  }

  return <div className={className} data-field-invalid={invalid || undefined}>
    <label htmlFor={id} className="mb-px block text-xs font-medium text-[var(--muted)]">{label}</label>
    <input
      id={id} role="combobox" aria-autocomplete="list" aria-expanded={expanded}
      aria-controls={expanded ? listId : undefined}
      aria-activedescendant={expanded && options[active] ? `${id}-option-${active}` : undefined}
      spellCheck={false} aria-invalid={invalid || undefined} autoComplete="off" maxLength={80} placeholder={placeholder} value={text}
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
          id={`${id}-option-${index}`} role="option" aria-selected={active === index} key={option.code}
          onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}
        >
          {renderOption(option)}
        </li>)}
      </ul>
      {options.length === 0 && <p role="status">{current?.incomplete ? failureMessage : searchOptions && !current && query.length >= 2 ? loadingMessage : noMatches}</p>}
    </div>}
  </div>;
}
