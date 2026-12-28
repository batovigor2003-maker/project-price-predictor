'use client';

import { trackStep } from '@/lib/attribution';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';

type Suggestion = { code: string; label: string };
type LookupResult<T> = { options?: T[]; incomplete?: boolean };
export type SuggestionDraft = { value: string; onChange: (value: string) => void };

export function SuggestionField<T extends Suggestion>({
  label,
  placeholder,
  selection,
  onSelect,
  findOptions,
  searchOptions,
  queryForSelection,
  formatSelection,
  renderSelection,
  renderOption,
  noMatches,
  loadingMessage,
  failureMessage,
  draftInput,
  className = 'airport-field',
  invalid = false,
  required = false,
  keepListWithinPage = false,
  inputRef: externalInputRef,
}: {
  label: string;
  placeholder: string;
  selection: T | null;
  onSelect: (option: T | null) => void;
  findOptions: (query: string) => T[];
  searchOptions?: (query: string, signal: AbortSignal) => Promise<LookupResult<T>>;
  queryForSelection?: (selected: T) => string;
  formatSelection?: (selected: T) => string;
  renderSelection?: (selected: T) => React.ReactNode;
  renderOption: (option: T) => React.ReactNode;
  noMatches: string;
  loadingMessage?: string;
  failureMessage?: string;
  draftInput?: SuggestionDraft;
  className?: string;
  invalid?: boolean;
  required?: boolean;
  keepListWithinPage?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const id = useId();
  const localInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? localInputRef;
  const popupRef = useRef<HTMLDivElement>(null);
  const [localDraft, setLocalDraft] = useState('');
  const draft = draftInput?.value ?? localDraft;
  const setDraft = draftInput?.onChange ?? setLocalDraft;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [remote, setRemote] = useState<(LookupResult<T> & { query: string }) | null>(null);
  const text = selection ? (formatSelection?.(selection) ?? selection.label) : draft;
  const displayedSelection = selection && renderSelection?.(selection);
  const query = selection ? (queryForSelection?.(selection) ?? '') : draft.trim();
  const local = findOptions(query);
  const current = remote?.query === query ? remote : null;
  const options = current?.options ?? local;
  const expanded = open;
  const empty = expanded && query.length >= 2 && !options.length && (!searchOptions || current);
  useEffect(() => {
    if (empty) trackStep('suggestions', current?.incomplete ? 'failed' : 'empty');
  }, [empty, current?.incomplete]);
  const listId = `${id}-options`;

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (open || !selection || !input || input !== document.activeElement) return;
    input.setSelectionRange(text.length, text.length);
  }, [inputRef, open, selection, text]);

  useLayoutEffect(() => {
    const popup = popupRef.current;
    const page = popup?.closest('main');
    if (!expanded || !keepListWithinPage || !popup || !page) return;

    const constrainHeight = () => {
      const pageBottom = Math.max(
        page.getBoundingClientRect().bottom,
        document.documentElement.clientHeight,
      );
      const available = Math.max(0, pageBottom - popup.getBoundingClientRect().top);
      popup.style.setProperty('--available-options-space', `${Math.floor(available)}px`);
    };

    constrainHeight();
    const observer = new ResizeObserver(constrainHeight);
    observer.observe(page);
    window.addEventListener('resize', constrainHeight);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', constrainHeight);
    };
  }, [expanded, keepListWithinPage]);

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
    if (window.matchMedia('(pointer: coarse)').matches) inputRef.current?.blur();
  }

  useEffect(() => {
    if (open && active >= 0)
      document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: 'nearest' });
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

  return (
    <div className={className} data-field-invalid={invalid || undefined}>
      <label htmlFor={id} className="mb-px block text-xs font-medium text-[var(--muted)]">
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          className={displayedSelection ? 'suggestion-input-rendered' : undefined}
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={expanded && options[active] ? `${id}-option-${active}` : undefined}
          spellCheck={false}
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          maxLength={80}
          placeholder={placeholder}
          value={text}
          onFocus={(event) => {
            event.target.select();
            setOpen(true);
            setActive(-1);
          }}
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
        {displayedSelection && (
          <span aria-hidden="true" className="suggestion-selected-text">
            {displayedSelection}
          </span>
        )}
      </div>
      {expanded && (
        <div ref={popupRef} className="airport-options">
          <ul id={listId} role="listbox" aria-label={label}>
            {options.map((option, index) => (
              <li
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={active === index}
                key={option.code}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                {renderOption(option)}
              </li>
            ))}
          </ul>
          {options.length === 0 && (
            <p role="status">
              {current?.incomplete
                ? failureMessage
                : searchOptions && !current && query.length >= 2
                  ? loadingMessage
                  : noMatches}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
