import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../../src/lib/api-utils.ts';
import { computeCampusRoute } from '../../../../src/lib/routing-service.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const PlanRouteSchema = z.object({
  originLabel: z.string().trim().max(160).optional().default(''),
  destinationLabel: z.string().trim().max(160).optional().default(''),
  originLat: z.number().min(-90).max(90).nullable().optional(),
  originLng: z.number().min(-180).max(180).nullable().optional(),
  destinationLat: z.number().min(-90).max(90).nullable().optional(),
  destinationLng: z.number().min(-180).max(180).nullable().optional(),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const parsed = await parseJsonBody(req, PlanRouteSchema);
    if (!parsed.ok) return parsed.response;

    const route = await computeCampusRoute(parsed.data);
    return NextResponse.json({ route });
  } catch (error) {
    logger.error('POST /api/routes/plan error', { requestId, error });
    return apiError('route_calculation_failed', 500, {
      message: 'Unable to calculate route.',
      requestId,
    });
  }
}
