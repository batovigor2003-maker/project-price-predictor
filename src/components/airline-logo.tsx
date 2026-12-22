'use client';

import { Plane } from 'lucide-react';
import { airlineLogoTile } from '@/lib/airline-logo-sprite';

export function AirlineLogo({ code, localOnly = false }: { code: string | null; localOnly?: boolean }) {
  const airlineCode = code?.toUpperCase();
  const tile = airlineCode ? airlineLogoTile(airlineCode) : undefined;
  if (tile) return <span className="ticket-airline-logo" aria-hidden="true">
    <span className="ticket-airline-logo-tile" style={tile}/>
  </span>;

  const logo = !localOnly && airlineCode && /^[A-Z0-9]{2}$/.test(airlineCode)
    ? `https://pics.avs.io/al_square/60/60/${airlineCode}.png`
    : null;

  return <span className="ticket-airline-logo" aria-hidden="true">
    {logo && <img key={logo} src={logo} alt="" width={20} height={20} loading="lazy"
      onError={(event) => { event.currentTarget.hidden = true; }}/>}
    <Plane size={16}/>
  </span>;
}
