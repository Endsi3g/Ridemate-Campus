import { NextRequest, NextResponse } from 'next/server';
import { checkDbHealth } from '../../../src/db/index.ts';
import { getRequestId, logger } from '../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const startedAt = performance.now();
  const requestId = getRequestId(req);

  try {
    await checkDbHealth();
    const dbLatencyMs = Math.round((performance.now() - startedAt) * 100) / 100;

    return NextResponse.json(
      {
        ok: true,
        status: 'healthy',
        db: 'connected',
        dbLatencyMs,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    const dbLatencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
    logger.error('Healthcheck database probe failed', {
      requestId,
      route: '/api/health',
      dbLatencyMs,
      error,
    });

    return NextResponse.json(
      {
        ok: false,
        status: 'degraded',
        db: 'unavailable',
        dbLatencyMs,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
