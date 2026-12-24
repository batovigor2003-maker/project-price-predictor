import { reportEvent } from './report-event.ts';

const moscowClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Moscow',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

export function moscowDay(now: Date) {
  return moscowClock.format(now).split(' ')[0];
}

export function reportCutoff(now: Date) {
  const [day, hour] = moscowClock.format(now).split(' ');
  const daysBack = Number(hour) >= 9 ? 1 : 2;
  return new Date(Date.parse(day) - daysBack * 86400000).toISOString().slice(0, 10);
}

export async function trackRequest(route: 'price' | 'refresh', handler: () => Promise<Response>) {
  const started = performance.now();
  let status = 500;
  try {
    const response = await handler();
    status = response.status;
    return response;
  } finally {
    reportEvent({
      type: 'request',
      route,
      status,
      duration: Math.round(performance.now() - started),
    });
  }
}

function cpuTimes(stat: string) {
  const values = stat.split('\n')[0].trim().split(/\s+/).slice(1, 9).map(Number);
  if (values.length < 5 || values.some((value) => !Number.isFinite(value))) return null;
  return { total: values.reduce((sum, value) => sum + value, 0), idle: values[3] + values[4] };
}

export function hostUsage(previous: string, current: string, memory: string) {
  const before = cpuTimes(previous);
  const after = cpuTimes(current);
  const elapsed = before && after ? after.total - before.total : 0;
  const idle = before && after ? after.idle - before.idle : -1;
  const total = Number(memory.match(/^MemTotal:\s+(\d+)/m)?.[1]);
  const available = Number(memory.match(/^MemAvailable:\s+(\d+)/m)?.[1]);
  return {
    cpu: elapsed > 0 && idle >= 0 && idle <= elapsed ? ((elapsed - idle) * 100) / elapsed : null,
    ram:
      total > 0 && available >= 0 && available <= total
        ? ((total - available) * 100) / total
        : null,
  };
}

export type DailyReport = {
  checks: number;
  failures: number;
  cpuMean: number | null;
  cpuPeak: number | null;
  ramMean: number | null;
  ramPeak: number | null;
  disk: number | null;
  prices: number;
  refreshes: number;
  p95: number | null;
  errors: number;
  blocked: number;
  attempts: number;
  limited: number;
  captcha: number;
  airhint429: number;
  captcha429: number;
};

function percent(value: number | null) {
  return value == null ? 'нет данных' : Math.round(value * 10) / 10 + '%';
}

export function formatReport(day: string, data: DailyReport) {
  const { checks, failures } = data;
  const date = day.split('-').reverse().join('.');
  return [
    'Чекбилет · ' + date + ' (МСК)',
    'Сайт · ' + (checks ? (((checks - failures) * 100) / checks).toFixed(2) + '%' : 'нет данных'),
    'Проверки /health · успешно ' +
      (checks - failures) +
      ', с ошибкой ' +
      failures +
      ', пропущено ' +
      (1440 - checks),
    '',
    'Сервер · среднее / пик',
    'Процессор ' + percent(data.cpuMean) + ' / ' + percent(data.cpuPeak),
    'Память ' + percent(data.ramMean) + ' / ' + percent(data.ramPeak),
    'Свободно на диске · ' + (data.disk == null ? 'нет данных' : data.disk.toFixed(1) + ' ГиБ'),
    '',
    'Запросы · проверок цены ' + data.prices + ', обновлений ' + data.refreshes,
    'Время обработки, P95 · ' + (data.p95 == null ? 'нет данных' : data.p95 + ' мс'),
    'Ответы 5xx · ' + data.errors + ', блокировки 429 · ' + data.blocked,
    '',
    'AirHint · попыток ' +
      data.attempts +
      ', клиентов у лимита ' +
      data.limited +
      ', ответов 429 · ' +
      data.airhint429,
    'SmartCaptcha · успешных проверок ' + data.captcha + ', ответов 429 · ' + data.captcha429,
    ...(checks < 1440 ? ['Данные за сутки неполные.'] : []),
  ].join('\n');
}
