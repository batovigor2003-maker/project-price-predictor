// Formats a price in rubles: 10150 -> "10 150 ₽" (no-break space as thousands separator).
export const formatRub = (value: number): string =>
  `${Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")} ₽`;

// Demo data shown on the landing (illustration only, not real prices).
export const DEMO = {
  from: { code: "SVO", city: "Москва" },
  to: { code: "AER", city: "Сочи" },
  trip: "12–19 дек · 1 взрослый",
  yesterdayRub: 8940,
  todayRub: 10150,
  chartTitle: "Вероятность снижения до вылета",
};

// Two illustrative forecasts, not decision thresholds.
export const FORECASTS = [
  {
    state: "wait",
    arrow: "↘",
    label: "Цена может снизиться",
    probability: "78%",
    advice: "Можно подождать",
  },
  {
    state: "buy",
    arrow: "↗",
    label: "Цена вряд ли снизится",
    probability: "26%",
    advice: "Лучше купить сейчас",
  },
] as const;

export const CYCLE_MS = 2800;

export function segmentFill(probability: number, index: number): string {
  return `${Math.min(100, Math.max(0, (probability - index * 10) * 10))}%`;
}
