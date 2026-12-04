import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../src/db/index.ts';
import {
  bookings,
  offers,
  passengerReviews,
  users,
} from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../../../src/lib/api-utils.ts';
import { canDriverReviewPassenger } from '../../../../../lib/ridemate-rules.ts';
import { logger } from '../../../../../src/lib/logger.ts';
import type {
  BookingStatus,
  PassengerBoardingStatus,
  PassengerReview,
} from '../../../../../components/types';

export const dynamic = 'force-dynamic';

const PassengerReviewSchema = z.object({
  bookingId: z.number().int().positive(),
  rating: z.number().int().min(1).max(5),
  tags: z
    .array(z.enum(['punctual', 'respectful', 'clear_comms']))
    .max(3)
    .default([]),
  comment: z.string().trim().max(400).default(''),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const parsed = await parseJsonBody(req, PassengerReviewSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const bookingRows = await db
      .select({ booking: bookings, offer: offers, passenger: users })
      .from(bookings)
      .innerJoin(offers, eq(bookings.offerId, offers.id))
      .innerJoin(users, eq(bookings.passengerId, users.id))
      .where(eq(bookings.id, body.bookingId))
      .limit(1);

    if (bookingRows.length === 0) {
      return apiError('booking_not_found', 404, { requestId });
    }
    const { booking, offer, passenger } = bookingRows[0];

    const check = canDriverReviewPassenger({
      driverId: authUser.id,
      bookingDriverId: booking.driverId,
      bookingStatus: booking.status as BookingStatus,
      boardingStatus:
        (booking.boardingStatus as PassengerBoardingStatus) || 'waiting',
      alreadyReviewedByDriver: booking.reviewedByDriver,
    });
    if (!check.allowed) {
      return apiError(check.reason ?? 'review_not_allowed', 409, { requestId });
    }

    const [created] = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(passengerReviews)
        .values({
          bookingId: booking.id,
          driverId: authUser.id,
          passengerId: booking.passengerId,
          rating: body.rating,
          tags: body.tags,
          comment: body.comment,
          corridor: `${offer.departure} → ${offer.destination}`,
        })
        .returning();

      await tx
        .update(bookings)
        .set({ reviewedByDriver: true, updatedAt: new Date() })
        .where(eq(bookings.id, booking.id));

      return [inserted];
    });

    const review: PassengerReview = {
      id: String(created.id),
      bookingId: created.bookingId,
      driverId: created.driverId,
      passengerId: created.passengerId,
      passengerName: passenger.firstName,
      rating: created.rating,
      tags: created.tags,
      comment: created.comment,
      corridor: created.corridor,
      createdAt: created.createdAt.toISOString(),
    };

    return NextResponse.json({ review }, { status: 201 });
  } catch (error) {
    logger.error('POST /api/driver/reviews/passenger error', {
      requestId,
      error,
    });
    return apiError('passenger_review_failed', 500, { requestId });
  }
}
