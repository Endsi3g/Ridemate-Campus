import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const databaseUrl =
  process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim();
const sqlHost = process.env.SQL_HOST?.trim();
const sqlPort = process.env.SQL_PORT ? Number(process.env.SQL_PORT) : 5432;
const sqlDbName = process.env.SQL_DB_NAME?.trim();
const user = (process.env.SQL_ADMIN_USER || process.env.SQL_USER)?.trim();
const password = (
  process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD
)?.trim();

if (!databaseUrl && (!sqlHost || !sqlDbName || !user || !password)) {
  throw new Error(
    'Set DATABASE_URL or SQL_HOST + SQL_DB_NAME + SQL_USER + SQL_PASSWORD in environment variables.'
  );
}

const sslMode = (process.env.PGSSLMODE ?? '').toLowerCase();
const ssl =
  sslMode === 'disable' || sslMode === 'false'
    ? false
    : sslMode === 'verify-full'
      ? { rejectUnauthorized: true }
      : process.env.NODE_ENV === 'production' || sslMode === 'require'
        ? { rejectUnauthorized: false }
        : false;

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: databaseUrl
    ? { url: databaseUrl }
    : {
        host: sqlHost!,
        port: Number.isFinite(sqlPort) ? sqlPort : 5432,
        user: user!,
        password: password!,
        database: sqlDbName!,
        ssl,
      },
  verbose: true,
});
