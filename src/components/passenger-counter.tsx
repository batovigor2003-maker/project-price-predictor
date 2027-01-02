import { Minus, Plus } from 'lucide-react';
export function Counter({
  label,
  detail,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  detail: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-2">
      <div>
        <p className="text-base font-medium">{label}</p>
        <p className="mt-0.5 text-sm text-[var(--muted)]">{detail}</p>
      </div>
      <div className="flex shrink-0 items-center rounded-full bg-[var(--field)]">
        <button
          type="button"
          aria-label={`Уменьшить: ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className="counter-button"
        >
          <Minus size={17} aria-hidden="true" />
        </button>
        <span className="w-6 text-center text-lg font-semibold tabular-nums">{value}</span>
        <button
          type="button"
          aria-label={`Увеличить: ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="counter-button"
        >
          <Plus size={17} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
