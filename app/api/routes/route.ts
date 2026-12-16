import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import { apiError, getRequestId } from '../../../src/lib/api-utils.ts';
import { computeCampusRoute } from '../../../src/lib/routing-service.ts';
import { logger } from '../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const sp = req.nextUrl.searchParams;
    const originLat = Number(sp.get('originLat'));
    const originLng = Number(sp.get('originLng'));
    const destLat = Number(sp.get('destLat'));
    const destLng = Number(sp.get('destLng'));

    if (
      !sp.has('originLat') ||
      !sp.has('originLng') ||
      !sp.has('destLat') ||
      !sp.has('destLng') ||
      !Number.isFinite(originLat) ||
      !Number.isFinite(originLng) ||
      !Number.isFinite(destLat) ||
      !Number.isFinite(destLng) ||
      originLat < -90 ||
      originLat > 90 ||
      destLat < -90 ||
      destLat > 90 ||
      originLng < -180 ||
      originLng > 180 ||
      destLng < -180 ||
      destLng > 180
    ) {
      return apiError('invalid_coordinates', 400, {
        message:
          'originLat, originLng, destLat, and destLng query parameters are required.',
        requestId,
      });
    }

    const route = await computeCampusRoute({
      originLabel: sp.get('originLabel') ?? '',
      destinationLabel: sp.get('destinationLabel') ?? '',
      originLat,
      originLng,
      destinationLat: destLat,
      destinationLng: destLng,
    });

    return NextResponse.json({ route });
  } catch (error) {
    logger.error('GET /api/routes error', { requestId, error });
    return apiError('route_calculation_failed', 500, {
      message: 'Unable to calculate route.',
      requestId,
    });
  }
}
