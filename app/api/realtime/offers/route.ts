import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import { apiError, getRequestId } from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';
import {
  getNeonRealtimeUrl,
  isNeonRealtimeConfigured,
  sealOpenOffersQuery,
} from '../../../../src/lib/neon-realtime.ts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    if (!isNeonRealtimeConfigured()) {
      return apiError('realtime_unconfigured', 503, {
        message: 'Neon Realtime is not configured.',
        requestId,
      });
    }

    const sealed = await sealOpenOffersQuery();
    return NextResponse.json(
      {
        ok: true,
        url: getNeonRealtimeUrl(),
        sealed,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    logger.error('POST /api/realtime/offers error', { requestId, error });
    return apiError('realtime_seal_failed', 500, {
      message: 'Failed to seal Realtime query.',
      requestId,
    });
  }
}
