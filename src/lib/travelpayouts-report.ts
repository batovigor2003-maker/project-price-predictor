const endpoint = 'https://api.travelpayouts.com/statistics/v1/';
const metrics = [
  'clicks_count',
  'redirects_count',
  'paid_actions_count',
  'processing_actions_count',
  'cancelled_actions_count',
  'paid_profit_rub_sum',
  'processing_profit_rub_sum',
];

function readTotals(rows: unknown) {
  if (!Array.isArray(rows) || rows.length > 1) return null;
  const row = rows[0];
  if (rows.length && (!row || typeof row !== 'object')) return null;
  const value = (name: string, count = false) => {
    if (!rows.length) return 0;
    const raw = row?.[name];
    if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim())) return null;
    const result = Number(raw);
    if (!Number.isFinite(result) || (count && (!Number.isSafeInteger(result) || result < 0)))
      return null;
    return result;
  };
  const totals = {
    clicks: value('clicks_count', true),
    redirects: value('redirects_count', true),
    paid: value('paid_actions_count', true),
    processing: value('processing_actions_count', true),
    cancelled: value('cancelled_actions_count', true),
    confirmed: value('paid_profit_rub_sum'),
    pending: value('processing_profit_rub_sum'),
  };
  if (Object.values(totals).every((value) => value === null)) return null;
  return { ...totals, updated: new Date() };
}

async function requestReport(token: string, from: string, to: string) {
  const options = {
    headers: { 'X-Access-Token': token, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(4500),
    cache: 'no-store',
    redirect: 'error',
  } as const;
  const filters = [
    { field: 'date', op: 'ge', value: from },
    { field: 'date', op: 'le', value: to },
    { field: 'campaign_id', op: 'eq', value: 100 },
  ];
  const response = await fetch(endpoint + 'execute_query', {
    ...options,
    method: 'POST',
    body: JSON.stringify({ fields: metrics, filters, offset: 0, limit: 1 }),
  });
  if (!response.ok) return null;
  const data = await response.json();
  return readTotals(data.results);
}

const reports = new Map<string, { expires: number; result: ReturnType<typeof requestReport> }>();

export async function travelpayoutsReport(from: string, to: string) {
  const token = process.env.TRAVELPAYOUTS_API_TOKEN;
  if (!token) return null;
  const key = from + '/' + to;
  const now = Date.now();
  const cached = reports.get(key);
  if (cached && cached.expires > now) return cached.result;
  const result = requestReport(token, from, to).catch(() => null);
  if (reports.size >= 32) reports.delete(reports.keys().next().value!);
  reports.set(key, { expires: now + 300_000, result });
  if (!(await result) && reports.get(key)?.result === result) reports.delete(key);
  return result;
}
