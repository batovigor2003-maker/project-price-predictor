const blockId = 'R-A-20742273-1';
const api = 'https://partner.yandex.ru/api/statistics2/';
const fields = ['hits', 'impressions', 'clicks', 'shows', 'partner_wo_nds'];

type Measures = Record<string, number>;
type Report = {
  result: string;
  data: {
    currencies: { code: string; id: string }[];
    is_last_page: boolean;
    points: { dimensions: { complex_block_id: string } }[];
    totals: Record<string, Measures[]>;
  };
};

function parseReport({ result, data }: Report) {
  if (
    result !== 'ok' ||
    data.is_last_page !== true ||
    !Array.isArray(data.points) ||
    data.points.length > 1 ||
    data.points.some((point) => point.dimensions.complex_block_id !== blockId)
  )
    return null;
  const rubles = data.currencies.find(({ code }) => code === 'RUB');
  if (!rubles) return null;
  const totals = data.totals[rubles.id];
  if (totals?.length !== 1) return null;
  const [requests, shows, clicks, visible, income] = fields.map((id) => totals[0][id]);
  if (
    !data.points.length &&
    [requests, shows, clicks, visible, income].some((value) => value !== 0)
  )
    return null;
  if (
    ![requests, shows, clicks, visible].every(
      (value) => Number.isSafeInteger(value) && value >= 0,
    ) ||
    !Number.isFinite(income) ||
    income < 0
  )
    return null;
  return {
    requests,
    shows,
    visible,
    clicks,
    income,
    ctr: shows ? (clicks * 100) / shows : null,
    cpmv: visible ? (income * 1000) / visible : null,
  };
}

export async function rsyaReport(from: string, to: string) {
  const token = process.env.YAN_STATISTICS_TOKEN?.trim();
  if (!token) return null;
  const options = {
    headers: { Authorization: 'OAuth ' + token },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
  } as const;
  try {
    const query = new URLSearchParams({
      lang: 'ru',
      currency: 'RUB',
      timezone: 'Europe/Moscow',
      entity_field: 'complex_block_id',
      filter: JSON.stringify(['complex_block_id', '=', blockId]),
    });
    query.append('period', from);
    query.append('period', to);
    for (const field of fields) query.append('field', field);
    const report = await fetch(api + 'get.json?' + query, options);
    return report.ok ? parseReport(await report.json()) : null;
  } catch {
    return null;
  }
}
