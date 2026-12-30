import { defaultPeriod, periods, rangeFor, previousPeriod } from './periods';
import { getPool } from '@/db/client';
import { authorized } from '@/lib/dashboard-auth';
import { loadDashboard } from '@/lib/dashboard';
import { metrikaReport, metrikaBreakdown, visibleVisits } from '@/lib/metrika-report';
import { travelpayoutsReport } from '@/lib/travelpayouts-report';
import { rsyaReport } from '@/lib/rsya-report';
import { isCalendarDate, moscowDate } from '@/lib/price-check';
import { dashboardHtml } from './report';
import { readEconomics } from '@/lib/economics';

export const dynamic = 'force-dynamic';
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'Referrer-Policy': 'no-referrer',
};

export async function GET(request: Request) {
  if (
    !authorized(
      request.headers.get('authorization'),
      process.env.DASHBOARD_USER,
      process.env.DASHBOARD_PASSWORD,
    )
  ) {
    return new Response('Authentication required', {
      status: 401,
      headers: { ...headers, 'WWW-Authenticate': 'Basic realm="Checkbilet analytics"' },
    });
  }
  const params = new URL(request.url).searchParams;
  const today = moscowDate();
  const period = periods.find((item) => item.key === params.get('period'));
  const { from, to } = period
    ? rangeFor(today, period)
    : {
        from: params.get('from') ?? rangeFor(today, defaultPeriod).from,
        to: params.get('to') ?? today,
      };
  if (
    !isCalendarDate(from) ||
    !isCalendarDate(to) ||
    from > to ||
    to > today ||
    Date.parse(to) - Date.parse(from) > 365 * 86400000
  )
    return new Response('Проверьте даты. Выберите период до 366 дней, включая сегодня.', {
      status: 400,
      headers,
    });
  try {
    const pool = getPool();
    if (!pool) throw new Error('Database unavailable');
    const client = await pool.connect();
    const data = await loadDashboard(client, from, to, {
      selected: true,
      search: (params.get('utmSearch') ?? '').trim().slice(0, 128),
    }).finally(() => client.release());
    const prior = previousPeriod(from, to, today);
    const [metrika, rsya, partner, channels, activity, visible, previous] = await Promise.all([
      metrikaReport(from, to),
      rsyaReport(from, to),
      travelpayoutsReport(from, to),
      metrikaBreakdown(from, to, 'lastTrafficSource'),
      metrikaBreakdown(from, to, 'date'),
      visibleVisits(from, to),
      prior
        ? pool
            .connect()
            .then((client) =>
              loadDashboard(client, prior.from, prior.to, { selected: true }).finally(() =>
                client.release(),
              ),
            )
        : null,
    ]);
    const economics = await readEconomics({
      from,
      to,
      advice: data.demand.advice,
      adIncome: rsya?.income ?? null,
    });
    return new Response(
      dashboardHtml(data, metrika, from, to, today, rsya, partner, {
        economics,
        channels,
        activity,
        visible,
        previous,
        prior,
      }),
      {
        headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
      },
    );
  } catch {
    return new Response('Отчёт временно недоступен', { status: 503, headers });
  }
}
