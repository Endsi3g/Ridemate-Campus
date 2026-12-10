import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import {
  bookings,
  conversations,
  messages,
  offers,
} from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import {
  getBlockedUserIdsFor,
  serializeBookingRow,
  serializeBookingRows,
} from '../../../src/db/repository.ts';
import {
  computeEffectiveOfferStatus,
  OfferStatus,
  validateBookingRequest,
} from '../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  isUniqueViolationError,
  parseJsonBody,
} from '../../../src/lib/api-utils.ts';
import { logger } from '../../../src/lib/logger.ts';
import { notifyRideParticipantEmail } from '../../../src/lib/notifications.ts';

export const dynamic = 'force-dynamic';

const CreateBookingSchema = z.object({
  offerId: z.number().int().positive(),
  seatsRequested: z.number().int().min(1).max(6),
  meetingSpotId: z.string().trim().min(1).max(80),
  meetingSpotLabel: z.string().trim().min(1).max(160),
  note: z.string().trim().max(1000).optional().default(''),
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
      .from(bookings)
      .where(
        or(
          eq(bookings.passengerId, authUser.id),
          eq(bookings.driverId, authUser.id)
        )
      )
      .orderBy(desc(bookings.updatedAt));

    const serialized = await serializeBookingRows(rows);
    return NextResponse.json({ bookings: serialized });
  } catch (error) {
    logger.error('GET /api/bookings error', { requestId, error });
    return apiError('bookings_load_failed', 500, {
      message: 'Unable to load bookings.',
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
    if (
      authUser.role !== 'admin' &&
      authUser.accountApprovalStatus !== 'approved'
    ) {
      return apiError('account_approval_required', 403, {
        message:
          'Votre compte CSSDA doit être approuvé par un administrateur avant de réserver une place.',
        requestId,
      });
    }

    const parsed = await parseJsonBody(req, CreateBookingSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const blocked = await getBlockedUserIdsFor(authUser.id);

    const txResult = await db.transaction(async (tx) => {
      const offerRows = await tx
        .select()
        .from(offers)
        .where(eq(offers.id, body.offerId))
        .for('update')
        .limit(1);

      if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
        return { error: 'offer_not_found' as const, status: 404 };
      }
      const offer = offerRows[0];

      if (blocked.has(offer.authorId)) {
        return { error: 'user_blocked' as const, status: 403 };
      }

      const existingActive = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(
            eq(bookings.offerId, offer.id),
            eq(bookings.passengerId, authUser.id),
            inArray(bookings.status, ['pending', 'accepted'])
          )
        )
        .limit(1);

      const effectiveStatus = computeEffectiveOfferStatus(
        offer.status as OfferStatus,
        offer.departureTime
      );

      const check = validateBookingRequest({
        offerAuthorId: offer.authorId,
        passengerId: authUser.id,
        offerStatus: effectiveStatus,
        offerSeats: offer.seats,
        departureTime: offer.departureTime,
        seatsRequested: body.seatsRequested,
        hasActiveBookingForOffer: existingActive.length > 0,
        isBlockedEitherWay: blocked.has(offer.authorId),
      });

      if (!check.valid) {
        return {
          error: check.reason ?? 'booking_invalid',
          status: check.reason === 'duplicate_active_booking' ? 409 : 400,
        };
      }

      // Upsert conversation for (offerId, initiatorId)
      const existingConv = await tx
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.offerId, offer.id),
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
            offerId: offer.id,
            initiatorId: authUser.id,
            lastReadByInitiatorAt: new Date(),
          })
          .returning();
        conversationId = insertedConv.id;
      }

      const [createdBooking] = await tx
        .insert(bookings)
        .values({
          offerId: offer.id,
          conversationId,
          passengerId: authUser.id,
          driverId: offer.authorId,
          seatsRequested: body.seatsRequested,
          meetingSpotId: body.meetingSpotId,
          meetingSpotLabel: body.meetingSpotLabel,
          note: body.note,
          status: 'pending',
        })
        .returning();

      await tx.insert(messages).values({
        conversationId,
        senderId: authUser.id,
        body: `Demande de ${body.seatsRequested} place(s) · Point de rencontre : ${body.meetingSpotLabel}`,
        messageType: 'system_booking',
        systemMeta: {
          event: 'booking_requested',
          bookingId: createdBooking.id,
          seatsRequested: body.seatsRequested,
          meetingSpotLabel: body.meetingSpotLabel,
          actorName: authUser.firstName,
        },
      });

      if (body.note.trim()) {
        await tx.insert(messages).values({
          conversationId,
          senderId: authUser.id,
          body: body.note.trim(),
          messageType: 'text',
        });
      }

      return { conversationId, createdBooking };
    });

    if ('error' in txResult) {
      return apiError(txResult.error as string, txResult.status ?? 400, {
        requestId,
      });
    }

    await notifyRideParticipantEmail({
      recipientUserId: txResult.createdBooking.driverId,
      subject: `RideMate CSSDA — Nouvelle demande de ${authUser.firstName}`,
      text: `${authUser.firstName} demande ${txResult.createdBooking.seatsRequested} place(s) (${txResult.createdBooking.meetingSpotLabel}). Ouvrez RideMate CSSDA pour accepter ou refuser.`,
    });

    const booking = await serializeBookingRow(txResult.createdBooking);
    return NextResponse.json(
      {
        conversationId: txResult.conversationId,
        booking,
      },
      { status: 201 }
    );
  } catch (error) {
    if (isUniqueViolationError(error)) {
      return apiError('duplicate_active_booking', 409, { requestId });
    }
    logger.error('POST /api/bookings error', { requestId, error });
    return apiError('booking_create_failed', 500, {
      message: 'Unable to submit booking request.',
      requestId,
    });
  }
}
