'use client';
import { PurchaseDisclosure } from './price-check-results';
import { FlightResultHeading, EditFlightButton } from './flight-result-card';
import { WhiteLabelResults } from './white-label-results';
import { classNames } from './home-search';
import { editPath, searchAirport } from '@/lib/home-search';
import { flightDateLabel } from '@/lib/flight-date-label';
import type { TicketInput } from '@/lib/demo-data';

export function SearchResultsPage({ input, code }: { input: TicketInput; code: string }) {
  const count = input.adults + input.children + input.infants;
  const passengers = count === 1 ? 'пассажир' : count < 5 ? 'пассажира' : 'пассажиров';
  const cabin = input.cabinClass === 'comfort' ? 'Премиум-эконом' : classNames[input.cabinClass];
  const edit = editPath(code);
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-content mx-auto flex max-w-6xl items-center justify-between gap-3">
          <a href={edit} className="text-base font-semibold">
            ЧЕКБИЛЕТ
          </a>
        </div>
      </header>
      <main className="app-main mx-auto max-w-[960px] pb-6 sm:pb-8">
        <section id="search" className="scroll-mt-4 pt-4" aria-labelledby="search-title">
          <div className="search-result-width">
            <PurchaseDisclosure />
          </div>
          <FlightResultHeading
            origin={searchAirport(input.originCode).label}
            destination={searchAirport(input.destinationCode).label}
            summary={
              <>
                {flightDateLabel(input.departureDate)}
                {input.returnDate && ' — ' + flightDateLabel(input.returnDate)} · {count}{' '}
                {passengers} · {cabin.toLowerCase()}
              </>
            }
            actions={<EditFlightButton onClick={() => window.location.assign(edit)} />}
          />
          <WhiteLabelResults input={input} code={code} />
        </section>
      </main>
    </div>
  );
}
