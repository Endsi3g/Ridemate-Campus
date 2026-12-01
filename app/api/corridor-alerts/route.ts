import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import { corridorAlerts } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../src/lib/api-utils.ts';
import { logger } from '../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const CreateCorridorAlertSchema = z.object({
  origin: z.string().trim().min(1).max(160),
  destination: z.string().trim().min(1).max(160),
  campus: z.string().trim().max(120).optional(),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const rows = await db
      .select()
      .from(corridorAlerts)
      .where(eq(corridorAlerts.userId, authUser.id))
      .orderBy(desc(corridorAlerts.createdAt))
      .limit(20);

    return NextResponse.json({
      alerts: rows.map((r) => ({
        id: String(r.id),
        origin: r.origin,
        destination: r.destination,
        campus: r.campus ?? undefined,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    logger.error('GET /api/corridor-alerts error', { requestId, error });
    return apiError('alerts_load_failed', 500, {
      message: 'Unable to load corridor alerts.',
      requestId,
    });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const parsed = await parseJsonBody(req, CreateCorridorAlertSchema);
    if (!parsed.ok) return parsed.response;

    const [created] = await db
      .insert(corridorAlerts)
      .values({
        userId: authUser.id,
        origin: parsed.data.origin,
        destination: parsed.data.destination,
        campus: parsed.data.campus ?? null,
      })
      .returning();

    return NextResponse.json(
      {
        alert: {
          id: String(created.id),
          origin: created.origin,
          destination: created.destination,
          campus: created.campus ?? undefined,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/corridor-alerts error', { requestId, error });
    return apiError('alert_create_failed', 500, {
      message: 'Unable to save corridor alert.',
      requestId,
    });
  }
}

export async function DELETE(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const idParam = req.nextUrl.searchParams.get('id') ?? '';
    const alertId = parsePositiveIntId(idParam);
    if (!alertId) {
      return apiError('invalid_alert_id', 400, { requestId });
    }

    await db
      .delete(corridorAlerts)
      .where(
        and(
          eq(corridorAlerts.id, alertId),
          eq(corridorAlerts.userId, authUser.id)
        )
      );

    return NextResponse.json({ deleted: true });
  } catch (error) {
    logger.error('DELETE /api/corridor-alerts error', { requestId, error });
    return apiError('alert_delete_failed', 500, {
      message: 'Unable to delete corridor alert.',
      requestId,
    });
  }
}
