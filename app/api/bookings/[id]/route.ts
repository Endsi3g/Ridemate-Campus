import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import { bookings, messages, offers } from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import {
  getSerializedOfferById,
  serializeBookingRow,
} from '../../../../src/db/repository.ts';
import {
  applyBookingTransition,
  classifyCancellationTiming,
  type OfferStatus,
} from '../../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';
import { notifyRideParticipantEmail } from '../../../../src/lib/notifications.ts';
import type {
  BookingStatus,
  BookingSystemMeta,
} from '../../../../components/types';

export const dynamic = 'force-dynamic';

const TransitionBookingSchema = z.object({
  action: z.enum(['accept', 'decline', 'cancel', 'complete']),
  declineReason: z
    .enum(['full', 'schedule_mismatch', 'detour_too_far', 'other'])
    .optional(),
  counterProposedSpot: z.string().trim().max(140).optional(),
});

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

    const { id } = await context.params;
    const bookingId = parsePositiveIntId(id);
    if (!bookingId) {
      return apiError('invalid_booking_id', 400, { requestId });
    }

    const parsed = await parseJsonBody(req, TransitionBookingSchema);
    if (!parsed.ok) return parsed.response;
    const { action, declineReason, counterProposedSpot } = parsed.data;

    const txResult = await db.transaction(async (tx) => {
      const bookingRows = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .for('update')
        .limit(1);

      if (bookingRows.length === 0) {
        return { error: 'booking_not_found' as const, status: 404 };
      }
      const bookingRow = bookingRows[0];

      const offerRows = await tx
        .select()
        .from(offers)
        .where(eq(offers.id, bookingRow.offerId))
        .for('update')
        .limit(1);

      if (offerRows.length === 0) {
        return { error: 'offer_not_found' as const, status: 404 };
      }
      const offerRow = offerRows[0];

      const isParticipant =
        authUser.id === bookingRow.driverId ||
        authUser.id === bookingRow.passengerId;
      if (!isParticipant) {
        return { error: 'forbidden' as const, status: 403 };
      }

      const now = new Date();
      const transition = applyBookingTransition({
        action,
        actorId: authUser.id,
        driverId: bookingRow.driverId,
        passengerId: bookingRow.passengerId,
        currentBookingStatus: bookingRow.status as BookingStatus,
        seatsRequested: bookingRow.seatsRequested,
        currentOfferSeats: offerRow.seats,
        currentOfferStatus: offerRow.status as OfferStatus,
        departureTime: offerRow.departureTime,
        now,
      });

      if (!transition.ok) {
        const isForbidden = transition.error?.startsWith('forbidden');
        return {
          error: transition.error ?? 'invalid_transition',
          status: isForbidden ? 403 : 409,
        };
      }

      const cancellationKind =
        action === 'cancel'
          ? transition.cancellationKind ??
            classifyCancellationTiming(offerRow.departureTime, now)
          : bookingRow.cancellationKind;

      const [updatedBooking] = await tx
        .update(bookings)
        .set({
          status: transition.nextBookingStatus,
          cancellationKind: cancellationKind ?? null,
          ...(action === 'decline'
            ? {
                declineReason: declineReason ?? null,
                counterProposedSpot: counterProposedSpot ?? null,
              }
            : {}),
          updatedAt: now,
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      await tx
        .update(offers)
        .set({
          seats: transition.nextOfferSeats,
          status: transition.nextOfferStatus,
          ...(action === 'complete' ? { completedAt: now } : {}),
          updatedAt: now,
        })
        .where(eq(offers.id, offerRow.id));

      const eventMap: Record<typeof action, BookingSystemMeta['event']> = {
        accept: 'booking_accepted',
        decline: 'booking_declined',
        cancel: 'booking_cancelled',
        complete: 'ride_completed',
      };

      await tx.insert(messages).values({
        conversationId: bookingRow.conversationId,
        senderId: authUser.id,
        body: `Statut réservation : ${transition.nextBookingStatus}`,
        messageType: 'system_booking',
        systemMeta: {
          event: eventMap[action],
          bookingId: bookingRow.id,
          seatsRequested: bookingRow.seatsRequested,
          meetingSpotLabel: bookingRow.meetingSpotLabel,
          cancellationKind:
            action === 'cancel'
              ? (cancellationKind as 'early' | 'late' | null)
              : null,
          actorName: authUser.firstName,
        },
      });

      return { updatedBooking, offerId: offerRow.id };
    });

    if ('error' in txResult) {
      return apiError(txResult.error as string, txResult.status ?? 400, {
        requestId,
      });
    }

    const { updatedBooking, offerId } = txResult;
    const recipientId =
      authUser.id === updatedBooking.driverId
        ? updatedBooking.passengerId
        : updatedBooking.driverId;
    if (action === 'accept' || action === 'decline' || action === 'cancel') {
      const labels: Record<'accept' | 'decline' | 'cancel', string> = {
        accept: 'Votre demande de covoiturage a été acceptée',
        decline: 'Votre demande de covoiturage a été refusée',
        cancel: 'Une réservation de covoiturage a été annulée',
      };
      await notifyRideParticipantEmail({
        recipientUserId: recipientId,
        subject: `RideMate CSSDA — ${labels[action]}`,
        text: `${labels[action]} (${authUser.firstName} · ${updatedBooking.seatsRequested} place(s)). Connectez-vous sur RideMate CSSDA pour consulter vos trajets.`,
      });
    }

    const [booking, offer] = await Promise.all([
      serializeBookingRow(updatedBooking),
      getSerializedOfferById(offerId, authUser.id),
    ]);

    return NextResponse.json({ booking, offer });
  } catch (error) {
    logger.error('PATCH /api/bookings/[id] error', { requestId, error });
    return apiError('booking_transition_failed', 500, {
      message: 'Unable to update booking status.',
      requestId,
    });
  }
}
