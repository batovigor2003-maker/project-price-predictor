import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

let pool: Pool | undefined;
let usagePool: Pool | undefined;

// Reservations must commit even when the forecast transaction is rolled back.
export function getUsageDb() {
  if (!process.env.DATABASE_URL) return null;
  usagePool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 2000,
    max: 2,
  });
  return drizzle(usagePool);
}

export function getPool() {
  if (!process.env.DATABASE_URL) return null;
  pool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 2000,
    max: 2,
  });
  return pool;
}

export function getDb() {
  const connection = getPool();
  return connection ? drizzle(connection) : null;
}
