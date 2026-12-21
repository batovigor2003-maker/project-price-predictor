const shortMonths = ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const shortWeekdays = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

export function flightDateLabel(value: string, withWeekday = false): string {
  const date = new Date(`${value}T00:00:00Z`);
  const month = shortMonths[date.getUTCMonth()];
  const day = date.getUTCDate();
  if (!withWeekday) return `${day} ${month}`;

  return `${day} ${month.replace(/\.$/, '')}, ${shortWeekdays[date.getUTCDay()]}`;
}
