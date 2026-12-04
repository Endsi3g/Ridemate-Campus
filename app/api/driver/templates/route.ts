import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import { rideTemplates } from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../src/lib/api-utils.ts';
import { sanitizeRidePreferences } from '../../../../lib/ridemate-rules.ts';
import { logger } from '../../../../src/lib/logger.ts';
import type {
  ApprovedMeetingSpot,
  BookingApprovalMode,
  CostShareMode,
  RideTemplate,
} from '../../../../components/types';

export const dynamic = 'force-dynamic';

const ApprovedSpotSchema = z.object({
  id: z.string().trim().min(1).max(60),
  label: z.string().trim().min(2).max(160),
  landmarkNote: z.string().trim().max(160).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

const SaveTemplateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  departure: z.string().trim().min(2).max(160),
  destination: z.string().trim().min(2).max(160),
  departureLat: z.number().min(-90).max(90).nullable().optional(),
  departureLng: z.number().min(-180).max(180).nullable().optional(),
  destinationLat: z.number().min(-90).max(90).nullable().optional(),
  destinationLng: z.number().min(-180).max(180).nullable().optional(),
  defaultTime: z.string().trim().min(4).max(10).default('08:00'),
  seats: z.number().int().min(1).max(6).default(3),
  createReturnTrip: z.boolean().optional(),
  returnTime: z.string().trim().max(10).nullable().optional(),
  approvalMode: z
    .enum(['manual', 'instant_verified', 'instant_regulars'])
    .optional(),
  costShareMode: z.enum(['saaq_split', 'free']).optional(),
  waitWindowMinutes: z.number().int().min(2).max(30).optional(),
  maxDetourMinutes: z.number().int().min(0).max(30).optional(),
  campusOnly: z.boolean().optional(),
  maxBackSeatTwo: z.boolean().optional(),
  approvedMeetingSpots: z.array(ApprovedSpotSchema).max(5).optional(),
  ridePreferences: z.array(z.string().max(40)).max(12).optional(),
  description: z.string().trim().max(1000).optional(),
});

function serializeTemplate(row: typeof rideTemplates.$inferSelect): RideTemplate {
  return {
    id: String(row.id),
    ownerId: row.ownerId,
    name: row.name,
    departure: row.departure,
    destination: row.destination,
    departureLat: row.departureLat,
    departureLng: row.departureLng,
    destinationLat: row.destinationLat,
    destinationLng: row.destinationLng,
    defaultTime: row.defaultTime,
    seats: row.seats,
    createReturnTrip: row.createReturnTrip,
    returnTime: row.returnTime ?? undefined,
    approvalMode: (row.approvalMode as BookingApprovalMode) || 'manual',
    costShareMode: 'free',
    waitWindowMinutes: (row.waitWindowMinutes === 10 ||
    row.waitWindowMinutes === 15
      ? row.waitWindowMinutes
      : 5) as 5 | 10 | 15,
    maxDetourMinutes: (row.maxDetourMinutes === 0 ||
    row.maxDetourMinutes === 10 ||
    row.maxDetourMinutes === 15
      ? row.maxDetourMinutes
      : 5) as 0 | 5 | 10 | 15,
    campusOnly: row.campusOnly,
    maxBackSeatTwo: row.maxBackSeatTwo,
    approvedMeetingSpots: (row.approvedMeetingSpots ??
      []) as ApprovedMeetingSpot[],
    ridePreferences: row.ridePreferences
      ? row.ridePreferences.split(',').filter(Boolean)
      : [],
    description: row.description,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const rows = await db
      .select()
      .from(rideTemplates)
      .where(eq(rideTemplates.ownerId, authUser.id))
      .orderBy(desc(rideTemplates.createdAt));

    return NextResponse.json({ templates: rows.map(serializeTemplate) });
  } catch (error) {
    logger.error('GET /api/driver/templates error', { requestId, error });
    return apiError('templates_load_failed', 500, { requestId });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const parsed = await parseJsonBody(req, SaveTemplateSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const [created] = await db
      .insert(rideTemplates)
      .values({
        ownerId: authUser.id,
        name: body.name,
        departure: body.departure,
        destination: body.destination,
        departureLat: body.departureLat ?? null,
        departureLng: body.departureLng ?? null,
        destinationLat: body.destinationLat ?? null,
        destinationLng: body.destinationLng ?? null,
        defaultTime: body.defaultTime,
        seats: body.seats,
        createReturnTrip: Boolean(body.createReturnTrip),
        returnTime: body.returnTime ?? null,
        approvalMode: body.approvalMode ?? 'manual',
        costShareMode: 'free',
        waitWindowMinutes: body.waitWindowMinutes ?? 5,
        maxDetourMinutes: body.maxDetourMinutes ?? 5,
        campusOnly: Boolean(body.campusOnly),
        maxBackSeatTwo: Boolean(body.maxBackSeatTwo),
        approvedMeetingSpots: body.approvedMeetingSpots ?? [],
        ridePreferences: sanitizeRidePreferences(body.ridePreferences ?? []),
        description: body.description ?? '',
      })
      .returning();

    return NextResponse.json(
      { template: serializeTemplate(created) },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/driver/templates error', { requestId, error });
    return apiError('template_save_failed', 500, { requestId });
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
    const templateId = parsePositiveIntId(idParam);
    if (!templateId) {
      return apiError('invalid_template_id', 400, { requestId });
    }
    await db
      .delete(rideTemplates)
      .where(
        and(
          eq(rideTemplates.id, templateId),
          eq(rideTemplates.ownerId, authUser.id)
        )
      );
    return NextResponse.json({ deleted: true });
  } catch (error) {
    logger.error('DELETE /api/driver/templates error', { requestId, error });
    return apiError('template_delete_failed', 500, { requestId });
  }
}
