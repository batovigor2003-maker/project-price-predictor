import { readFile, statfs } from 'node:fs/promises';
import { Pool } from 'pg';
import { cleanForecasts, cleanHistory, cleanLimits } from '../src/lib/history-cleanup.ts';
import { hostUsage, moscowDay } from '../src/lib/daily-report.ts';
import {
  loadReport,
  recordRequest,
  recordSample,
  sendAirHintAlerts,
  sendDueReports,
} from '../src/lib/daily-report-store.ts';
import { createServer } from 'node:http';
import { checkSite, createMonitor } from '../src/lib/monitoring.ts';
import { feedbackBytes, feedbackMessage } from '../src/lib/feedback.ts';
import { notifyMax } from '../src/lib/max-notifications.ts';

const token = process.env.MAX_BOT_TOKEN?.trim() ?? '';
const user = process.env.MAX_USER_ID?.trim() ?? '';
if (!token || !user || !/^\d+$/.test(user)) throw new Error('Invalid MAX configuration');

async function deliver(text: string) {
  for (const delay of [0, 5000, 30000]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      await notifyMax(token, user, text);
      return;
    } catch {
      console.warn('MAX delivery failed');
    }
  }
}

if (process.argv.includes('--test')) {
  await notifyMax(token, user, 'Чекбилет. Проверка уведомлений мониторинга.');
  console.log('MAX accepted the test message');
} else {
  const pending: string[] = [];
  let sending = false;
  const monitor = createMonitor((message) => {
    if (pending.length >= 100) {
      console.warn('Monitoring queue is full');
      return;
    }
    pending.push(message);
    if (!sending) void flush();
  });

  async function flush() {
    sending = true;
    while (pending.length) await deliver(pending.shift()!);
    sending = false;
  }

  const probe = async () => monitor.health(await checkSite());
  if (process.argv.includes('--health-only')) {
    void probe();
    setInterval(probe, 60000);
    console.log('Monitoring public health only');
  } else {
    if (!process.env.DATABASE_URL) throw new Error('Missing monitoring database');
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 3,
      connectionTimeoutMillis: 3000,
    });
    pool.on('error', () => console.warn('Monitoring database connection failed'));
    if (process.argv.includes('--report-test')) {
      try {
        const report = await loadReport(pool, moscowDay(new Date()));
        await notifyMax(token, user, 'Тестовый отчёт за сегодня, день ещё не завершён.\n' + report);
        console.log('MAX accepted the test report');
      } catch {
        throw new Error('Daily report test failed');
      } finally {
        await pool.end();
      }
    } else {
      startEventReceiver(pool);
      startDailyReport(pool);
    }
  }

  function startDailyReport(pool: Pool) {
    let previous = '';
    let reporting = false;
    let cleanupDay = '';
    let cleanupFailed = false;

    async function collect() {
      const now = new Date();
      const [stat, memory, disk, healthy] = await Promise.all([
        readFile('/proc/stat', 'utf8').catch(() => ''),
        readFile('/proc/meminfo', 'utf8').catch(() => ''),
        statfs('/')
          .then((fs) => (fs.bavail * fs.bsize) / 1024 ** 3)
          .catch(() => null),
        process.env.MONITOR_HEALTH === '0' ? null : checkSite(),
      ]);
      if (healthy !== null) monitor.health(healthy);
      const usage = hostUsage(previous, stat, memory);
      previous = stat;
      await recordSample(pool, now, healthy, { ...usage, disk }).catch(() => {
        console.warn('Monitoring sample failed');
      });
      if (reporting) return;
      reporting = true;
      try {
        await sendAirHintAlerts(pool, now, (text) => notifyMax(token, user, text)).catch(() => {
          console.warn('AirHint usage alert failed');
        });
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await cleanHistory(client);
          if (cleanupDay !== moscowDay(now)) {
            await cleanForecasts(client, moscowDay(now));
            await cleanLimits(client, moscowDay(now));
          }
          await client.query('COMMIT');
          cleanupFailed = false;
        } catch (error) {
          await client.query('ROLLBACK');
          if (!cleanupFailed)
            await deliver('Чекбилет. Ошибка очистки истории. Повторим через минуту.');
          cleanupFailed = true;
          throw error;
        } finally {
          client.release();
        }
        await sendDueReports(pool, now, (text) => notifyMax(token, user, text));
        const day = moscowDay(now);
        if (cleanupDay !== day) {
          await pool.query(
            "DELETE FROM price_checks WHERE history_key IS NULL AND created_at < now() - interval '12 months'",
          );
          await pool.query("DELETE FROM api_calls WHERE created_at < now() - interval '12 months'");
          await pool.query(
            "DELETE FROM daily_events WHERE event IN ('purchase_direct','purchase_partner','travelpayouts_missing_token','travelpayouts_local_limit') AND day < (now() AT TIME ZONE 'Europe/Moscow')::date - interval '12 months'",
          );
          cleanupDay = day;
        }
      } catch {
        console.warn('Daily report failed');
      } finally {
        reporting = false;
      }
    }

    function schedule() {
      void collect();
      setTimeout(schedule, 60000 - (Date.now() % 60000));
    }
    schedule();
  }

  function startEventReceiver(pool: Pool) {
    const server = createServer(async (req, res) => {
      if (req.method !== 'POST' || !['/', '/feedback'].includes(req.url ?? '')) {
        res.writeHead(404).end();
        return;
      }
      try {
        if (req.url === '/feedback') {
          const chunks: Buffer[] = [];
          let bytes = 0;
          for await (const chunk of req) {
            bytes += chunk.length;
            if (bytes > feedbackBytes) {
              res.writeHead(413).end();
              return;
            }
            chunks.push(chunk);
          }
          const text = feedbackMessage(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          if (!text) {
            res.writeHead(400).end();
            return;
          }
          await notifyMax(token, user, text);
          res.writeHead(204).end();
          return;
        }
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 512) throw new Error('Event too large');
        }
        const event = JSON.parse(body);
        const now = new Date();
        if (event.type === 'request') await recordRequest(pool, event, now);
        else monitor.event(event, now.getTime());
        res.writeHead(204).end();
      } catch {
        res.writeHead(400).end();
      }
    });
    server.listen(3101);
    setInterval(() => monitor.tick(Date.now()), 1000);
  }
}
