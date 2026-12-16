import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import {
  bookings,
  messages,
  offers,
  offerWaitlist,
} from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import { getSerializedOfferById } from '../../../../src/db/repository.ts';
import {
  classifyCancellationTiming,
  findMatchingSpotCoords,
  sanitizeRidePreferences,
  validateOfferInput,
  validatePhotoDataUrl,
} from '../../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
  syncNonSmokingPreferences,
} from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const PatchOfferSchema = z.object({
  action: z.enum(['complete']).optional(),
  seatDelta: z.union([z.literal(-1), z.literal(1)]).optional(),
  status: z.enum(['open', 'full']).optional(),
  departure: z.string().trim().min(2).max(160).optional(),
  destination: z.string().trim().min(2).max(160).optional(),
  departureLat: z.number().min(-90).max(90).nullable().optional(),
  departureLng: z.number().min(-180).max(180).nullable().optional(),
  destinationLat: z.number().min(-90).max(90).nullable().optional(),
  destinationLng: z.number().min(-180).max(180).nullable().optional(),
  departureTime: z.string().min(8).max(60).optional(),
  seats: z.coerce.number().int().min(0).max(6).optional(),
  description: z.string().trim().max(1000).optional(),
  vehicleModel: z.string().trim().max(80).optional(),
  vehicleColor: z.string().trim().max(40).optional(),
  photoUrl: z.string().max(600_000).nullable().optional(),
  ridePreferences: z.union([z.array(z.string()), z.string()]).optional(),
  nonSmoking: z.boolean().optional(),
  approvalMode: z.enum(['manual', 'instant']).optional(),
  costShareMode: z.enum(['free', 'fuel_split']).optional(),
  waitWindowMinutes: z.coerce
    .number()
    .int()
    .refine((v) => v === 5 || v === 10 || v === 15, { message: 'Invalid wait window' })
    .optional(),
  maxDetourMinutes: z.coerce
    .number()
    .int()
    .refine((v) => v === 0 || v === 5 || v === 10 || v === 15, { message: 'Invalid detour' })
    .optional(),
  campusOnly: z.boolean().optional(),
  maxBackSeatTwo: z.boolean().optional(),
  approvedMeetingSpots: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        label: z.string().trim().min(1).max(160),
        lat: z.number().nullable().optional(),
        lng: z.number().nullable().optional(),
      })
    )
    .max(6)
    .optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const { id } = await context.params;
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const serialized = await getSerializedOfferById(offerId, authUser.id);
    if (!serialized) {
      return apiError('offer_not_found', 404, { requestId });
    }

    return NextResponse.json({ offer: serialized });
  } catch (error) {
    logger.error('GET /api/offers/[id] error', { requestId, error });
    return apiError('offer_load_failed', 500, {
      message: 'Unable to load offer.',
      requestId,
    });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    if (
      authUser.role !== 'admin' &&
      (authUser.accountApprovalStatus !== 'approved' ||
        authUser.driverApprovalStatus !== 'approved')
    ) {
      return apiError('driver_approval_required', 403, { requestId });
    }

    const { id } = await context.params;
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const existingRows = await db
      .select()
      .from(offers)
      .where(eq(offers.id, offerId))
      .limit(1);

    if (existingRows.length === 0 || existingRows[0].status === 'deleted') {
      return apiError('offer_not_found', 404, { requestId });
    }

    const existing = existingRows[0];
    if (existing.authorId !== authUser.id && authUser.role !== 'admin') {
      return apiError('forbidden', 403, { requestId });
    }

    const parsed = await parseJsonBody(req, PatchOfferSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    // 1. Complete ride atomically (locks offer, completes accepted bookings, expires pending/waitlist)
    if (body.action === 'complete') {
      const now = new Date();
      await db.transaction(async (tx) => {
        await tx
          .select({ id: offers.id })
          .from(offers)
          .where(eq(offers.id, offerId))
          .for('update')
          .limit(1);

        await tx
          .update(offers)
          .set({
            status: 'expired',
            completedAt: now,
            updatedAt: now,
          })
          .where(eq(offers.id, offerId));

        const acceptedBookings = await tx
          .select()
          .from(bookings)
          .where(
            and(eq(bookings.offerId, offerId), eq(bookings.status, 'accepted'))
          );

        if (acceptedBookings.length > 0) {
          await tx
            .update(bookings)
            .set({ status: 'completed', updatedAt: now })
            .where(
              inArray(
                bookings.id,
                acceptedBookings.map((b) => b.id)
              )
            );
          await tx.insert(messages).values(
            acceptedBookings.map((b) => ({
              conversationId: b.conversationId,
              senderId: authUser.id,
              body: 'Trajet marqué terminé.',
              messageType: 'system_booking',
              systemMeta: {
                event: 'ride_completed' as const,
                bookingId: b.id,
                seatsRequested: b.seatsRequested,
                actorName: authUser.firstName,
              },
            }))
          );
        }

        await tx
          .update(bookings)
          .set({ status: 'expired', updatedAt: now })
          .where(
            and(eq(bookings.offerId, offerId), eq(bookings.status, 'pending'))
          );

        await tx
          .update(offerWaitlist)
          .set({ status: 'expired' })
          .where(
            and(
              eq(offerWaitlist.offerId, offerId),
              eq(offerWaitlist.status, 'waiting')
            )
          );
      });

      const offer = await getSerializedOfferById(offerId, authUser.id);
      return NextResponse.json({ offer });
    }

    // 2. Atomic seatDelta adjustment (-1 | +1) — reject finished/expired rides
    if (body.seatDelta !== undefined) {
      if (existing.status === 'expired' || existing.completedAt !== null) {
        return apiError('offer_expired', 409, { requestId });
      }
      const delta = body.seatDelta;
      await db
        .update(offers)
        .set({
          seats: sql`GREATEST(0, LEAST(6, ${offers.seats} + ${delta}))`,
          initialSeats: sql`GREATEST(${offers.initialSeats}, GREATEST(0, LEAST(6, ${offers.seats} + ${delta})))`,
          status: sql`CASE WHEN GREATEST(0, LEAST(6, ${offers.seats} + ${delta})) = 0 THEN 'full' ELSE 'open' END`,
          updatedAt: new Date(),
        })
        .where(eq(offers.id, offerId));

      const offer = await getSerializedOfferById(offerId, authUser.id);
      return NextResponse.json({ offer });
    }

    // 3. Quick seats / status update without full form edit
    if (
      body.departure === undefined &&
      body.destination === undefined &&
      (body.status !== undefined || body.seats !== undefined)
    ) {
      const nextSeats =
        body.seats !== undefined
          ? Math.max(0, Math.min(6, body.seats))
          : body.status === 'full'
            ? 0
            : Math.max(1, existing.seats);
      const nextStatus =
        body.status ?? (nextSeats === 0 ? 'full' : 'open');

      await db
        .update(offers)
        .set({
          seats: nextSeats,
          initialSeats: Math.max(existing.initialSeats ?? existing.seats, nextSeats),
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(offers.id, offerId));

      const offer = await getSerializedOfferById(offerId, authUser.id);
      return NextResponse.json({ offer });
    }

    // 4. Full offer edit
    const departure = body.departure ?? existing.departure;
    const destination = body.destination ?? existing.destination;
    const departureTime =
      body.departureTime ?? existing.departureTime.toISOString();
    const seats = body.seats ?? existing.seats;
    const description = body.description ?? existing.description;
    const vehicleModel = body.vehicleModel ?? existing.vehicleModel;
    const vehicleColor = body.vehicleColor ?? existing.vehicleColor;
    const basePreferences =
      body.ridePreferences !== undefined
        ? sanitizeRidePreferences(body.ridePreferences)
        : existing.ridePreferences;
    const { ridePreferences, nonSmoking } = syncNonSmokingPreferences(
      basePreferences,
      body.nonSmoking ?? (body.ridePreferences === undefined ? existing.nonSmoking : undefined)
    );
    const photoCheck =
      body.photoUrl !== undefined
        ? validatePhotoDataUrl(body.photoUrl)
        : { valid: true, sanitized: existing.photoUrl };

    if (!photoCheck.valid) {
      return apiError('invalid_photo', 400, {
        message: 'Invalid photo format or size.',
        requestId,
      });
    }

    const validation = validateOfferInput({
      departure,
      destination,
      departureTime,
      seats: Math.max(1, seats),
      description,
    });
    if (!validation.valid) {
      return apiError('validation_failed', 400, {
        message: 'Validation failed',
        errors: validation.errors,
        requestId,
      });
    }

    const fallbackDep = findMatchingSpotCoords(departure);
    const fallbackDest = findMatchingSpotCoords(destination);

    await db
      .update(offers)
      .set({
        departure,
        destination,
        departureLat:
          body.departureLat ?? fallbackDep?.lat ?? existing.departureLat,
        departureLng:
          body.departureLng ?? fallbackDep?.lng ?? existing.departureLng,
        destinationLat:
          body.destinationLat ?? fallbackDest?.lat ?? existing.destinationLat,
        destinationLng:
          body.destinationLng ?? fallbackDest?.lng ?? existing.destinationLng,
        departureTime: new Date(departureTime),
        seats,
        initialSeats: Math.max(existing.initialSeats ?? existing.seats, seats),
        description,
        vehicleModel,
        vehicleColor,
        photoUrl: photoCheck.sanitized,
        ridePreferences,
        nonSmoking,
        approvalMode: body.approvalMode ?? existing.approvalMode,
        costShareMode: body.costShareMode ?? existing.costShareMode,
        waitWindowMinutes: body.waitWindowMinutes ?? existing.waitWindowMinutes,
        maxDetourMinutes: body.maxDetourMinutes ?? existing.maxDetourMinutes,
        campusOnly: body.campusOnly ?? existing.campusOnly,
        maxBackSeatTwo: body.maxBackSeatTwo ?? existing.maxBackSeatTwo,
        approvedMeetingSpots:
          body.approvedMeetingSpots !== undefined
            ? body.approvedMeetingSpots.map((s) => ({
                id: s.id,
                label: s.label,
                lat: s.lat ?? null,
                lng: s.lng ?? null,
              }))
            : existing.approvedMeetingSpots,
        status: body.status ?? (seats === 0 ? 'full' : existing.status),
        updatedAt: new Date(),
      })
      .where(eq(offers.id, offerId));

    const offer = await getSerializedOfferById(offerId, authUser.id);
    return NextResponse.json({ offer });
  } catch (error) {
    logger.error('PATCH /api/offers/[id] error', { requestId, error });
    return apiError('offer_update_failed', 500, {
      message: 'Unable to update offer.',
      requestId,
    });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    if (
      authUser.role !== 'admin' &&
      (authUser.accountApprovalStatus !== 'approved' ||
        authUser.driverApprovalStatus !== 'approved')
    ) {
      return apiError('driver_approval_required', 403, { requestId });
    }

    const { id } = await context.params;
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const existingRows = await db
      .select()
      .from(offers)
      .where(eq(offers.id, offerId))
      .limit(1);

    if (existingRows.length === 0) {
      return apiError('offer_not_found', 404, { requestId });
    }

    const existing = existingRows[0];
    if (existing.authorId !== authUser.id && authUser.role !== 'admin') {
      return apiError('forbidden', 403, { requestId });
    }

    const now = new Date();
    const cancellationKind = classifyCancellationTiming(
      existing.departureTime,
      now
    );

    await db.transaction(async (tx) => {
      await tx
        .select({ id: offers.id })
        .from(offers)
        .where(eq(offers.id, offerId))
        .for('update')
        .limit(1);

      await tx
        .update(offers)
        .set({ status: 'deleted', updatedAt: now })
        .where(eq(offers.id, offerId));

      const affectedBookings = await tx
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.offerId, offerId),
            inArray(bookings.status, ['pending', 'accepted'])
          )
        );

      if (affectedBookings.length > 0) {
        await tx
          .update(bookings)
          .set({
            status: 'cancelled',
            cancellationKind,
            updatedAt: now,
          })
          .where(
            inArray(
              bookings.id,
              affectedBookings.map((b) => b.id)
            )
          );

        await tx.insert(messages).values(
          affectedBookings.map((b) => ({
            conversationId: b.conversationId,
            senderId: authUser.id,
            body: 'Trajet annulé par le conducteur.',
            messageType: 'system_booking',
            systemMeta: {
              event: 'booking_cancelled' as const,
              bookingId: b.id,
              seatsRequested: b.seatsRequested,
              cancellationKind,
              actorName: authUser.firstName,
            },
          }))
        );
      }

      await tx
        .update(offerWaitlist)
        .set({ status: 'expired' })
        .where(
          and(
            eq(offerWaitlist.offerId, offerId),
            eq(offerWaitlist.status, 'waiting')
          )
        );
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    logger.error('DELETE /api/offers/[id] error', { requestId, error });
    return apiError('offer_delete_failed', 500, {
      message: 'Unable to delete offer.',
      requestId,
    });
  }
}
