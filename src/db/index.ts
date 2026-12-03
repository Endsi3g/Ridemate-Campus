import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';
import { logger } from '../lib/logger.ts';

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

function buildSslOption(): PoolConfig['ssl'] {
  const mode = (process.env.PGSSLMODE ?? '').toLowerCase();
  if (mode === 'disable' || mode === 'false') return false;
  if (mode === 'verify-full') return { rejectUnauthorized: true };
  if (mode === 'require' || process.env.NODE_ENV === 'production') {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const ssl = buildSslOption();
    const poolConfig: PoolConfig = process.env.DATABASE_URL
      ? {
          connectionString: process.env.DATABASE_URL,
          ssl,
          max: 10,
          idleTimeoutMillis: 10_000,
          connectionTimeoutMillis: 20_000,
          keepAlive: true,
          keepAliveInitialDelayMillis: 10_000,
          allowExitOnIdle: true,
        }
      : (() => {
          const parsedPort = process.env.SQL_PORT
            ? Number(process.env.SQL_PORT)
            : 5432;
          return {
            host: process.env.SQL_HOST,
            port: Number.isFinite(parsedPort) ? parsedPort : 5432,
            user: process.env.SQL_USER,
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME,
            ssl,
            max: 10,
            idleTimeoutMillis: 10_000,
            connectionTimeoutMillis: 20_000,
            keepAlive: true,
            keepAliveInitialDelayMillis: 10_000,
            allowExitOnIdle: true,
          };
        })();

    global._postgresPool = new Pool(poolConfig);

    global._postgresPool.on('error', (err) => {
      if (isTransientDbError(err)) {
        logger.warn('Idle SQL client closed; pool will reconnect on next query.');
      } else {
        logger.error('Unexpected SQL pool client error', { error: err });
      }
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });

export async function checkDbHealth(): Promise<{ ok: boolean; latencyMs: number }> {
  const started = Date.now();
  try {
    await pool.query('SELECT 1');
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    logger.warn('Database health check failed', { error });
    return { ok: false, latencyMs: Date.now() - started };
  }
}

/**
 * Runs a DB operation with automatic transparent retry when serverless/Cloud SQL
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
        await new Promise((resolve) =>
          setTimeout(resolve, 250 * (attempt + 1))
        );
        continue;
      }
      throw error;
    }
  }
  throw lastError;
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
