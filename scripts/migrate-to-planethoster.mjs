/**
 * Turnkey Migration Script: Current DB (Neon / Cloud Postgres) -> PlanetHoster N0C PostgreSQL
 *
 * Commands:
 *   1. Export current DB to portable SQL file (`backups/planethoster-data.sql`):
 *        npm run db:export-planethoster
 *
 *   2. Import into PlanetHoster N0C PostgreSQL (runs Drizzle schema migrations + imports data):
 *        npm run db:import-planethoster
 *
 *   3. Direct 1-step clone (SOURCE_DATABASE_URL -> TARGET_DATABASE_URL or SQL_HOST/SQL_USER/...):
 *        npm run db:clone-planethoster
 */
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

const { Pool } = pg;

for (const envFile of ['.env.production', '.env.local', '.env']) {
  const full = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(full)) {
    dotenv.config({ path: full, override: false });
  }
}

const BACKUP_DIR = path.resolve(process.cwd(), 'backups');
const DEFAULT_DUMP_PATH = path.join(BACKUP_DIR, 'planethoster-data.sql');

// Foreign-key topological order across all application tables
const TABLES_IN_ORDER = [
  { name: 'schools', serialId: true },
  { name: 'users', serialId: true },
  { name: 'offers', serialId: true, deferSelfRef: 'return_offer_id' },
  { name: 'conversations', serialId: true },
  { name: 'bookings', serialId: true },
  { name: 'offer_waitlist', serialId: true },
  { name: 'messages', serialId: true },
  { name: 'favorites', serialId: true },
  { name: 'driver_reviews', serialId: true },
  { name: 'passenger_reviews', serialId: false },
  { name: 'ride_templates', serialId: false },
  { name: 'corridor_alerts', serialId: false },
  { name: 'blocks', serialId: true },
  { name: 'reports', serialId: true },
  { name: 'nurturing_leads', serialId: true },
];

