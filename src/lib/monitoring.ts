const windowMs = 5 * 60_000;
const prefix = 'Чекбилет. ';

export type MonitorEvent =
  | { type: 'blocked' | 'daily'; client: string }
  | { type: 'request'; route: 'price' | 'refresh'; status: number; duration: number }
  | { type: 'error'; status: number }
  | { type: 'provider'; provider: string; kind: string };

export function createMonitor(send: (message: string) => void) {
  let failures = 0;
  let errorDeadline = 0;
  let errors = 0;
  const blocks = new Map<string, number[]>();

  function tick(now: number) {
    for (const [client, times] of blocks) {
      if (times.at(-1)! <= now - windowMs) blocks.delete(client);
    }
    if (!errorDeadline || now < errorDeadline) return;
    if (errors) send(prefix + 'Дополнительные ошибки 5xx за пять минут: ' + errors);
    errorDeadline = errors ? now + windowMs : 0;
    errors = 0;
  }

  function event(input: MonitorEvent, now: number) {
    if (input.type === 'request') return;
    if (input.type === 'error') {
      if (!Number.isInteger(input.status) || input.status < 500 || input.status > 599) return;
      if (errorDeadline && now >= errorDeadline) tick(now);
      if (errorDeadline) errors++;
      else {
        send(prefix + 'Ошибка приложения HTTP ' + input.status);
        errorDeadline = now + windowMs;
      }
      return;
    }
    if (input.type === 'provider') {
      const { provider, kind } = input;
      if (kind === '429' && (provider === 'airhint' || provider === 'smartcaptcha')) {
        const name = provider === 'airhint' ? 'AirHint за сутки' : 'SmartCaptcha за месяц';
        send(prefix + 'Первый ответ HTTP 429 от ' + name);
      } else if (provider === 'smartcaptcha' && (kind === '8000' || kind === '10000')) {
        send(prefix + 'SmartCaptcha: ' + kind + ' успешных проверок за месяц.');
      }
      return;
    }
    const { client } = input;
    if (typeof client !== 'string' || !/^[a-f0-9]{8}$/.test(client)) return;
    if (input.type === 'daily') {
      send(prefix + 'Клиент ' + client + ' достиг лимита AirHint: 20 попыток за сутки.');
    } else if (input.type === 'blocked') {
      const times = (blocks.get(client) ?? []).filter((time) => time > now - windowMs);
      if (times.length === 9) send(prefix + 'Клиент ' + client + ': 10 блокировок за пять минут.');
      times.push(now);
      blocks.delete(client);
      if (blocks.size >= 10000) blocks.delete(blocks.keys().next().value!);
      blocks.set(client, times.slice(-10));
    }
  }

  return {
    event,
    tick,
    health(ok: boolean) {
      if (ok) {
        if (failures >= 2) send(prefix + 'Доступность сайта восстановлена.');
        failures = 0;
      } else if (++failures === 2) {
        send(prefix + 'Сайт недоступен. Две проверки /health подряд завершились ошибкой.');
      }
    },
  };
}

export async function checkSite(request = fetch) {
  try {
    const response = await request('https://app.checkbilet.ru/health', {
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    return response.status === 200 && (await response.json()).status === 'ok';
  } catch {
    return false;
  }
}
