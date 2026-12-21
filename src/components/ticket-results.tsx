import { ArrowDownRight, ArrowRight, ArrowUpRight, Info, Plane } from 'lucide-react';
import type { AirHintForecast, FlightLeg, FlightSource, ResultTicket, TicketForecast } from '@/lib/search-contract';

const localAirlineLogos = new Set(['SU', 'S7', 'U6']);
const ticketCountFormat = new Intl.NumberFormat('ru-RU');
const ticketCountPlural = new Intl.PluralRules('ru-RU');
const ticketCountNouns: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'билет', few: 'билета' };

const forecastLabels = {
  down: { label: 'Дешевле', Icon: ArrowDownRight },
  up: { label: 'Дороже', Icon: ArrowUpRight },
  stable: { label: 'Стабильно', Icon: ArrowRight },
};

export function TicketResults({ tickets, forecasts, advice, source }: {
  tickets: ResultTicket[];
  source: FlightSource;
  forecasts: Record<string, TicketForecast>;
  advice?: Record<string, AirHintForecast>;
}) {
  const ticketCount = ticketCountFormat.format(tickets.length);
  const countForm = ticketCountPlural.select(tickets.length);
  const countNoun = ticketCountNouns[countForm] ?? 'билетов';
  const hasForecasts = source === 'demo' && tickets.some((ticket) => forecasts[ticket.id]);

  return <section id="forecast" aria-labelledby="ticket-count" className="ticket-results search-result-width mt-1">
    {hasForecasts && <div className="ticket-forecast-info">
      <Info aria-hidden="true"/>
      <div>
        <p className="ticket-forecast-info-title">Прогноз цены</p>
        <p>Показываем вероятность изменения стоимости билета до дня вылета.</p>
      </div>
    </div>}
    <h2 id="ticket-count" className="ticket-count">
      {countForm === 'one' ? 'Найден' : 'Найдено'} {ticketCount} {countNoun}
    </h2>
    <ul className="grid gap-3">
      {tickets.map((ticket) => <li key={ticket.id}><TicketCard ticket={ticket} forecast={forecasts[ticket.id]} advice={advice?.[ticket.id]} live={source === 'ignav'}/></li>)}
    </ul>
  </section>;
}

function TicketCard({ ticket, forecast, advice, live }: { ticket: ResultTicket; forecast?: TicketForecast; advice?: AirHintForecast; live: boolean }) {
  const { amount, currency, approximate } = ticket.price;
  const price = new Intl.NumberFormat('ru-RU', {
    style: 'currency', currency, minimumFractionDigits: 0,
  }).format(amount);

  return <article aria-label={ticket.outbound.airline.name ?? 'Вариант перелёта'} className="result-card state-enter">
    <div className="ticket-heading">
      <p className="ticket-price">{price}</p>
      {live
        ? approximate && <p className="ticket-note">Ориентировочная цена</p>
        : forecast ? <ForecastSummary forecast={forecast}/> : <p className="ticket-note">Прогноз пока недоступен</p>}
    </div>
    {advice && <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className={`ticket-forecast ticket-forecast-${advice.suggestion === 'Wait' ? 'down' : 'stable'}`}>
        {advice.suggestion === 'Wait' ? 'Подождать' : 'Купить сейчас'}
      </span>
      <p className="text-xs text-[var(--muted)]">Вероятность снижения цены до вылета · {advice.dropProbability}%</p>
    </div>}
    <div className="ticket-legs">
      <Itinerary leg={ticket.outbound} showFlightNumber={live} label={ticket.inbound ? 'Туда' : undefined}/>
      {ticket.inbound && <Itinerary leg={ticket.inbound} showFlightNumber={live} label="Обратно"/>}
    </div>
  </article>;
}

function ForecastSummary({ forecast }: { forecast: TicketForecast }) {
  const { label, Icon } = forecastLabels[forecast.direction];
  return <span className={`ticket-forecast ticket-forecast-${forecast.direction}`}>
    <Icon aria-hidden="true"/>
    <span>{label} · {forecast.probability}%</span>
  </span>;
}

function Itinerary({ leg, showFlightNumber, label }: { leg: FlightLeg; showFlightNumber: boolean; label?: string }) {
  const { code, name } = leg.airline;
  const airlineName = name ?? code ?? 'Авиакомпания не указана';
  const hours = Math.floor((leg.durationMinutes ?? 0) / 60);
  const minutes = (leg.durationMinutes ?? 0) % 60;
  const duration = [hours && `${hours} ч`, minutes && `${minutes} мин`].filter(Boolean).join(' ');
  const stopsLabel = leg.stops === 0 ? 'Прямой'
    : leg.stops % 100 >= 11 && leg.stops % 100 <= 14 ? `${leg.stops} пересадок`
    : leg.stops % 10 === 1 ? `${leg.stops} пересадка`
    : leg.stops % 10 >= 2 && leg.stops % 10 <= 4 ? `${leg.stops} пересадки`
    : `${leg.stops} пересадок`;
  const dayOffset = leg.arrivalDayOffset > 0 ? `+${leg.arrivalDayOffset}` : leg.arrivalDayOffset;

  return <div className="ticket-itinerary">
    {label && <p className="ticket-leg-label">{label}</p>}
    <p>{leg.departureAirport} → {leg.arrivalAirport}</p>
    {showFlightNumber && leg.flightNumber && <p className="ticket-flight-number">{leg.flightNumber}</p>}
    <p className="ticket-time">{leg.departureTime} – {leg.arrivalTime}{dayOffset !== 0 && <sup className="ticket-day-offset">{dayOffset}</sup>}</p>
    <p className="ticket-flight-details">{duration && `${duration} · `}{stopsLabel}</p>
    <div className="ticket-airline">
      <span className="ticket-airline-name" title={airlineName}>{airlineName}</span>
      <AirlineLogo code={code}/>
    </div>
  </div>;
}

function AirlineLogo({ code }: { code: string | null }) {
  const airlineCode = code?.toUpperCase();
  const logo = airlineCode && /^[A-Z0-9]{2}$/.test(airlineCode)
    ? localAirlineLogos.has(airlineCode)
      ? `/airlines/${airlineCode}.png`
      : `https://pics.avs.io/al_square/60/60/${airlineCode}.png`
    : null;

  return <span className="ticket-airline-logo" aria-hidden="true">
    {logo && <img key={logo} src={logo} alt="" width={20} height={20} loading="lazy"
      onError={(event) => { event.currentTarget.hidden = true; }}/>}
    <Plane size={16}/>
  </span>;
}
