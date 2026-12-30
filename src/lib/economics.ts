import { readFile } from 'node:fs/promises';
import { isCalendarDate } from './price-check';

type Period = { from: string; to: string; advice: number; adIncome: number | null };

function kopecks(value: string) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export function calculateEconomics(csv: string, period: Period) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  if (header !== 'date,api,hosting,promotion,other,commission') return null;
  const seen = new Set<string>();
  const totals = { api: 0, hosting: 0, promotion: 0, other: 0 };
  let commission: number | null = 0;
  for (const line of lines) {
    const [day, ...values] = line.split(',');
    if (!isCalendarDate(day) || values.length !== 5) return null;
    if (day < period.from || day > period.to) continue;
    if (seen.has(day)) return null;
    seen.add(day);
    for (const [index, category] of (['api', 'hosting', 'promotion', 'other'] as const).entries()) {
      const amount = kopecks(values[index]);
      if (amount === null) return null;
      totals[category] += amount;
    }
    const income = kopecks(values[4]);
    if (income === null && values[4] !== '') return null;
    commission = commission === null || income === null ? null : commission + income;
  }
  const days = (Date.parse(period.to) - Date.parse(period.from)) / 86400000 + 1;
  if (!seen.size || seen.size !== days) return null;
  const expenses = totals.api + totals.hosting + totals.promotion + totals.other;
  const profit =
    commission === null || period.adIncome === null
      ? null
      : (commission + Math.round(period.adIncome * 100) - expenses) / 100;
  return {
    api: totals.api / 100,
    hosting: totals.hosting / 100,
    promotion: totals.promotion / 100,
    other: totals.other / 100,
    expenses: expenses / 100,
    commission: commission === null ? null : commission / 100,
    profit,
    costPerAdvice: period.advice ? expenses / 100 / period.advice : null,
  };
}

export async function readEconomics(period: Period) {
  const path = process.env.ANALYTICS_EXPENSES_FILE;
  if (!path) return null;
  try {
    return calculateEconomics(await readFile(path, 'utf8'), period);
  } catch {
    return null;
  }
}
