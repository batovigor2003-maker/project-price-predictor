import { createPartnerLink, searchFromQuery } from '@/lib/partner-links';

export async function GET(request: Request) {
  const search = searchFromQuery(new URL(request.url).searchParams);
  if (!search) return new Response(null, { status: 400 });
  const destination = await createPartnerLink(search);
  return Response.json(
    { url: destination ?? search },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
