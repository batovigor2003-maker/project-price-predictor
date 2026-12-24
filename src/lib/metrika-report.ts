export function parseReport(data: { totals?: unknown }) {
  const values = data.totals;
  if (
    !Array.isArray(values) ||
    values.length !== 10 ||
    !values.every(
      (value, index) =>
        Number.isFinite(value) && value >= 0 && (index >= 7 || Number.isSafeInteger(value)),
    )
  )
    return null;
  const [
    users,
    visits,
    submitted,
    results,
    errors,
    shared,
    clicks,
    submitConversion,
    resultConversion,
    clickConversion,
  ] = values;
  return {
    users,
    visits,
    submitted,
    results,
    errors,
    shared,
    clicks,
    submitConversion: visits ? submitConversion : null,
    resultConversion: visits ? resultConversion : null,
    clickConversion: visits ? clickConversion : null,
  };
}

export async function metrikaReport(from: string, to: string) {
  const token = process.env.METRIKA_READ_TOKEN;
  if (!token) return null;
  const metrics = [
    'ym:s:users',
    'ym:s:visits',
    ...['744525100', '744526707', '744527288', '744528070', '744551620'].map(
      (id) => 'ym:s:goal' + id + 'reaches',
    ),
    'ym:s:goal744525100conversionRate',
    'ym:s:goal744526707conversionRate',
    'ym:s:goal744551620conversionRate',
  ];
  const query = new URLSearchParams({
    ids: '115542691',
    metrics: metrics.join(','),
    date1: from,
    date2: to,
    accuracy: 'full',
    filters: "NOT (ym:s:lastUTMSource=='qa' AND ym:s:lastUTMCampaign=='analytics')",
  });
  try {
    const response = await fetch('https://api-metrika.yandex.net/stat/v1/data?' + query, {
      headers: { Authorization: 'OAuth ' + token },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    return response.ok ? parseReport(await response.json()) : null;
  } catch {
    return null;
  }
}
