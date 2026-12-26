import { getPool } from '@/db/client';
import { captchaConsentVersion } from './captcha-consent';

export async function registerCaptchaConsent() {
  const pool = getPool();
  if (!pool) return null;
  const { rows } = await pool.query(
    'INSERT INTO captcha_consents (version) VALUES ($1) RETURNING id',
    [captchaConsentVersion],
  );
  return rows[0].id as string;
}

export async function consumeCaptchaConsent(id: unknown) {
  if (typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))
    return false;
  const pool = getPool();
  if (!pool) return false;
  const result = await pool.query(
    `UPDATE captcha_consents SET used_at = now()
     WHERE id = $1 AND version = $2 AND used_at IS NULL
       AND created_at > now() - interval '15 minutes'`,
    [id, captchaConsentVersion],
  );
  return result.rowCount === 1;
}
