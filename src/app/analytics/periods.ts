export const defaultPeriod = { key: 'week', label: 'Неделя', days: 7 };
export function previousPeriod(from: string, to: string, today: string) {
  if (to === today) return null;
  const end = Date.parse(from) - 86400000;
  const start = end - (Date.parse(to) - Date.parse(from));
  return {
    from: new Date(start).toISOString().slice(0, 10),
    to: new Date(end).toISOString().slice(0, 10),
  };
}
export const periods = [
  { key: 'today', label: 'Сегодня', days: 1 },
  { key: 'yesterday', label: 'Вчера', days: 1 },
  defaultPeriod,
  { key: 'month', label: 'Месяц', days: 30 },
  { key: 'quarter', label: 'Квартал', days: 90 },
];

export function rangeFor(today: string, period: (typeof periods)[number]) {
  const end = Date.parse(today) - (period.key === 'yesterday' ? 86400000 : 0);
  return {
    from: new Date(end - (period.days - 1) * 86400000).toISOString().slice(0, 10),
    to: new Date(end).toISOString().slice(0, 10),
  };
}
