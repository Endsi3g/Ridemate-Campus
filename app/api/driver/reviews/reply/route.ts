import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../src/db/index.ts';
import { driverReviews } from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../src/lib/logger.ts';
import type { DriverReview } from '../../../../../components/types';

export const dynamic = 'force-dynamic';

const DriverReplySchema = z.object({
  reviewId: z.string().trim().min(1),
  reply: z.string().trim().min(2).max(400),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const parsed = await parseJsonBody(req, DriverReplySchema);
    if (!parsed.ok) return parsed.response;

    const reviewNumericId = parsePositiveIntId(parsed.data.reviewId);
    if (!reviewNumericId) {
      return apiError('invalid_review_id', 400, { requestId });
    }

    const existing = await db
      .select()
      .from(driverReviews)
      .where(eq(driverReviews.id, reviewNumericId))
      .limit(1);
    if (existing.length === 0) {
      return apiError('review_not_found', 404, { requestId });
    }
    if (existing[0].driverId !== authUser.id) {
      return apiError('forbidden', 403, { requestId });
    }
    if (existing[0].driverReply) {
      return apiError('already_replied', 409, {
        message: 'A public reply has already been posted for this review.',
        requestId,
      });
    }

    const now = new Date();
    const [updated] = await db
      .update(driverReviews)
      .set({ driverReply: parsed.data.reply, driverRepliedAt: now })
      .where(eq(driverReviews.id, reviewNumericId))
      .returning();

    const review: DriverReview = {
      id: String(updated.id),
      bookingId: updated.bookingId,
      driverId: updated.driverId,
      reviewerId: updated.reviewerId,
      reviewerName: updated.reviewerName,
      reviewerSchool: updated.reviewerSchool,
      rating: updated.rating,
      comment: updated.comment,
      corridor: updated.corridor,
      driverReply: updated.driverReply ?? null,
      driverRepliedAt: updated.driverRepliedAt
        ? updated.driverRepliedAt.toISOString()
        : null,
      createdAt: updated.createdAt.toISOString(),
    };

    return NextResponse.json({ review });
  } catch (error) {
    logger.error('POST /api/driver/reviews/reply error', { requestId, error });
    return apiError('driver_reply_failed', 500, { requestId });
  }
}
