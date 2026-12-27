import { feedbackBytes, feedbackMessage } from '@/lib/feedback';

const attempts = new Map<string, number>();
const duration = 60000;

function limited(client: string) {
  const now = Date.now();
  for (const [key, time] of attempts) if (now - time >= duration) attempts.delete(key);
  if (attempts.size >= 1000 || now - (attempts.get(client) ?? 0) < 10000) return true;
  attempts.set(client, now);
  return false;
}

export async function POST(request: Request) {
  const fail = (status: number) => new Response(null, { status });
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return fail(415);
  if (!request.body) return fail(400);
  const chunks: Uint8Array[] = [];
  let length = 0;
  let body: string;
  try {
    const reader = request.body.getReader();
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      length += chunk.byteLength;
      if (length > feedbackBytes) {
        await reader.cancel();
        return fail(413);
      }
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks).toString('utf8');
    if (!feedbackMessage(JSON.parse(body))) return fail(400);
  } catch {
    return fail(400);
  }
  const url = process.env.MONITOR_URL;
  if (!url) return fail(503);
  const client = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown';
  if (limited(client)) return fail(429);
  try {
    const response = await fetch(new URL('/feedback', url), {
      method: 'POST',
      body,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    return fail(response.status === 204 ? 204 : 502);
  } catch {
    return fail(502);
  }
}
