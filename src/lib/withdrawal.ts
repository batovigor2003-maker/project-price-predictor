import type { Pool } from 'pg';

export async function withdrawVerifiedConsent(pool: Pool, historyKey: string) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(historyKey)) return false;
  const result = await pool.query(
    `UPDATE analytics_consents SET revoked_at = now()
     WHERE revoked_at IS NULL AND expires_at > now()
       AND history_key = $1`,
    [historyKey],
  );
  return result.rowCount === 1;
}
