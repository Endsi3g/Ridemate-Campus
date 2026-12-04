import { NextRequest, NextResponse } from 'next/server';
import { and, gte, inArray } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { corridorAlerts, offers } from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import { apiError, getRequestId } from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';
import type { DriverDemandSignal } from '../../../../components/types';

export const dynamic = 'force-dynamic';

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const origin = (req.nextUrl.searchParams.get('origin') ?? '').trim();
    const destination = (
      req.nextUrl.searchParams.get('destination') ?? ''
    ).trim();

    if (!origin || !destination) {
      return apiError('missing_corridor_params', 400, {
        message: 'origin and destination query parameters are required.',
        requestId,
      });
    }

    const originKey = fold(origin).split(/[—,-]/)[0].trim();
    const destKey = fold(destination).split(/[—,-]/)[0].trim();

    const [alerts, activeOffers] = await Promise.all([
      db.select().from(corridorAlerts),
      db
        .select({
          departure: offers.departure,
          destination: offers.destination,
        })
        .from(offers)
        .where(
          and(
            inArray(offers.status, ['open', 'full']),
            gte(offers.departureTime, new Date())
          )
        ),
    ]);

    const matchingAlerts = alerts.filter((a) => {
      const aOrig = fold(a.origin);
      const aDest = fold(a.destination);
      return (
        (originKey && aOrig.includes(originKey)) ||
        (destKey && aDest.includes(destKey))
      );
    }).length;

    const matchingOffers = activeOffers.filter((o) => {
      const oOrig = fold(o.departure);
      const oDest = fold(o.destination);
      return (
        (originKey && oOrig.includes(originKey)) ||
        (destKey && oDest.includes(destKey))
      );
    }).length;

    const signal: DriverDemandSignal = {
      matchingAlertsCount: matchingAlerts,
      suggestedSlots:
        matchingOffers <= 1
          ? ['07:45', '08:15', '17:00']
          : ['08:00', '16:45'],
    };

    return NextResponse.json(signal);
  } catch (error) {
    logger.error('GET /api/driver/demand error', { requestId, error });
    return apiError('driver_demand_failed', 500, { requestId });
  }
}
