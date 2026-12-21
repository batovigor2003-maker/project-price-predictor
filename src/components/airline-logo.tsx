'use client';

import { Plane } from 'lucide-react';

const localAirlineLogos = new Set(['SU', 'S7', 'U6']);

export function AirlineLogo({ code }: { code: string | null }) {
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
