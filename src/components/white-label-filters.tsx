import { useRef, useState, type PointerEvent, type CSSProperties } from 'react';
import { ArrowDownUp, ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { AirlineLogo } from './airline-logo';
import { carrierCode, type Card, type Filters } from '@/lib/white-label';
import { FlightSheet } from './flight-sheet';
import styles from './white-label-results.module.css';

type Props = { cards: Card[]; filters: Filters; onChange: (filters: Filters) => void };
type Panel = 'filters' | 'airlines' | 'sort';
const titles = { filters: 'Фильтры', airlines: 'Авиакомпании', sort: 'Сортировка' };
const formatTime = (minutes: number) =>
  [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':');

function DepartureTime({
  range,
  change,
}: {
  range?: [number, number];
  change: (value: [number, number] | undefined) => void;
}) {
  const [from, to] = range ?? [0, 1439];
  const handle = useRef<'from' | 'to' | null>(null);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const value = Math.round(Math.max(0, Math.min(1, (event.clientX - left) / width)) * 1439);
    if (event.type === 'pointerdown') {
      event.currentTarget.setPointerCapture(event.pointerId);
      handle.current = value < (from + to) / 2 ? 'from' : 'to';
    }
    if (handle.current === 'from') update(Math.min(value, to), to);
    if (handle.current === 'to') update(from, Math.max(value, from));
  };
  const update = (start: number, end: number) =>
    change(start === 0 && end === 1439 ? undefined : [start, end]);
  return (
    <fieldset className={styles.group}>
      <legend>Время вылета</legend>
      <div className={styles.timeLabels}>
        <span>{formatTime(from)}</span>
        <span>{formatTime(to)}</span>
      </div>
      <div
        className={styles.range}
        onPointerDown={move}
        onPointerMove={move}
        onLostPointerCapture={() => {
          handle.current = null;
        }}
        style={
          { '--from': (from / 1439) * 100 + '%', '--to': (to / 1439) * 100 + '%' } as CSSProperties
        }
      >
        <input
          type="range"
          min="0"
          max="1439"
          value={from}
          aria-label="Вылет с"
          aria-valuetext={formatTime(from)}
          onChange={(e) => update(Math.min(Number(e.target.value), to), to)}
        />
        <input
          type="range"
          min="0"
          max="1439"
          value={to}
          aria-label="Вылет до"
          aria-valuetext={formatTime(to)}
          onChange={(e) => update(from, Math.max(Number(e.target.value), from))}
        />
      </div>
    </fieldset>
  );
}

