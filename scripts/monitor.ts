import { createServer } from 'node:http';
import { checkSite, createMonitor } from '../src/lib/monitoring.ts';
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
  if (process.env.MONITOR_HEALTH !== '0' || process.argv.includes('--health-only')) {
    void probe();
    setInterval(probe, 60000);
  }
  if (process.argv.includes('--health-only')) {
    console.log('Monitoring public health only');
  } else {
    startEventReceiver();
  }

  function startEventReceiver() {
    const server = createServer(async (req, res) => {
      if (req.method !== 'POST' || req.url !== '/') {
        res.writeHead(404).end();
        return;
      }
      try {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 512) throw new Error('Event too large');
        }
        monitor.event(JSON.parse(body), Date.now());
        res.writeHead(204).end();
      } catch {
        res.writeHead(400).end();
      }
    });
    server.listen(3101);
    setInterval(() => monitor.tick(Date.now()), 1000);
  }
}
