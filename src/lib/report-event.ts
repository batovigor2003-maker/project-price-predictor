import type { MonitorEvent } from './monitoring';

export function reportEvent(event: MonitorEvent) {
  const url = process.env.MONITOR_URL;
  if (!url) return;
  void fetch(url, {
    method: 'POST',
    body: JSON.stringify(event),
    signal: AbortSignal.timeout(2000),
    redirect: 'error',
    cache: 'no-store',
  })
    .then((response) => {
      if (!response.ok) throw new Error('Rejected event');
    })
    .catch(() => console.warn('Monitoring event delivery failed'));
}