function isLocalHost(url, sqlHost) {
  if (url) {
    try {
      const h = new URL(url).hostname.toLowerCase();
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
  const host = (sqlHost || '127.0.0.1').trim().toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === 'postgres' ||
    host.startsWith('/')
  );
}

function buildPoolConfig(kind) {
  if (kind === 'source') {
    const srcUrl =
      process.env.SOURCE_DATABASE_URL?.trim() ||
      process.env.DATABASE_URL_UNPOOLED?.trim() ||
      process.env.DATABASE_URL?.trim();
    if (!srcUrl) {
      throw new Error(
        'Missing SOURCE_DATABASE_URL or DATABASE_URL for export.'
      );
    }
    return {
      connectionString: srcUrl,
      ssl: isLocalHost(srcUrl) ? false : { rejectUnauthorized: false },
    };
  }

  const targetUrl =
    process.env.TARGET_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.DATABASE_URL?.trim();
  const mode = (process.env.PGSSLMODE || '').toLowerCase();
  const forceDisable = mode === 'disable' || mode === 'false';

  if (targetUrl && !process.env.SQL_HOST) {
    return {
      connectionString: targetUrl,
      ssl:
        forceDisable || isLocalHost(targetUrl)
          ? false
          : { rejectUnauthorized: false },
    };
  }

  const host = process.env.SQL_HOST || '127.0.0.1';
  return {
    host,
    port: Number(process.env.SQL_PORT || 5432),
    user: process.env.SQL_USER || 'postgres',
    password: process.env.SQL_PASSWORD || '',
    database: process.env.SQL_DB_NAME || 'ridemate_campus',
    ssl:
      forceDisable || isLocalHost(undefined, host)
        ? false
        : { rejectUnauthorized: false },
  };
}

function formatSqlLiteral(val, dataType) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : 'NULL';
  }
  if (val instanceof Date) {
    return `'${val.toISOString()}'::timestamptz`;
  }
  if (dataType === 'jsonb' || dataType === 'json' || typeof val === 'object') {
    const jsonStr = JSON.stringify(val).replace(/'/g, "''");
    return `'${jsonStr}'::jsonb`;
  }
  const escaped = String(val).replace(/'/g, "''");
  return `'${escaped}'`;
}

async function exportToSql(outPath = DEFAULT_DUMP_PATH) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const pool = new Pool(buildPoolConfig('source'));
  try {
    const lines = [
      '-- RideMate CSSDA — Portable PostgreSQL Data Migration Dump for PlanetHoster N0C',
      `-- Generated at ${new Date().toISOString()}`,
      '-- Prerequisite: run `npm run db:migrate` first so all 18 tables exist.',
      'BEGIN;',
      "SET client_encoding = 'UTF8';",
      '',
    ];

    let totalRows = 0;

    for (const tbl of TABLES_IN_ORDER) {
      const colRes = await pool.query(
        `SELECT column_name, data_type
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1
         ORDER BY ordinal_position`,
        [tbl.name]
      );
      if (colRes.rows.length === 0) {
        console.warn(`[export] Skipping missing table: ${tbl.name}`);
        continue;
      }

      const columns = colRes.rows.map((r) => ({
        name: r.column_name,
        type: r.data_type,
      }));
      const orderCol = columns.some((c) => c.name === 'id')
        ? ' ORDER BY "id" ASC'
        : '';
      const dataRes = await pool.query(
        `SELECT * FROM "${tbl.name}"${orderCol}`
      );

      lines.push(`-- Table: ${tbl.name} (${dataRes.rows.length} rows)`);
      const deferredUpdates = [];

      for (const row of dataRes.rows) {
        const colNamesSql = columns.map((c) => `"${c.name}"`).join(', ');
        const valsSql = columns
          .map((c) => {
            if (tbl.deferSelfRef && c.name === tbl.deferSelfRef && row[c.name] != null) {
              deferredUpdates.push({ id: row.id, val: row[c.name] });
              return 'NULL';
            }
            return formatSqlLiteral(row[c.name], c.type);
          })
          .join(', ');

        lines.push(
          `INSERT INTO "${tbl.name}" (${colNamesSql}) VALUES (${valsSql}) ON CONFLICT DO NOTHING;`
        );
      }

      for (const upd of deferredUpdates) {
        lines.push(
          `UPDATE "${tbl.name}" SET "${tbl.deferSelfRef}" = ${formatSqlLiteral(upd.val, 'integer')} WHERE "id" = ${formatSqlLiteral(upd.id, 'integer')};`
        );
      }

      if (tbl.serialId) {
        lines.push(
          `SELECT setval(pg_get_serial_sequence('"${tbl.name}"', 'id'), COALESCE((SELECT MAX("id") FROM "${tbl.name}"), 1), (SELECT COUNT(*) > 0 FROM "${tbl.name}"));`
        );
      }
      lines.push('');
      totalRows += dataRes.rows.length;
      console.log(`[export] ${tbl.name}: ${dataRes.rows.length} rows`);
    }

    lines.push('COMMIT;');
    lines.push('');

    fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
    console.log(
      `\n[ridemate] Export complete: ${totalRows} total rows written to ${outPath}`
    );
    return outPath;
  } finally {
    await pool.end().catch(() => {});
  }
}

async function importFromSql(inPath = DEFAULT_DUMP_PATH) {
  if (!fs.existsSync(inPath)) {
    throw new Error(
      `SQL dump not found at ${inPath}. Run \`npm run db:export-planethoster\` first.`
    );
  }
  const sqlContent = fs.readFileSync(inPath, 'utf8');
  const pool = new Pool(buildPoolConfig('target'));
  try {
    console.log('[import] Applying Drizzle schema migrations on target PostgreSQL...');
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: path.resolve(process.cwd(), 'drizzle'),
    });
    console.log('[import] Drizzle migrations applied. Importing data dump...');
    await pool.query(sqlContent);
    console.log('[ridemate] PlanetHoster PostgreSQL migration & data import succeeded!');
  } finally {
    await pool.end().catch(() => {});
  }
}

const cmd = (process.argv[2] || 'export').toLowerCase();
const customFile = process.argv[3] ? path.resolve(process.cwd(), process.argv[3]) : DEFAULT_DUMP_PATH;

if (cmd === 'export') {
  await exportToSql(customFile);
} else if (cmd === 'import') {
  await importFromSql(customFile);
} else if (cmd === 'clone') {
  await exportToSql(customFile);
  await importFromSql(customFile);
} else {
  console.error('Usage: node scripts/migrate-to-planethoster.mjs [export|import|clone] [optional-path.sql]');
  process.exit(1);
}
