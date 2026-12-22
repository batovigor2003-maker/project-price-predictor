import { searchAirportDirectory } from './airport-directory';
import { airlines } from './price-check';
import type { CheckedFare } from './price-check-service';

function airportDetails(code: string) {
  return searchAirportDirectory(code).find((airport) => airport.code === code) ?? { code, label: code, detail: '' };
}

export function sharedFareDetails(fare: CheckedFare) {
  return {
    origin: airportDetails(fare.originCode),
    destination: airportDetails(fare.destinationCode),
    airline: { code: fare.airline, name: airlines.find(({ code }) => code === fare.airline)?.name ?? fare.airline },
    dates: { departureDate: fare.departureDate, returnDate: fare.returnDate },
    amount: fare.amount,
  };
}
