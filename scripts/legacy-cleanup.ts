import { Pool } from 'pg';
import { legacyCounts, migrateLegacyRecords } from '../src/lib/legacy-cleanup.ts';

if (!process.env.DATABASE_URL) throw new Error('Database connection required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  const [mode, ...values] = process.argv.slice(2);
  if (mode === '--preview' && !values.length) {
    await client.query('BEGIN READ ONLY');
    console.log(await legacyCounts(client));
    await client.query('COMMIT');
  } else if (mode === '--apply' && values.length === 3 && values.every((v) => /^\d+$/.test(v))) {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout = '5s'");
    const [checks, forecasts, limits] = values.map(Number);
    const removed = await migrateLegacyRecords(client, { checks, forecasts, limits });
    const remaining = await legacyCounts(client);
    await client.query('COMMIT');
    console.log({ removed, remaining });
  } else throw new Error('Expected --preview or --apply <checks> <forecasts> <limits>');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
