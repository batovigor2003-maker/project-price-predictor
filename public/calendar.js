export const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const monthFormat = new Intl.DateTimeFormat('ru-RU', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const accessibleDate = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'full',
  timeZone: 'UTC',
});
export const fromDate = (value) => new Date(value + 'T00:00:00Z');
export const toDate = (value) => value.toISOString().slice(0, 10);
export const monthIndex = (value) => Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1;
export const monthStart = (index) => new Date(Date.UTC(Math.floor(index / 12), index % 12, 1));

export function calendarMonth(month) {
  const firstDay = monthStart(month);
  const prefix = toDate(firstDay).slice(0, 8);
  const leadingDays = (firstDay.getUTCDay() + 6) % 7;
  const monthLength = new Date(monthStart(month + 1).getTime() - 86400000).getUTCDate();
  const label = monthFormat
    .formatToParts(firstDay)
    .filter(({ type }) => type === 'month' || type === 'year')
    .map(({ value }) => value)
    .join(' ');
  const days = Array.from({ length: monthLength }, (_, i) => {
    const day = i + 1;
    const date = prefix + String(day).padStart(2, '0');
    return { day, date, label: accessibleDate.format(fromDate(date)) };
  });
  return { label: label[0].toUpperCase() + label.slice(1), leadingDays, days };
}

export function rangeCell(date, start, end) {
  return {
    selected: date === start || date === end,
    left: Boolean(end && date > start && date <= end && !date.endsWith('-01')),
    right: Boolean(
      end &&
      date >= start &&
      date < end &&
      toDate(new Date(fromDate(date).getTime() + 86400000)).slice(0, 7) === date.slice(0, 7),
    ),
  };
}
