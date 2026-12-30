import { expect, test } from 'vitest';
import { calculateEconomics } from '../src/lib/economics';

const csv =
  'date,api,hosting,promotion,other,commission\n2026-12-29,20.50,5,0,0,30\n2026-12-30,10,5,20,0,40';
const period = { from: '2026-12-29', to: '2026-12-30', advice: 10, adIncome: 5 };

test('uses complete project totals, including zero and fractional expenses', () => {
  expect(calculateEconomics(csv, period)).toMatchObject({
    api: 30.5,
    hosting: 10,
    promotion: 20,
    other: 0,
    expenses: 60.5,
    commission: 70,
    profit: 14.5,
    costPerAdvice: 6.05,
  });
});

test('does not extrapolate incomplete days or missing income', () => {
  expect(calculateEconomics(csv, { ...period, from: '2026-12-28' })).toBeNull();
  expect(calculateEconomics(csv, { ...period, adIncome: null, advice: 0 })).toMatchObject({
    expenses: 60.5,
    profit: null,
    costPerAdvice: null,
  });
  expect(calculateEconomics(csv.replace(',40', ','), period)).toMatchObject({
    expenses: 60.5,
    commission: null,
    profit: null,
  });
});

test('rejects duplicate or invalid entries and an empty expense instead of treating it as zero', () => {
  expect(calculateEconomics(csv + '\n2026-12-30,10,5,20,0,40', period)).toBeNull();
  expect(calculateEconomics(csv.replace('20.50', ''), period)).toBeNull();
  expect(calculateEconomics(csv.replace('20.50', '-5'), period)).toBeNull();
  expect(calculateEconomics(csv.replace('20.50', 'NaN'), period)).toBeNull();
  expect(calculateEconomics(csv.replace('20.50', '1.234'), period)).toBeNull();
});
