import { NextResponse } from 'next/server';
import { checkDbHealth } from '../../../src/db/index.ts';
import { isDatabaseConfigured, isMockModeServer } from '../../../src/lib/env.ts';

export const dynamic = 'force-dynamic';

export async function GET() {
  const mockMode = isMockModeServer();
  const dbConfigured = isDatabaseConfigured();
  const timestamp = new Date().toISOString();
  const uptimeSeconds = Math.round(process.uptime());

  if (mockMode || !dbConfigured) {
    return NextResponse.json(
      {
        ok: true,
        status: 'ok',
        service: 'ridemate-campus',
        mode: mockMode ? 'mock' : 'http_unconfigured',
        database: mockMode ? 'bypassed_mock' : 'unconfigured',
        db: mockMode ? 'bypassed_mock' : 'unconfigured',
        uptimeSeconds,
        timestamp,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }

  const dbCheck = await checkDbHealth();
  return NextResponse.json(
    {
      ok: dbCheck.ok,
      status: dbCheck.ok ? 'ok' : 'degraded',
      service: 'ridemate-campus',
      mode: 'http',
      database: dbCheck.ok ? 'connected' : 'unreachable',
      db: dbCheck.ok ? 'connected' : 'unavailable',
      latencyMs: dbCheck.latencyMs,
      dbLatencyMs: dbCheck.latencyMs,
      uptimeSeconds,
      timestamp,
    },
    {
      status: dbCheck.ok ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
