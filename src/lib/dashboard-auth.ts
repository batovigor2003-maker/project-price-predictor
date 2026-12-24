import { createHash, timingSafeEqual } from 'node:crypto';

export function authorized(
  header: string | null,
  user: string | undefined,
  password: string | undefined,
) {
  if (!user || !password || !header?.startsWith('Basic ')) return false;
  const expected = Buffer.from(user + ':' + password).toString('base64');
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(header.slice(6)), digest(expected));
}
