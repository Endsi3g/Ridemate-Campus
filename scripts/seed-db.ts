import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

async function main() {
  // Explicitly authorize CLI seeding even when NODE_ENV=production
  process.env.ALLOW_RUNTIME_SEED = 'true';

  const { checkDbHealth, closePool } = await import('../src/db/index.ts');
  const { ensureSeedData, resetSeedCacheForTests } = await import(
    '../src/db/repository.ts'
  );

  try {
    const health = await checkDbHealth();
    if (!health.ok) {
      console.error(
        '[ridemate] Cannot seed: PostgreSQL database is unreachable.'
      );
      process.exitCode = 1;
      return;
    }

    resetSeedCacheForTests();
    await ensureSeedData();
    console.log('[ridemate] CSSDA schools & pilot seed data verified.');
  } finally {
    await closePool();
  }
}

main().catch((err) => {
  console.error('[ridemate] Seed script failed:', err);
  process.exit(1);
});
