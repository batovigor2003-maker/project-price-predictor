import { calendarMonth, monthIndex, rangeCell, weekdays, fromDate, toDate } from './calendar.js';

const form = document.querySelector('.period form');
const fields = form.querySelector('.date-fields');
const calendar = form.querySelector('.calendar');
const [previous, next] = calendar.querySelectorAll('button');
const days = calendar.querySelector('.flight-date-days');
const inputs = { from: form.elements.namedItem('from'), to: form.elements.namedItem('to') };
const today = inputs.to.max;
const buttons = fields.querySelectorAll('button');
form.parentElement.addEventListener('toggle', () => {
  if (!form.parentElement.open) {
    calendar.hidden = true;
    updateFields();
  }
});
let active = 'from';
let month;

function updateFields() {
  for (const button of buttons) {
    const field = button.dataset.field;
    button.querySelector('span').textContent = inputs[field].value.split('-').reverse().join('.');
    button.setAttribute('aria-expanded', String(!calendar.hidden && active === field));
  }
}

function render(focusDate) {
  const { label, leadingDays, days: dates } = calendarMonth(month);
  calendar.querySelector('h3').textContent = label;
  const start = inputs.from.value;
  const end = inputs.to.value;
  const last = toDate(new Date(fromDate(start).getTime() + 365 * 86400000));
  const max = active === 'to' && last < today ? last : today;
  previous.disabled = month <= (active === 'to' ? monthIndex(start) : 12);
  next.disabled = month >= monthIndex(max);
  const elements = Array.from({ length: leadingDays }, () => document.createElement('span'));
  for (const { date, day, label } of dates) {
    const cell = document.createElement('div');
    cell.className = 'flight-date-cell';
    const { selected, left, right } = rangeCell(date, start, end);
    cell.dataset.from = String(left);
    cell.dataset.to = String(right);
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.date = date;
    button.textContent = String(day);
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(selected));
    if (date === today) button.setAttribute('aria-current', 'date');
    button.disabled = date > max || (active === 'to' && date < start);
    button.tabIndex = -1;
    cell.append(button);
    elements.push(cell);
  }
  days.replaceChildren(...elements);
  const target =
    days.querySelector(
      '[data-date="' + (focusDate || inputs[active].value) + '"]:not(:disabled)',
    ) || days.querySelector('button:not(:disabled)');
  if (target) {
    target.tabIndex = 0;
    if (focusDate) target.focus();
  }
  updateFields();
}

for (const name of weekdays) {
  const weekday = document.createElement('span');
  weekday.textContent = name;
  calendar.querySelector('.flight-date-weekdays').append(weekday);
}
for (const button of buttons) {
  button.onclick = () => {
    const field = button.dataset.field;
    calendar.hidden = !calendar.hidden && active === field;
    active = field;
    month = monthIndex(inputs[field].value);
    render();
  };
}
previous.onclick = () => {
  month--;
  render();
};
next.onclick = () => {
  month++;
  render();
};
days.onclick = (event) => {
  const date = event.target.dataset.date;
  if (!date) return;
  if (active === 'from') {
    inputs.from.value = date;
    inputs.to.value = date;
    active = 'to';
    render(date);
  } else {
    inputs.to.value = date;
    render(date);
  }
};
days.onkeydown = (event) => {
  const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
  if (!offset || !event.target.dataset.date) return;
  event.preventDefault();
  const date = toDate(new Date(fromDate(event.target.dataset.date).getTime() + offset * 86400000));
  if (
    date > today ||
    (active === 'to' &&
      (date < inputs.from.value || fromDate(date) - fromDate(inputs.from.value) > 365 * 86400000))
  )
    return;
  month = monthIndex(date);
  render(date);
};
form.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (!calendar.hidden) {
    calendar.hidden = true;
    updateFields();
    fields.querySelector('[data-field="' + active + '"]').focus();
  } else {
    form.parentElement.open = false;
    form.parentElement.querySelector('summary').focus();
  }
});
for (const input of Object.values(inputs)) input.closest('label').hidden = true;
fields.hidden = false;
updateFields();
