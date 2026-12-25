import type { CheckedFare } from './price-check-service';

export function searchTicket(fare: CheckedFare) {
  const dates = fare.returnDate ? [fare.departureDate, fare.returnDate] : [fare.departureDate];
  return [fare.originCode, fare.destinationCode, ...dates, fare.airline, fare.amount].join('-');
}
