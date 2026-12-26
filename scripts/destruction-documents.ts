import { Pool } from 'pg';
import { destructionDocuments } from '../src/lib/history-cleanup.ts';

if (!process.env.DATABASE_URL) throw new Error('Database connection required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
try {
  const day = process.argv[2];
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Expected date YYYY-MM-DD');
  const { rows } = await pool.query(
    `SELECT * FROM destruction_log
     WHERE (destroyed_at AT TIME ZONE 'Europe/Moscow')::date = $1::date
     ORDER BY destroyed_at, id`,
    [day],
  );
  for (const row of rows) {
    const { act, journal } = destructionDocuments(row);
    process.stdout.write(act + '\n\nВыгрузка из журнала\n' + journal + '\n\n');
  }
} finally {
  await pool.end();
}
