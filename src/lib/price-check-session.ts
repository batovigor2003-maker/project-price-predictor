import type { AirportOption } from './airport-options';
import { isCalendarDate, moscowDate, parseRubles, type PriceCheckRequest, type PriceCheckResponse } from './price-check';

const resultKey = 'checkbilet:price-check-result:v1';
const draftKey = 'checkbilet:price-check-draft:v1';

type SavedPriceCheck = {
  origin: AirportOption;
  destination: AirportOption;
  airline: { code: string; label: string };
  dates: Pick<PriceCheckRequest, 'departureDate' | 'returnDate'>;
  price: string;
  result: PriceCheckResponse;
};

export type PriceCheckDraft = {
  origin: AirportOption | null;
  destination: AirportOption | null;
  airline: SavedPriceCheck['airline'] | null;
  dates: SavedPriceCheck['dates'];
  price: string;
  queries: { origin: string; destination: string; airline: string };
};

function readSession<T>(key: string): Partial<T> | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function readSavedPriceCheck(): SavedPriceCheck | null {
  const saved = readSession<SavedPriceCheck>(resultKey);
  if (!saved?.origin?.code || !saved.destination?.code || !saved.airline?.code ||
    !isCalendarDate(saved.dates?.departureDate) || saved.dates.departureDate < moscowDate() ||
    typeof saved.price !== 'string' || parseRubles(saved.price) === null || !saved.result) return null;
  return saved as SavedPriceCheck;
}

export function readPriceCheckDraft(): PriceCheckDraft | null {
  const saved = readSession<PriceCheckDraft>(draftKey);
  if (!saved?.dates || !isCalendarDate(saved.dates.departureDate) ||
    (saved.dates.returnDate !== null && !isCalendarDate(saved.dates.returnDate)) ||
    typeof saved.price !== 'string' || typeof saved.queries?.origin !== 'string' ||
    typeof saved.queries.destination !== 'string' || typeof saved.queries.airline !== 'string') return null;
  return { origin: null, destination: null, airline: null, ...saved, dates: saved.dates, price: saved.price, queries: saved.queries };
}

function writeSession(key: string, value: unknown) {
  try {
    if (value !== null) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch {
    // The form still works when browser storage is unavailable.
  }
}

export function savePriceCheck(saved: SavedPriceCheck | null) {
  writeSession(resultKey, saved);
}

export function savePriceCheckDraft(draft: PriceCheckDraft | null) {
  writeSession(draftKey, draft);
}
