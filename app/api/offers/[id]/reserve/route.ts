import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../src/db/index.ts';
import {
  bookings,
  conversations,
  messages,
  offers,
} from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import {
  getBlockedUserIdsFor,
  serializeBookingRow,
} from '../../../../../src/db/repository.ts';
import {
  computeEffectiveOfferStatus,
  MAX_SEATS,
  type OfferStatus,
} from '../../../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  isUniqueViolationError,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../src/lib/logger.ts';
import { notifyRideParticipantEmail } from '../../../../../src/lib/notifications.ts';

export const dynamic = 'force-dynamic';

const ReserveBodySchema = z.object({
  seats: z.coerce.number().int().min(1).max(4).optional().default(1),
});

/**
 * Compatibility adapter backed strictly by the canonical `bookings` table.
 * Prevents any split source of truth between instant reservations and driver bookings.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const { id } = await context.params;
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const active = await db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.offerId, offerId),
          eq(bookings.passengerId, authUser.id),
          inArray(bookings.status, ['pending', 'accepted'])
        )
      )
      .limit(1);

    if (active.length === 0) {
      return NextResponse.json({ reserved: false, reservation: null });
    }

    const serialized = await serializeBookingRow(active[0]);
    return NextResponse.json({
      reserved: true,
      reservation: serialized,
    });
  } catch (error) {
    logger.error('GET /api/offers/[id]/reserve error', { requestId, error });
    return apiError('reserve_lookup_failed', 500, { requestId });
  }
}

export async function POST(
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
      authUser.accountApprovalStatus !== 'approved'
    ) {
      return apiError(
        authUser.accountApprovalStatus === 'rejected'
          ? 'account_rejected'
          : 'account_approval_pending',
        403,
        { requestId }
      );
    }
    const { id } = await context.params;
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const parsed = await parseJsonBody(req, ReserveBodySchema);
    if (!parsed.ok) return parsed.response;
    const seatsRequested = parsed.data.seats;

    const blocked = await getBlockedUserIdsFor(authUser.id);

    const txResult = await db.transaction(async (tx) => {
      const offerRows = await tx
        .select()
        .from(offers)
        .where(eq(offers.id, offerId))
        .for('update')
        .limit(1);

      if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
        return { kind: 'error' as const, error: 'offer_not_found', status: 404 };
      }
      const offer = offerRows[0];

      if (offer.authorId === authUser.id) {
        return {
          kind: 'error' as const,
          error: 'cannot_reserve_own_offer',
          status: 403,
        };
      }

      if (blocked.has(offer.authorId)) {
        return { kind: 'error' as const, error: 'user_blocked', status: 403 };
      }

      const existingActive = await tx
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.offerId, offerId),
            eq(bookings.passengerId, authUser.id),
            inArray(bookings.status, ['pending', 'accepted'])
          )
        )
        .limit(1);

      if (existingActive.length > 0) {
        return {
          kind: 'existing' as const,
          bookingRow: existingActive[0],
          seatsRemaining: offer.seats,
          offerStatus: offer.status,
        };
      }

      const effective = computeEffectiveOfferStatus(
        offer.status as OfferStatus,
        offer.departureTime
      );
      if (effective === 'expired' || offer.departureTime.getTime() <= Date.now()) {
        return { kind: 'error' as const, error: 'offer_expired', status: 400 };
      }
      if (effective !== 'open' || offer.seats < seatsRequested) {
        return { kind: 'error' as const, error: 'not_enough_seats', status: 409 };
      }

      const isInstant = offer.approvalMode === 'instant';
      const nextSeats = isInstant
        ? Math.max(0, offer.seats - seatsRequested)
        : offer.seats;
      const nextOfferStatus =
        isInstant && nextSeats === 0 ? 'full' : offer.status;

      const existingConv = await tx
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.offerId, offerId),
            eq(conversations.initiatorId, authUser.id)
          )
        )
        .limit(1);

      let conversationId: number;
      if (existingConv.length > 0) {
        conversationId = existingConv[0].id;
      } else {
        const [insertedConv] = await tx
          .insert(conversations)
          .values({
            offerId,
            initiatorId: authUser.id,
            lastReadByInitiatorAt: new Date(),
          })
          .returning();
        conversationId = insertedConv.id;
      }

      if (isInstant) {
        await tx
          .update(offers)
          .set({
            seats: nextSeats,
            status: nextOfferStatus,
            updatedAt: new Date(),
          })
          .where(eq(offers.id, offerId));
      }

      const [created] = await tx
        .insert(bookings)
        .values({
          offerId,
          conversationId,
          passengerId: authUser.id,
          driverId: offer.authorId,
          seatsRequested,
          meetingSpotId: 'main-dropoff',
          meetingSpotLabel: offer.departure,
          note: '',
          status: isInstant ? 'accepted' : 'pending',
        })
        .returning();

      await tx.insert(messages).values({
        conversationId,
        senderId: authUser.id,
        body: isInstant
          ? `Réservation confirmée (${seatsRequested} place(s)) · ${offer.departure}`
          : `Demande de ${seatsRequested} place(s) · ${offer.departure}`,
        messageType: 'system_booking',
        systemMeta: {
          event: isInstant ? 'booking_accepted' : 'booking_requested',
          bookingId: created.id,
          seatsRequested,
          meetingSpotLabel: offer.departure,
        },
        emailNotified: false,
      });

      return {
        kind: 'created' as const,
        bookingRow: created,
        nextSeats,
        nextOfferStatus,
      };
    });

    if (txResult.kind === 'error') {
      return apiError(txResult.error, txResult.status, { requestId });
    }

    if (txResult.kind === 'existing') {
      const serialized = await serializeBookingRow(txResult.bookingRow);
      return NextResponse.json({
        reserved: true,
        alreadyReserved: true,
        reservation: serialized,
        booking: serialized,
        seatsRemaining: txResult.seatsRemaining,
        offerStatus: txResult.offerStatus,
      });
    }

    await notifyRideParticipantEmail({
      recipientUserId: txResult.bookingRow.driverId,
      subject: `RideMate CSSDA — Nouvelle réservation de ${authUser.firstName}`,
      text: `${authUser.firstName} a réservé ${txResult.bookingRow.seatsRequested} place(s) sur votre trajet (${txResult.bookingRow.meetingSpotLabel}).`,
    });

    const serialized = await serializeBookingRow(txResult.bookingRow);
    return NextResponse.json(
      {
        reserved: true,
        reservation: serialized,
        booking: serialized,
        seatsRemaining: txResult.nextSeats,
        offerStatus: txResult.nextOfferStatus,
      },
      { status: 201 }
    );
  } catch (error) {
    if (isUniqueViolationError(error)) {
      return apiError('already_reserved', 409, { requestId });
    }
    logger.error('POST /api/offers/[id]/reserve error', { requestId, error });
    return apiError('reserve_failed', 500, { requestId });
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
      authUser.accountApprovalStatus !== 'approved'
    ) {
      return apiError(
        authUser.accountApprovalStatus === 'rejected'
          ? 'account_rejected'
          : 'account_approval_pending',
        403,
        { requestId }
      );
    }
    const { id } = await context.params;
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const txResult = await db.transaction(async (tx) => {
      const active = await tx
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.offerId, offerId),
            eq(bookings.passengerId, authUser.id),
            inArray(bookings.status, ['pending', 'accepted'])
          )
        )
        .for('update')
        .limit(1);

      if (active.length === 0) {
        return { error: 'reservation_not_found' as const, status: 404 };
      }

      const booking = active[0];
      const [offer] = await tx
        .select()
        .from(offers)
        .where(eq(offers.id, offerId))
        .for('update')
        .limit(1);

      const isAccepted = booking.status === 'accepted';
      const nextSeats = offer
        ? isAccepted
          ? Math.min(MAX_SEATS, offer.seats + booking.seatsRequested)
          : offer.seats
        : 0;
      const isFuture = offer ? offer.departureTime.getTime() > Date.now() : false;
      const nextStatus =
        offer && offer.status === 'full' && nextSeats > 0 && isFuture
          ? 'open'
          : offer?.status ?? 'open';

      await tx
        .update(bookings)
        .set({
          status: 'cancelled',
          cancellationKind: 'early',
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, booking.id));

      if (offer && isAccepted) {
        await tx
          .update(offers)
          .set({
            seats: nextSeats,
            status: nextStatus,
            updatedAt: new Date(),
          })
          .where(eq(offers.id, offerId));
      }

      await tx.insert(messages).values({
        conversationId: booking.conversationId,
        senderId: authUser.id,
        body: 'Réservation annulée par le passager.',
        messageType: 'system_booking',
        systemMeta: {
          event: 'booking_cancelled',
          bookingId: booking.id,
          seatsRequested: booking.seatsRequested,
          meetingSpotLabel: booking.meetingSpotLabel,
          cancellationKind: 'early',
        },
        emailNotified: false,
      });

      return { nextSeats, nextStatus };
    });

    if ('error' in txResult) {
      return apiError(txResult.error as string, txResult.status ?? 404, {
        requestId,
      });
    }

    return NextResponse.json({
      reserved: false,
      cancelled: true,
      seatsRemaining: txResult.nextSeats,
      offerStatus: txResult.nextStatus,
    });
  } catch (error) {
    logger.error('DELETE /api/offers/[id]/reserve error', { requestId, error });
    return apiError('reserve_cancel_failed', 500, { requestId });
  }
}
