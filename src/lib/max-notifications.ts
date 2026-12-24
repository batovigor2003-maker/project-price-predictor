import { request } from 'node:https';
import { X509Certificate } from 'node:crypto';

const rootFingerprint =
  'D2:6D:2D:02:31:B7:C3:9F:92:CC:73:85:12:BA:54:10:35:19:E4:40:5D:68:B5:BD:70:3E:97:88:CA:8E:CF:31';
let root: string | undefined;

async function getRoot() {
  if (root) return root;
  const response = await fetch('https://gu-st.ru/content/lending/russian_trusted_root_ca_pem.crt', {
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  const certificate = new X509Certificate(await response.text());
  if (!response.ok || certificate.fingerprint256 !== rootFingerprint) throw new Error('Invalid CA');
  root = certificate.toString();
  return root;
}

async function postMax(url: string, options: { headers: Record<string, string>; body: string }) {
  const ca = await getRoot();
  return new Promise<{ message?: unknown }>((resolve, reject) => {
    const req = request(
      url,
      {
        method: 'POST',
        ca,
        headers: options.headers,
        signal: AbortSignal.timeout(5000),
      },
      (response) => {
        if (response.statusCode !== 200) {
          response.resume();
          reject(new Error('MAX rejected the request'));
          return;
        }
        let data = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          data += chunk;
        });
        response.on('error', reject);
        response.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(new Error('Invalid MAX response'));
          }
        });
      },
    );
    req.on('error', reject);
    req.end(options.body);
  });
}

export async function notifyMax(token: string, user: string, text: string, post = postMax) {
  try {
    if (!token || !/^\d+$/.test(user)) throw new Error('Invalid MAX configuration');
    const result = await post('https://platform-api2.max.ru/messages?user_id=' + user, {
      headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!result.message) throw new Error('Missing MAX message');
  } catch {
    throw new Error('MAX delivery failed');
  }
}
