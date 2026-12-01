import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../../src/db/index.ts';
import {
  bookings,
  driverMutationReceipts,
  messages,
  offers,
} from '../../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../../src/lib/auth-server.ts';
import { serializeBookingRow } from '../../../../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const BoardingSchema = z.object({
  bookingId: z.number().int().positive(),
  boardingStatus: z.enum(['waiting', 'arrived', 'onboard', 'no_show']),
  clientMutationId: z.string().trim().max(120).optional(),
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
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const parsed = await parseJsonBody(req, BoardingSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const offerRows = await db
      .select({ authorId: offers.authorId })
      .from(offers)
      .where(eq(offers.id, offerId))
      .limit(1);
    if (offerRows.length === 0) {
      return apiError('offer_not_found', 404, { requestId });
    }
    if (offerRows[0].authorId !== authUser.id) {
      return apiError('forbidden', 403, { requestId });
    }

    const bookingRows = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, body.bookingId), eq(bookings.offerId, offerId)))
      .limit(1);
    if (bookingRows.length === 0) {
      return apiError('booking_not_found', 404, { requestId });
    }
    const bookingRow = bookingRows[0];

    if (body.clientMutationId) {
      const existingReceipt = await db
        .select({ id: driverMutationReceipts.id })
        .from(driverMutationReceipts)
        .where(
          eq(driverMutationReceipts.clientMutationId, body.clientMutationId)
        )
        .limit(1);
      if (existingReceipt.length > 0) {
        return NextResponse.json({
          booking: await serializeBookingRow(bookingRow),
        });
      }
    }

    const now = new Date();
    const [updated] = await db.transaction(async (tx) => {
      if (body.clientMutationId) {
        await tx
          .insert(driverMutationReceipts)
          .values({
            clientMutationId: body.clientMutationId,
            driverId: authUser.id,
            offerId,
          })
          .onConflictDoNothing();
      }

      const [nextBooking] = await tx
        .update(bookings)
        .set({ boardingStatus: body.boardingStatus, updatedAt: now })
        .where(eq(bookings.id, body.bookingId))
        .returning();

      if (
        body.boardingStatus === 'onboard' ||
        body.boardingStatus === 'no_show'
      ) {
        await tx.insert(messages).values({
          conversationId: bookingRow.conversationId,
          senderId: authUser.id,
          body:
            body.boardingStatus === 'onboard'
              ? 'Passager à bord.'
              : 'Passager marqué absent après le délai d’attente.',
          messageType: 'system_booking',
          systemMeta: {
            event:
              body.boardingStatus === 'onboard'
                ? 'passenger_boarded'
                : 'passenger_no_show',
            bookingId: bookingRow.id,
            seatsRequested: bookingRow.seatsRequested,
            actorName: authUser.firstName,
          },
        });
      }

      return [nextBooking];
    });

    return NextResponse.json({ booking: await serializeBookingRow(updated) });
  } catch (error) {
    logger.error('PATCH /api/driver/offers/[id]/boarding error', {
      requestId,
      error,
    });
    return apiError('boarding_update_failed', 500, { requestId });
  }
}
