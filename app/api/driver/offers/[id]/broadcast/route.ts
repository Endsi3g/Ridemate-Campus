import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../../src/db/index.ts';
import { bookings, messages, offers } from '../../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../../../src/lib/api-utils.ts';
import { getGlobalRateLimiter } from '../../../../../../src/lib/rate-limit.ts';
import { logger } from '../../../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const BroadcastSchema = z.object({
  body: z.string().trim().min(1).max(500),
  kind: z.enum(['custom', 'arrived', 'delay']).optional(),
  delayMinutes: z.number().int().min(0).max(120).optional(),
  clientMutationId: z.string().trim().max(120).optional(),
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
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const rate = getGlobalRateLimiter().check(
      `driver-broadcast:${authUser.id}:${offerId}`,
      { maxRequests: 5, windowMs: 60 * 60 * 1000 }
    );
    if (!rate.allowed) {
      return apiError('rate_limited', 429, {
        message: 'Too many broadcasts for this ride. Please wait before sending again.',
        requestId,
      });
    }

    const parsed = await parseJsonBody(req, BroadcastSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const offerRows = await db
      .select()
      .from(offers)
      .where(eq(offers.id, offerId))
      .limit(1);
    if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
      return apiError('offer_not_found', 404, { requestId });
    }
    if (offerRows[0].authorId !== authUser.id) {
      return apiError('forbidden', 403, { requestId });
    }

    const acceptedBookings = await db
      .select()
      .from(bookings)
      .where(
        and(eq(bookings.offerId, offerId), eq(bookings.status, 'accepted'))
      );

    const conversationIds: number[] = [];
    const now = new Date();

    await db.transaction(async (tx) => {
      if (typeof body.delayMinutes === 'number' && body.delayMinutes > 0) {
        await tx
          .update(offers)
          .set({ delayMinutes: body.delayMinutes, updatedAt: now })
          .where(eq(offers.id, offerId));
      }

      for (const b of acceptedBookings) {
        await tx.insert(messages).values({
          conversationId: b.conversationId,
          senderId: authUser.id,
          body: body.body,
          messageType: 'system_booking',
          systemMeta: {
            event:
              typeof body.delayMinutes === 'number' && body.delayMinutes > 0
                ? 'trip_delayed'
                : 'driver_broadcast',
            bookingId: b.id,
            seatsRequested: b.seatsRequested,
            actorName: authUser.firstName,
            delayMinutes: body.delayMinutes,
            broadcastText: body.body,
          },
        });
        conversationIds.push(b.conversationId);
      }
    });

    return NextResponse.json({
      sentCount: conversationIds.length,
      conversationIds,
    });
  } catch (error) {
    logger.error('POST /api/driver/offers/[id]/broadcast error', {
      requestId,
      error,
    });
    return apiError('broadcast_failed', 500, { requestId });
  }
}
