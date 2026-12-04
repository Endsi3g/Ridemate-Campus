import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../src/db/index.ts';
import { bookings, driverReviews, offers } from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import { canLeaveVerifiedReview } from '../../../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const SubmitReviewSchema = z.object({
  bookingId: z.number().int().positive(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(2).max(500),
});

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

    const { id } = await context.params;
    const driverId = parsePositiveIntId(id);
    if (!driverId) {
      return apiError('invalid_driver_id', 400, { requestId });
    }

    const parsed = await parseJsonBody(req, SubmitReviewSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const bookingRows = await db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.id, body.bookingId),
          eq(bookings.driverId, driverId)
        )
      )
      .limit(1);

    if (bookingRows.length === 0) {
      return apiError('booking_not_found', 404, { requestId });
    }
    const bookingRow = bookingRows[0];

    const existingReview = await db
      .select({ id: driverReviews.id })
      .from(driverReviews)
      .where(
        and(
          eq(driverReviews.bookingId, bookingRow.id),
          eq(driverReviews.reviewerId, authUser.id)
        )
      )
      .limit(1);

    const eligibility = canLeaveVerifiedReview({
      reviewerId: authUser.id,
      driverId,
      hasCompletedBookingWithDriver:
        bookingRow.passengerId === authUser.id &&
        bookingRow.status === 'completed',
      alreadyReviewedBooking:
        bookingRow.reviewedByPassenger || existingReview.length > 0,
    });

    if (!eligibility.allowed) {
      return apiError(eligibility.reason ?? 'review_not_allowed', 403, {
        requestId,
      });
    }

    const offerRows = await db
      .select({ departure: offers.departure, destination: offers.destination })
      .from(offers)
      .where(eq(offers.id, bookingRow.offerId))
      .limit(1);

    const corridor = offerRows[0]
      ? `${offerRows[0].departure} → ${offerRows[0].destination}`
      : '';

    const created = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(driverReviews)
        .values({
          bookingId: bookingRow.id,
          driverId,
          reviewerId: authUser.id,
          reviewerName: authUser.firstName,
          reviewerSchool: authUser.schoolName ?? 'Campus',
          rating: body.rating,
          comment: body.comment,
          corridor,
        })
        .returning();

      await tx
        .update(bookings)
        .set({ reviewedByPassenger: true, updatedAt: new Date() })
        .where(eq(bookings.id, bookingRow.id));

      return inserted;
    });

    return NextResponse.json(
      {
        review: {
          id: String(created.id),
          bookingId: created.bookingId,
          driverId: created.driverId,
          reviewerId: created.reviewerId,
          reviewerName: created.reviewerName,
          reviewerSchool: created.reviewerSchool,
          rating: created.rating,
          comment: created.comment,
          corridor: created.corridor,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/drivers/[id]/reviews error', { requestId, error });
    return apiError('review_create_failed', 500, {
      message: 'Unable to submit verified review.',
      requestId,
    });
  }
}