export function WhiteLabelFilters({ cards, filters, onChange }: Props) {
  const [sheet, setSheet] = useState<{ panel: Panel; trigger: HTMLButtonElement } | null>(null);
  const [draft, setDraft] = useState<Filters>({});
  const legs = cards.flatMap((card) => card.legs);
  const airlines = [...new Set(legs.flatMap((leg) => (leg.airline ? [leg.airline] : [])))].sort(
    (a, b) => a.localeCompare(b, 'ru'),
  );
  const airports = [...new Set(legs.flatMap((leg) => leg.airports))].sort();
  const stops = [...new Set(legs.flatMap((leg) => (leg.stops === null ? [] : [leg.stops])))].sort(
    (a, b) => a - b,
  );
  const open = (panel: Panel, trigger: HTMLButtonElement) => {
    setDraft(filters);
    setSheet({ panel, trigger });
  };
  const clear = () => {
    if (sheet?.panel === 'airlines') setDraft({ ...draft, airlines: undefined });
    else if (sheet?.panel === 'sort') setDraft({ ...draft, sort: undefined });
    else setDraft({ sort: draft.sort });
  };
  const active = Boolean(
    filters.bag ||
    filters.stops !== undefined ||
    filters.airlines?.length ||
    filters.departure ||
    filters.airport ||
    filters.maxPrice ||
    filters.maxMinutes,
  );
  const radio = (name: string, label: string, checked: boolean, action: () => void) => (
    <label className={styles.row} key={label}>
      <input type="radio" name={name} checked={checked} onChange={action} />
      {label}
    </label>
  );
  const choices = (
    key: 'airport' | 'maxMinutes' | 'maxPrice',
    title: string,
    items: [string | number, string][],
  ) => (
    <fieldset className={styles.group}>
      <legend>{title}</legend>
      {radio(key, 'Любые', draft[key] === undefined, () =>
        setDraft({ ...draft, [key]: undefined }),
      )}
      {items.map(([value, label]) =>
        radio(key, label, draft[key] === value, () => setDraft({ ...draft, [key]: value })),
      )}
    </fieldset>
  );
  return (
    <>
      <div className={styles.filters} role="group" aria-label="Фильтры билетов">
        <button
          type="button"
          className={styles.chip}
          data-active={active}
          onClick={(e) => open('filters', e.currentTarget)}
        >
          <SlidersHorizontal aria-hidden size={18} />
          Фильтры
        </button>
        <button
          type="button"
          aria-label="Сортировка"
          className={styles.chip}
          data-active={Boolean(filters.sort)}
          onClick={(e) => open('sort', e.currentTarget)}
        >
          <ArrowDownUp aria-hidden size={18} />
        </button>
        <button
          type="button"
          className={styles.chip}
          aria-pressed={Boolean(filters.bag)}
          onClick={() => onChange({ ...filters, bag: !filters.bag })}
        >
          С багажом
        </button>
        <button
          type="button"
          className={styles.chip}
          aria-pressed={filters.stops === 0}
          onClick={() => onChange({ ...filters, stops: filters.stops === 0 ? undefined : 0 })}
        >
          Прямые{filters.stops === 0 && <X aria-hidden size={15} />}
        </button>
        <button
          type="button"
          className={styles.chip}
          data-active={Boolean(filters.airlines?.length)}
          onClick={(e) => open('airlines', e.currentTarget)}
        >
          Авиакомпании{filters.airlines?.length ? ' · ' + filters.airlines.length : ''}
          <ChevronDown aria-hidden size={15} />
        </button>
      </div>
      {sheet && (
        <FlightSheet
          className={styles.sheet}
          title={titles[sheet.panel]}
          titleId="white-label-filter-title"
          closeLabel="Закрыть"
          trigger={sheet.trigger}
          onClose={() => setSheet(null)}
          onConfirm={() => onChange(draft)}
          headerAction={
            <button type="button" className={styles.reset} onClick={clear}>
              Сбросить
            </button>
          }
        >
          <div className={styles.options}>
            {sheet.panel === 'sort' ? (
              <fieldset className={styles.group}>
                {radio('sort', 'Порядок поиска', !draft.sort, () =>
                  setDraft({ ...draft, sort: undefined }),
                )}
                {radio('sort', 'Сначала дешевле', draft.sort === 'price', () =>
                  setDraft({ ...draft, sort: 'price' }),
                )}
                {radio('sort', 'Сначала быстрее', draft.sort === 'duration', () =>
                  setDraft({ ...draft, sort: 'duration' }),
                )}
              </fieldset>
            ) : (
              <>
                {sheet.panel === 'filters' && (
                  <>
                    <fieldset className={styles.group}>
                      <legend>Пересадки</legend>
                      {radio('stops', 'Все варианты', draft.stops === undefined, () =>
                        setDraft({ ...draft, stops: undefined }),
                      )}
                      {radio('stops', 'Без пересадок', draft.stops === 0, () =>
                        setDraft({ ...draft, stops: 0 }),
                      )}
                      {stops
                        .filter((n) => n > 0)
                        .map((n) =>
                          radio(
                            'stops',
                            n === 1 ? 'До 1 пересадки' : 'До ' + n + ' пересадок',
                            draft.stops === n,
                            () => setDraft({ ...draft, stops: n }),
                          ),
                        )}
                    </fieldset>
                    <fieldset className={styles.group}>
                      <legend>Багаж</legend>
                      {radio('bag', 'Любой', !draft.bag, () => setDraft({ ...draft, bag: false }))}
                      {radio('bag', 'С багажом', !!draft.bag, () =>
                        setDraft({ ...draft, bag: true }),
                      )}
                    </fieldset>
                    <DepartureTime
                      range={draft.departure}
                      change={(departure) => setDraft({ ...draft, departure })}
                    />
                  </>
                )}
                <fieldset className={styles.group}>
                  {sheet.panel === 'filters' && <legend>Авиакомпании</legend>}
                  {airlines.map((name) => (
                    <label key={name} className={styles.row}>
                      <input
                        type="checkbox"
                        checked={Boolean(draft.airlines?.includes(name))}
                        onChange={(e) => {
                          const selected = draft.airlines ?? [];
                          setDraft({
                            ...draft,
                            airlines: e.target.checked
                              ? [...selected, name]
                              : selected.filter((item) => item !== name),
                          });
                        }}
                      />
                      <AirlineLogo code={carrierCode(name)} />
                      {name}
                    </label>
                  ))}
                  {!airlines.length && <p>Авиакомпании не указаны</p>}
                </fieldset>
                {sheet.panel === 'filters' && (
                  <>
                    {choices(
                      'airport',
                      'Аэропорты',
                      airports.map((code) => [code, code]),
                    )}
                    {choices(
                      'maxMinutes',
                      'Время в пути',
                      [3, 5, 8, 12, 24].map((h) => [h * 60, 'До ' + h + ' ч']),
                    )}
                    {choices(
                      'maxPrice',
                      'Цена',
                      [5000, 10000, 15000, 20000, 30000, 50000].map((price) => [
                        price,
                        'До ' + price.toLocaleString('ru-RU') + ' ₽',
                      ]),
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </FlightSheet>
      )}
    </>
  );
}
