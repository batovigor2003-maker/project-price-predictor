import { flightDateLabel } from './flight-date-label';
import { sharedFareDetails } from './shared-forecast-fare';
import type { sharedForecasts } from '@/db/schema';

const appOrigin = 'https://app.checkbilet.ru';
const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export function sharedForecastPreview(saved: typeof sharedForecasts.$inferSelect) {
  const { origin, destination, amount, dates } = sharedFareDetails(saved.fare);
  const originName = origin.city ?? origin.label;
  const destinationName = destination.city ?? destination.label;
  const roundTrip = Boolean(dates.returnDate);
  return {
    originName,
    destinationName,
    roundTrip,
    direction: `${originName} ${roundTrip ? '↔' : '→'} ${destinationName}`,
    date: `${flightDateLabel(dates.departureDate)} ${dates.departureDate.slice(0, 4)}`,
    price: rubles.format(amount),
    advice:
      saved.originalResult.forecast?.suggestion === 'Wait'
        ? 'Можно подождать'
        : 'Лучше купить сейчас',
    pageUrl: `${appOrigin}/forecast/${saved.id}`,
    imageUrl: `${appOrigin}/forecast/${saved.id}/preview`,
  };
}
