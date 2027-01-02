import { ArrowRight, Pencil } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { AirlineLogo } from './airline-logo';
import { Button } from './ui/button';

export function FlightResultHeading({
  origin,
  destination,
  summary,
  actions,
  headingRef,
}: {
  origin: string;
  destination: string;
  summary: ReactNode;
  actions?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="search-result-width state-enter relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 pb-2 pt-4">
      <div>
        <h1
          id="search-title"
          ref={headingRef}
          tabIndex={-1}
          className="flex flex-wrap items-baseline gap-x-2 break-words text-xl font-semibold"
        >
          <span className="inline-flex max-w-full items-center gap-2">
            <span>{origin}</span>{' '}
            <ArrowRight className="size-4 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          </span>
          <span className="max-w-full">{destination}</span>
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">{summary}</p>
      </div>
      {actions}
    </div>
  );
}

export function EditFlightButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="subtle"
      onClick={onClick}
      aria-label="Изменить параметры поиска"
      className="flight-edit-button grid size-11 shrink-0 place-items-center p-0 after:absolute after:inset-0 after:content-['']"
    >
      <Pencil size={22} strokeWidth={2} aria-hidden="true" />
    </Button>
  );
}

export function FlightResultCard({
  label,
  price,
  priceNote,
  extra,
  actions,
  children,
  openDetails,
}: {
  label: string;
  price: string;
  priceNote?: ReactNode;
  extra?: ReactNode;
  actions?: ReactNode;
  openDetails?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article aria-label={label} className="result-card state-enter">
      {openDetails}
      <div className="ticket-heading">
        <p className="ticket-price">{price}</p>
        {priceNote}
      </div>
      {extra}
      <div className="ticket-legs">{children}</div>
      {actions}
    </article>
  );
}

export function FlightResultLeg({
  label,
  origin,
  destination,
  flightNumber,
  time,
  details,
  airline,
  hideAirline = false,
}: {
  label?: string;
  origin: string;
  destination: string;
  flightNumber?: string | null;
  time?: ReactNode;
  details?: string;
  airline: { code: string | null; name: string };
  hideAirline?: boolean;
}) {
  return (
    <div className={time ? 'ticket-itinerary' : 'ticket-itinerary ticket-itinerary-simple'}>
      {label && <p className="ticket-leg-label">{label}</p>}
      <p>
        {origin} → {destination}
      </p>
      {flightNumber && <p className="ticket-flight-number">{flightNumber}</p>}
      {time && <p className="ticket-time">{time}</p>}
      {details && <p className="ticket-flight-details">{details}</p>}
      {!hideAirline && (
        <div className="ticket-airline">
          <span className="ticket-airline-name" title={airline.name}>
            {airline.name}
          </span>
          <AirlineLogo code={airline.code} />
        </div>
      )}
    </div>
  );
}
