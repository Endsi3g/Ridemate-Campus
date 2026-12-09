import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'node:path';

const { Pool } = pg;

function isLocalHost(url, sqlHost) {
  if (url) {
    try {
      const h = new URL(url).hostname.toLowerCase();
      return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === 'postgres' || h === 'db';
    } catch {
      return /@(localhost|127\.0\.0\.1|postgres)\b/i.test(url);
    }
  }
  const host = (sqlHost || 'postgres').trim().toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === 'postgres' || host.startsWith('/');
}

function buildSsl(url) {
  const mode = (process.env.PGSSLMODE || '').toLowerCase();
  if (mode === 'disable' || mode === 'false') return false;
  if (mode === 'verify-full') return { rejectUnauthorized: true };
  if (mode === 'require') return { rejectUnauthorized: false };
  if (isLocalHost(url, process.env.SQL_HOST)) return false;
  if (process.env.NODE_ENV === 'production') {
    return { rejectUnauthorized: false };
  }
  return false;
}

function buildConfig() {
  const url =
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.DATABASE_URL?.trim();
  const ssl = buildSsl(url);
  if (url) {
    return { connectionString: url, ssl };
  }
  return {
    host: process.env.SQL_HOST || 'postgres',
    port: Number(process.env.SQL_PORT || 5432),
    user: process.env.SQL_ADMIN_USER || process.env.SQL_USER || 'postgres',
    password:
      process.env.SQL_ADMIN_PASSWORD ||
      process.env.SQL_PASSWORD ||
      'ridemate_dev_password',
    database: process.env.SQL_DB_NAME || 'ridemate_campus',
    ssl,
  };
}

async function runMigrations() {
  const shouldSkip = process.env.SKIP_DB_MIGRATIONS === 'true';
  if (shouldSkip || process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true') {
    console.log('[ridemate] Skipping DB migrations (mock/skip flag active).');
    return;
  }

  const maxAttempts = 10;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const pool = new Pool(buildConfig());
    try {
      const db = drizzle(pool);
      await migrate(db, {
        migrationsFolder: path.resolve(process.cwd(), 'drizzle'),
      });
      console.log('[ridemate] Drizzle SQL migrations applied.');
      await pool.end();
      return;
    } catch (err) {
      await pool.end().catch(() => {});
      if (attempt === maxAttempts) {
        console.error('[ridemate] Failed to apply DB migrations:', err);
        process.exit(1);
      }
      console.warn(
        `[ridemate] Waiting for PostgreSQL (${attempt}/${maxAttempts})...`
      );
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

runMigrations();
