import { NextRequest, NextResponse } from 'next/server';
import { runBackendMaintenance } from '../../../../src/db/repository.ts';
import {
  matchesCronSecret,
  resolveAuthFromRequest,
} from '../../../../src/lib/auth-server.ts';
import { apiError, getRequestId } from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

function extractProvidedCronSecret(req: NextRequest): string | null {
  const headerSecret = req.headers.get('x-cron-secret')?.trim();
  if (headerSecret) return headerSecret;
  const auth = req.headers.get('authorization')?.trim();
  if (auth && /^bearer\s+/i.test(auth)) {
    return auth.replace(/^bearer\s+/i, '').trim() || null;
  }
  return null;
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const cronSecretOk = matchesCronSecret(extractProvidedCronSecret(req));

    if (!cronSecretOk) {
      const authUser = await resolveAuthFromRequest(req);
      if (!authUser) {
        return apiError('unauthorized', 401, { requestId });
      }
      if (authUser.role !== 'admin') {
        return apiError('forbidden', 403, { requestId });
      }
    }

    const report = await runBackendMaintenance();
    logger.info('Backend maintenance executed', {
      requestId,
      viaCronSecret: cronSecretOk,
      ...report,
    });

    return NextResponse.json(
      {
        ok: true,
        ...report,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    logger.error('POST /api/admin/maintenance error', { requestId, error });
    return apiError('maintenance_failed', 500, {
      message: 'Failed to run backend maintenance.',
      requestId,
    });
  }
}
