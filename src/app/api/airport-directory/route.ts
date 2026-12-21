import { NextResponse } from 'next/server';
import { searchAirportDirectory } from '@/lib/airport-directory';

export function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  const options = query.length >= 2 && query.length <= 80 ? searchAirportDirectory(query) : [];
  return NextResponse.json({ options });
}
