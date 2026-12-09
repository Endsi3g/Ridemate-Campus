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

export function isNeonDatabaseUrl(url = process.env.DATABASE_URL): boolean {
  return Boolean(url && /\.neon\.tech\b/i.test(url));
}

export function isSupabaseDatabaseUrl(url = process.env.DATABASE_URL): boolean {
  return Boolean(url && /\.supabase\.(co|com)\b/i.test(url));
}

export function isLocalDatabaseHost(
  url = process.env.DATABASE_URL,
  sqlHost = process.env.SQL_HOST
): boolean {
  if (url) {
    try {
      const parsed = new URL(url);
      const h = parsed.hostname.toLowerCase();
      return (
        h === 'localhost' ||
        h === '127.0.0.1' ||
        h === '::1' ||
        h === 'postgres' ||
        h === 'db'
      );
    } catch {
      return /@(localhost|127\.0\.0\.1|postgres)\b/i.test(url);
    }
  }
  const host = (sqlHost ?? '').trim().toLowerCase();
  return (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === 'postgres' ||
    host.startsWith('/')
  );
}

function buildSslOption(): PoolConfig['ssl'] {
  const mode = (process.env.PGSSLMODE ?? '').toLowerCase();
  if (mode === 'disable' || mode === 'false') return false;
  if (mode === 'verify-full') return { rejectUnauthorized: true };
  if (mode === 'require') return { rejectUnauthorized: false };
  // Local PostgreSQL on PlanetHoster N0C (127.0.0.1) or Docker (postgres) does not use TLS by default
  if (isLocalDatabaseHost()) return false;
  // Remote cloud Postgres (Supabase pooler/direct, Neon, managed cloud DBs)
  if (
    isSupabaseDatabaseUrl() ||
    isNeonDatabaseUrl() ||
    process.env.NODE_ENV === 'production'
  ) {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

function buildPoolConfig(): PoolConfig {
  const ssl = buildSslOption();
  const inWorkers = isCloudflareWorkersRuntime();
  const configuredMax = Number(process.env.PG_POOL_MAX ?? '10');
  const poolMax =
    Number.isFinite(configuredMax) && configuredMax >= 1
      ? Math.min(30, Math.floor(configuredMax))
      : 10;
  const baseLimits: Partial<PoolConfig> = inWorkers
    ? {
        max: 1,
        idleTimeoutMillis: 1,
        connectionTimeoutMillis: 15_000,
        keepAlive: false,
        allowExitOnIdle: true,
      }
    : {
        max: poolMax,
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
    // Use Neon stateless HTTP driver in Workers when connected to Neon
    if (process.env.DATABASE_URL && isNeonDatabaseUrl()) {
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
 * Works transparently across Neon, Supabase, Docker VPS (PlanetHoster), Vercel, and Cloudflare Workers.
 */
export const db: DrizzleDb = new Proxy({} as DrizzleDb, {
  get(_target, prop) {
    if (prop === 'transaction' && isCloudflareWorkersRuntime()) {
      if (process.env.DATABASE_URL && isNeonDatabaseUrl()) {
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

      // Non-Neon Postgres on Cloudflare Workers (e.g. Supabase pooler / Hyperdrive):
      // run transaction on a scoped single-connection pg.Pool and close it immediately.
      return async <T,>(
        callback: Parameters<DrizzleDb['transaction']>[0],
        config?: Parameters<DrizzleDb['transaction']>[1]
      ): Promise<T> => {
        const scopedPool = createPool();
        const scopedDb = drizzle(scopedPool, { schema });
        try {
          return (await scopedDb.transaction(callback, config)) as T;
        } finally {
          await scopedPool.end().catch(() => {});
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
  if (inWorkers && process.env.DATABASE_URL && isNeonDatabaseUrl()) {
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
