import { attachDatabasePool } from '@neon/functions';
import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL?.trim();
const pool = connectionString
  ? new Pool({
      connectionString,
      max: 5,
    })
  : null;

if (pool) {
  attachDatabasePool(pool);
}

export default async function hello(): Promise<Response> {
  let dbOk = false;
  let serverTime: string | null = null;

  if (pool) {
    try {
      const result = await pool.query<{ now: string }>(
        'SELECT NOW()::text AS now'
      );
      dbOk = true;
      serverTime = result.rows[0]?.now ?? null;
    } catch {
      dbOk = false;
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      service: 'ridemate-cssda-neon-function',
      dbOk,
      serverTime,
      timestamp: new Date().toISOString(),
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    }
  );
}
