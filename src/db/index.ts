import { neon, Pool as NeonWsPool } from '@neondatabase/serverless';
import { drizzle as drizzleNeonHttp } from 'drizzle-orm/neon-http';
import { drizzle as drizzleNeonWs } from 'drizzle-orm/neon-serverless';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';
import { logger } from '../lib/logger.ts';

type DrizzleDb = NodePgDatabase<typeof schema>;

declare global {
  var _postgresPool: Pool | undefined;
  var _drizzleDb: DrizzleDb | undefined;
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
  'too many connections',
  'timeout exceeded when trying to connect',
  'socket',
  'fetch failed',
  'error connecting to database',
  '502',
  '503',
  '504',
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

export function isCloudflareWorkersRuntime(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    navigator.userAgent === 'Cloudflare-Workers'
  );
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

function buildPoolConfig(): PoolConfig {
  const ssl = buildSslOption();
  const inWorkers = isCloudflareWorkersRuntime();
  const baseLimits: Partial<PoolConfig> = inWorkers
    ? {
        max: 1,
        idleTimeoutMillis: 1,
        connectionTimeoutMillis: 15_000,
        keepAlive: false,
        allowExitOnIdle: true,
      }
    : {
        max: 10,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 20_000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10_000,
        allowExitOnIdle: true,
      };

  if (process.env.DATABASE_URL) {
    return {
      connectionString: process.env.DATABASE_URL,
      ssl,
      ...baseLimits,
    };
  }

  const parsedPort = process.env.SQL_PORT ? Number(process.env.SQL_PORT) : 5432;
  return {
    host: process.env.SQL_HOST,
    port: Number.isFinite(parsedPort) ? parsedPort : 5432,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    ssl,
    ...baseLimits,
  };
}

function attachPoolErrorHandler(targetPool: Pool): void {
  targetPool.on('error', (err) => {
    if (isTransientDbError(err)) {
      logger.warn('Idle SQL client closed; pool will reconnect on next query.');
    } else {
      logger.error('Unexpected SQL pool client error', { error: err });
    }
  });
}

export const createPool = (): Pool => {
  // In Cloudflare Workers, sockets cannot be shared across requests.
  if (isCloudflareWorkersRuntime()) {
    const workerPool = new Pool(buildPoolConfig());
    attachPoolErrorHandler(workerPool);
    return workerPool;
  }

  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());
    attachPoolErrorHandler(global._postgresPool);
  }
  return global._postgresPool;
};

function getDbInstance(): DrizzleDb {
  if (isCloudflareWorkersRuntime()) {
    // Use Neon stateless HTTP driver in Workers to avoid TCP pool exhaustion
    // (Cloudflare Workers caps simultaneous outbound TCP sockets per isolate).
    if (process.env.DATABASE_URL) {
      const sql = neon(process.env.DATABASE_URL);
      return drizzleNeonHttp(sql, { schema }) as unknown as DrizzleDb;
    }
    return drizzle(createPool(), { schema });
  }
  if (!global._drizzleDb) {
    global._drizzleDb = drizzle(createPool(), { schema });
  }
  return global._drizzleDb;
}

/**
 * Lazy Drizzle client proxy: defers driver construction until an actual query
 * runs so builds never open sockets and Cloudflare Workers read per-request env.
 */
export const db: DrizzleDb = new Proxy({} as DrizzleDb, {
  get(_target, prop) {
    // neon-http does not support interactive multi-statement transactions.
    // In Cloudflare Workers, route db.transaction(...) through a scoped
    // @neondatabase/serverless WebSocket Pool and always close it cleanly.
    if (
      prop === 'transaction' &&
      isCloudflareWorkersRuntime() &&
      process.env.DATABASE_URL
    ) {
      return async <T,>(
        callback: Parameters<DrizzleDb['transaction']>[0],
        config?: Parameters<DrizzleDb['transaction']>[1]
      ): Promise<T> => {
        const wsPool = new NeonWsPool({
          connectionString: process.env.DATABASE_URL,
          max: 1,
        });
        const wsDb = drizzleNeonWs(wsPool, { schema }) as unknown as DrizzleDb;
        try {
          return (await wsDb.transaction(callback, config)) as T;
        } finally {
          await wsPool.end().catch(() => {});
        }
      };
    }

    const instance = getDbInstance();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

export async function checkDbHealth(): Promise<{ ok: boolean; latencyMs: number }> {
  const started = Date.now();
  const inWorkers = isCloudflareWorkersRuntime();
  if (inWorkers && process.env.DATABASE_URL) {
    try {
      const sql = neon(process.env.DATABASE_URL);
      await sql`SELECT 1`;
      return { ok: true, latencyMs: Date.now() - started };
    } catch (error) {
      logger.warn('Database health check failed', { error });
      return { ok: false, latencyMs: Date.now() - started };
    }
  }
  const healthPool = createPool();
  try {
    await healthPool.query('SELECT 1');
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    logger.warn('Database health check failed', { error });
    return { ok: false, latencyMs: Date.now() - started };
  } finally {
    if (inWorkers) {
      await healthPool.end().catch(() => {});
    }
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
  global._drizzleDb = undefined;
}
