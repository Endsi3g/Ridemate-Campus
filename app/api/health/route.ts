import { NextResponse } from 'next/server';
import { checkDbHealth } from '../../../src/db/index.ts';
import {
  isDatabaseConfigured,
  isMockModeServer,
  validateProductionEnv,
} from '../../../src/lib/env.ts';
import { isNeonAiGatewayConfigured } from '../../../src/lib/gemini.ts';
import {
  isNeonStorageConfigured,
  resolveStorageDriver,
} from '../../../src/lib/neon-storage.ts';
import { isNeonFunctionConfigured } from '../../../src/lib/neon-functions.ts';
import { isNeonRealtimeConfigured } from '../../../src/lib/neon-realtime.ts';

export const dynamic = 'force-dynamic';

export async function GET() {
  const mockMode = isMockModeServer();
  const dbConfigured = isDatabaseConfigured();
  const timestamp = new Date().toISOString();
  const uptimeSeconds = Math.round(process.uptime());
  const storageDriver = resolveStorageDriver();
  const emailProvider = process.env.RESEND_API_KEY?.trim()
    ? 'resend'
    : process.env.SMTP_HOST?.trim()
      ? 'smtp'
      : 'dev_log';
  const envValidation = validateProductionEnv();

  const neonCapabilities = {
    postgres: dbConfigured,
    aiGateway: isNeonAiGatewayConfigured(),
    objectStorage: isNeonStorageConfigured(),
    functions: isNeonFunctionConfigured(),
    realtime: isNeonRealtimeConfigured(),
  };

  if (mockMode || !dbConfigured) {
    return NextResponse.json(
      {
        ok: true,
        status: 'ok',
        service: 'ridemate-campus',
        buildId: process.env.NEXT_PUBLIC_BUILD_ID ?? null,
        mode: mockMode ? 'mock' : 'http_unconfigured',
        database: mockMode ? 'bypassed_mock' : 'unconfigured',
        db: mockMode ? 'bypassed_mock' : 'unconfigured',
        storageDriver,
        emailProvider,
        configReadiness: {
          ok: envValidation.ok,
          errorCount: envValidation.errors.length,
          warningCount: envValidation.warnings.length,
        },
        neon: {
          ...neonCapabilities,
          postgres: false,
        },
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
      buildId: process.env.NEXT_PUBLIC_BUILD_ID ?? null,
      mode: 'http',
      database: dbCheck.ok ? 'connected' : 'unreachable',
      db: dbCheck.ok ? 'connected' : 'unavailable',
      storageDriver,
      emailProvider,
      configReadiness: {
        ok: envValidation.ok,
        errorCount: envValidation.errors.length,
        warningCount: envValidation.warnings.length,
      },
      neon: {
        ...neonCapabilities,
        postgres: dbCheck.ok,
      },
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
