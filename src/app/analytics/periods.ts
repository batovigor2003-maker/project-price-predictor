export const defaultPeriod = { key: 'week', label: 'Неделя', days: 7 };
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
