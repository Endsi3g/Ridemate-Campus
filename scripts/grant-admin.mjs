import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ path: '.env.local' });
dotenv.config();

const emails = process.argv
  .slice(2)
  .map((e) => e.trim().toLowerCase())
  .filter((e) => e.includes('@'));

if (emails.length === 0) {
  console.error('Usage: npm.cmd run admin:grant -- <email1> [email2 ...]');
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
  const schoolRes = await pool.query('SELECT id FROM schools ORDER BY id ASC LIMIT 1');
  const defaultSchoolId = schoolRes.rows[0]?.id ?? null;

  for (const email of emails) {
    const now = new Date();
    const existing = await pool.query(
      'SELECT id FROM users WHERE LOWER(school_email) = $1 LIMIT 1',
      [email]
    );

    if (existing.rows.length > 0) {
      const res = await pool.query(
        `UPDATE users
         SET role = 'admin',
             email_verified = true,
             account_approval_status = 'approved',
             driver_approval_status = 'approved',
             commute_role = 'both',
             approval_reviewed_at = $2,
             deleted_at = null,
             updated_at = $2
         WHERE id = $1
         RETURNING id, school_email, role, account_approval_status`,
        [existing.rows[0].id, now]
      );
      console.log('Promoted existing user to admin:', res.rows[0]);
    } else {
      const localPart = email.split('@')[0] || 'Admin';
      const firstName =
        localPart.split(/[._-]/)[0]?.replace(/^./, (c) => c.toUpperCase()) ||
        'Admin';
      const uid = `school_${email}`;
      const res = await pool.query(
        `INSERT INTO users (
           uid, school_email, first_name, last_name, school_id, role,
           auth_provider, commute_role, email_verified,
           account_approval_status, driver_approval_status, approval_reviewed_at,
           created_at, updated_at
         ) VALUES ($1, $2, $3, '', $4, 'admin', 'email', 'both', true, 'approved', 'approved', $5, $5, $5)
         RETURNING id, school_email, role, account_approval_status`,
        [uid, email, firstName, defaultSchoolId, now]
      );
      console.log('Pre-created admin user (ready for password setup on /auth):', res.rows[0]);
    }
  }
} finally {
  await pool.end();
}
