/**
 * Supabase / VPS PostgreSQL Readiness & Seed Script
 * Usage:
 *   1. Push Drizzle schema: bun run db:push
 *   2. Verify connection & seed 20 CSSDA establishments: bun run db:supabase:check
 */
import 'dotenv/config';
import { checkDbHealth, closePool, isNeonDatabaseUrl, isSupabaseDatabaseUrl } from '../src/db/index.ts';
import { ensureSeedData, listAllSchools } from '../src/db/repository.ts';

async function main() {
  const url = process.env.DATABASE_URL ?? '';
  if (!url) {
    console.error('[ridemate] DATABASE_URL is missing. Set your Supabase or VPS PostgreSQL URL first.');
    process.exit(1);
  }

  const provider = isSupabaseDatabaseUrl(url)
    ? 'Supabase PostgreSQL'
    : isNeonDatabaseUrl(url)
      ? 'Neon PostgreSQL'
      : 'Standard / VPS PostgreSQL';

  console.log(`[ridemate] Checking ${provider} connection...`);
  const health = await checkDbHealth();
  if (!health.ok) {
    console.error(`[ridemate] Connection failed (${health.latencyMs}ms). Verify DATABASE_URL and PGSSLMODE.`);
    process.exit(1);
  }
  console.log(`[ridemate] Connected (${health.latencyMs}ms). Seeding CSSDA establishments...`);

  await ensureSeedData();
  const schools = await listAllSchools();
  console.log(`[ridemate] Ready: ${schools.length} CSSDA establishments verified in ${provider}.`);
  await closePool();
}

main().catch(async (err) => {
  console.error('[ridemate] Supabase/Postgres check error:', err);
  await closePool().catch(() => {});
  process.exit(1);
});
