import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_DB_ERROR_PATTERNS = [
  'connection terminated unexpectedly',
  'connection terminated',
  'econnreset',
  'etimedout',
  'econnrefused',
  'client has encountered a connection error',
  'terminating connection due to administrator command',
  'cannot use a pool after calling end',
];

const TRANSIENT_PG_CODES = new Set([
  '57P01', // admin_shutdown (scale-to-zero)
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000', // connection_exception
  '08003', // connection_does_not_exist
  '08006', // connection_failure
]);

export function isTransientDbError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string; cause?: unknown };
  if (err.code && TRANSIENT_PG_CODES.has(err.code)) return true;
  const msg = (err.message ?? '').toLowerCase();
  if (TRANSIENT_DB_ERROR_PATTERNS.some((p) => msg.includes(p))) return true;
  if (err.cause && err.cause !== error) return isTransientDbError(err.cause);
  return false;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const parsedPort = process.env.SQL_PORT ? Number(process.env.SQL_PORT) : 5432;
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      port: Number.isFinite(parsedPort) ? parsedPort : 5432,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 20_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
      allowExitOnIdle: true,
    });

    // Cloud SQL Developer edition scales to zero when idle; pg.Pool automatically
    // removes terminated idle clients and opens fresh connections on the next query.
    global._postgresPool.on('error', (err) => {
      if (isTransientDbError(err)) {
        console.warn('[db] Idle SQL client closed by server; pool will reconnect on next query.');
      } else {
        console.warn('[db] SQL pool client error:', err.message);
      }
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });

/**
 * Runs a DB operation with automatic transparent retry when Cloud SQL
 * wakes up from scale-to-zero and closes a previously idle socket.
 */
export async function withDbRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && isTransientDbError(error)) {
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

/**
 * Verifies PostgreSQL readiness with retry support for scale-to-zero wakeups.
 */
export async function checkDbHealth(): Promise<boolean> {
  await withDbRetry(() => db.execute(sql`SELECT 1`));
  return true;
}

/**
 * Closes the shared PostgreSQL pool cleanly (used in test teardown).
 */
export async function closePool(): Promise<void> {
  if (global._postgresPool) {
    await global._postgresPool.end();
    global._postgresPool = undefined;
  }
}
