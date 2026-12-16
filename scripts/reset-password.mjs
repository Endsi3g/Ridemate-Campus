import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ path: '.env.local' });
dotenv.config();

const emails = process.argv
  .slice(2)
  .map((e) => e.trim().toLowerCase())
  .filter((e) => e.includes('@'));

if (emails.length === 0) {
  console.error('Usage: npm.cmd run admin:reset-password -- <email1> [email2 ...]');
  process.exit(1);
}

const url =
  process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim();
const host = process.env.SQL_HOST?.trim();
const port = Number(process.env.SQL_PORT || 5432);
const database = process.env.SQL_DB_NAME?.trim();
const user = (process.env.SQL_ADMIN_USER || process.env.SQL_USER)?.trim();
const password = (
  process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD
)?.trim();

const sslMode = (process.env.PGSSLMODE || '').toLowerCase();
const ssl =
  sslMode === 'disable' || sslMode === 'false'
    ? false
    : url || process.env.NODE_ENV === 'production' || sslMode === 'require'
      ? { rejectUnauthorized: false }
      : false;

const pool = new pg.Pool(
  url
    ? { connectionString: url, ssl }
    : { host, port, user, password, database, ssl }
);

try {
  for (const email of emails) {
    const res = await pool.query(
      `UPDATE users
       SET password_hash = null,
           verification_attempts = 0,
           verification_expires_at = null,
           token_version = token_version + 1,
           updated_at = $2
       WHERE LOWER(school_email) = $1 AND deleted_at IS NULL
       RETURNING id, school_email, role`,
      [email, new Date()]
    );
    if (res.rows.length === 0) {
      console.warn('No active user found for:', email);
    } else {
      console.log('Password reset (user can now set a new password on /auth):', res.rows[0]);
    }
  }
} finally {
  await pool.end();
}
