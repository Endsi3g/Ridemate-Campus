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
} from '../../../src/db/repository.ts';
import {
  computeEffectiveOfferStatus,
  OfferStatus,
  validateBookingRequest,
} from '../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../src/lib/api-utils.ts';
import { logger } from '../../../src/lib/logger.ts';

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

    const serialized = await Promise.all(rows.map(serializeBookingRow));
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

    const parsed = await parseJsonBody(req, CreateBookingSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const offerRows = await db
      .select()
      .from(offers)
      .where(eq(offers.id, body.offerId))
      .limit(1);

    if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
      return apiError('offer_not_found', 404, { requestId });
    }
    const offer = offerRows[0];

    const blocked = await getBlockedUserIdsFor(authUser.id);
    if (blocked.has(offer.authorId)) {
      return apiError('user_blocked', 403, { requestId });
    }

    const existingActive = await db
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
      const status =
        check.reason === 'duplicate_active_booking' ? 409 : 400;
      return apiError(check.reason ?? 'booking_invalid', status, { requestId });
    }

    const result = await db.transaction(async (tx) => {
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

    const booking = await serializeBookingRow(result.createdBooking);
    return NextResponse.json(
      {
        conversationId: result.conversationId,
        booking,
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/bookings error', { requestId, error });
    return apiError('booking_create_failed', 500, {
      message: 'Unable to submit booking request.',
      requestId,
    });
  }
}
