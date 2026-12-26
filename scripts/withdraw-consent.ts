import { createInterface } from 'node:readline';
import { Pool } from 'pg';
import { withdrawVerifiedConsent } from '../src/lib/withdrawal.ts';

if (!process.env.DATABASE_URL) throw new Error('Database connection required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const input = createInterface({ input: process.stdin });
try {
  for await (const line of input) {
    const revoked = await withdrawVerifiedConsent(pool, line.trim());
    console.log(revoked ? 'Consent withdrawn' : 'No active consent for this record');
    if (!revoked) process.exitCode = 1;
    break;
  }
} finally {
  input.close();
  await pool.end();
}
