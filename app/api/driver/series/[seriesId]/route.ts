import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../src/db/index.ts';
import { bookings, messages, offers } from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import { getSerializedOfferById } from '../../../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../../../src/lib/api-utils.ts';
import { classifyCancellationTiming } from '../../../../../lib/ridemate-rules.ts';
import { logger } from '../../../../../src/lib/logger.ts';
import type { RideOffer } from '../../../../../components/types';

export const dynamic = 'force-dynamic';

const MutateSeriesSchema = z.object({
  scope: z.enum(['single', 'following', 'all']),
  pivotOfferId: z.number().int().positive().optional(),
  action: z.enum(['pause', 'resume', 'cancel', 'update_time', 'update_seats']),
  timeOffsetMinutes: z.number().int().min(-360).max(360).optional(),
  seats: z.number().int().min(1).max(6).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ seriesId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const { seriesId } = await context.params;
    if (!seriesId || seriesId.length > 100) {
      return apiError('invalid_series_id', 400, { requestId });
    }

    const parsed = await parseJsonBody(req, MutateSeriesSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const seriesRows = await db
      .select()
      .from(offers)
      .where(
        and(eq(offers.seriesId, seriesId), eq(offers.authorId, authUser.id))
      )
      .orderBy(asc(offers.departureTime));

    const visibleSeries = seriesRows.filter((o) => o.status !== 'deleted');
    if (visibleSeries.length === 0) {
      return apiError('series_not_found', 404, { requestId });
    }

    const anchor = body.pivotOfferId
      ? visibleSeries.find((o) => o.id === body.pivotOfferId)
      : visibleSeries[0];
    if (!anchor) {
      return apiError('anchor_offer_not_found', 404, { requestId });
    }

    const targets = visibleSeries.filter((o) => {
      if (o.completedAt) return false;
      if (body.scope === 'single') return o.id === anchor.id;
      if (body.scope === 'following') {
        return o.departureTime.getTime() >= anchor.departureTime.getTime();
      }
      return true;
    });

    const now = new Date();
    let notifiedPassengersCount = 0;

    await db.transaction(async (tx) => {
      for (const target of targets) {
        const activeBookings = await tx
          .select()
          .from(bookings)
          .where(
            and(
              eq(bookings.offerId, target.id),
              inArray(bookings.status, ['pending', 'accepted'])
            )
          );

        if (body.action === 'pause') {
          await tx
            .update(offers)
            .set({ pausedAt: now, updatedAt: now })
            .where(eq(offers.id, target.id));
          for (const b of activeBookings) {
            await tx.insert(messages).values({
              conversationId: b.conversationId,
              senderId: authUser.id,
              body: 'Trajet temporairement mis en pause par le conducteur.',
              messageType: 'system_booking',
              systemMeta: {
                event: 'series_paused',
                bookingId: b.id,
                seatsRequested: b.seatsRequested,
                actorName: authUser.firstName,
              },
            });
            notifiedPassengersCount += 1;
          }
        } else if (body.action === 'resume') {
          await tx
            .update(offers)
            .set({ pausedAt: null, updatedAt: now })
            .where(eq(offers.id, target.id));
        } else if (body.action === 'cancel') {
          const cancellationKind = classifyCancellationTiming(
            target.departureTime,
            now
          );
          await tx
            .update(offers)
            .set({ status: 'deleted', updatedAt: now })
            .where(eq(offers.id, target.id));
          for (const b of activeBookings) {
            await tx
              .update(bookings)
              .set({ status: 'cancelled', cancellationKind, updatedAt: now })
              .where(eq(bookings.id, b.id));
            await tx.insert(messages).values({
              conversationId: b.conversationId,
              senderId: authUser.id,
              body: 'Trajet annulé par le conducteur.',
              messageType: 'system_booking',
              systemMeta: {
                event: 'booking_cancelled',
                bookingId: b.id,
                seatsRequested: b.seatsRequested,
                cancellationKind,
                actorName: authUser.firstName,
              },
            });
            notifiedPassengersCount += 1;
          }
        } else if (
          body.action === 'update_time' &&
          typeof body.timeOffsetMinutes === 'number'
        ) {
          const nextDeparture = new Date(
            target.departureTime.getTime() + body.timeOffsetMinutes * 60_000
          );
          await tx
            .update(offers)
            .set({ departureTime: nextDeparture, updatedAt: now })
            .where(eq(offers.id, target.id));
          for (const b of activeBookings) {
            await tx.insert(messages).values({
              conversationId: b.conversationId,
              senderId: authUser.id,
              body: `Horaire ajusté (${body.timeOffsetMinutes > 0 ? '+' : ''}${body.timeOffsetMinutes} min).`,
              messageType: 'system_booking',
              systemMeta: {
                event: 'offer_modified',
                bookingId: b.id,
                seatsRequested: b.seatsRequested,
                actorName: authUser.firstName,
                broadcastText: `${body.timeOffsetMinutes > 0 ? '+' : ''}${body.timeOffsetMinutes} min`,
              },
            });
            notifiedPassengersCount += 1;
          }
        } else if (
          body.action === 'update_seats' &&
          typeof body.seats === 'number'
        ) {
          const confirmedSeats = activeBookings
            .filter((b) => b.status === 'accepted')
            .reduce((sum, b) => sum + b.seatsRequested, 0);
          const remaining = Math.max(0, body.seats - confirmedSeats);
          await tx
            .update(offers)
            .set({
              initialSeats: body.seats,
              seats: remaining,
              status: remaining === 0 ? 'full' : 'open',
              updatedAt: now,
            })
            .where(eq(offers.id, target.id));
        }
      }
    });

    const affectedOffers: RideOffer[] = [];
    for (const target of targets) {
      if (body.action === 'cancel') continue;
      const serialized = await getSerializedOfferById(target.id, authUser.id);
      if (serialized) affectedOffers.push(serialized);
    }

    return NextResponse.json({ affectedOffers, notifiedPassengersCount });
  } catch (error) {
    logger.error('PATCH /api/driver/series/[seriesId] error', {
      requestId,
      error,
    });
    return apiError('series_mutation_failed', 500, { requestId });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ seriesId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const { seriesId } = await context.params;
    const now = new Date();
    const rows = await db
      .select()
      .from(offers)
      .where(
        and(eq(offers.seriesId, seriesId), eq(offers.authorId, authUser.id))
      );

    await db.transaction(async (tx) => {
      for (const target of rows) {
        if (target.status === 'deleted' || target.completedAt) continue;
        await tx
          .update(offers)
          .set({ status: 'deleted', updatedAt: now })
          .where(eq(offers.id, target.id));
        await tx
          .update(bookings)
          .set({
            status: 'cancelled',
            cancellationKind: classifyCancellationTiming(
              target.departureTime,
              now
            ),
            updatedAt: now,
          })
          .where(
            and(
              eq(bookings.offerId, target.id),
              inArray(bookings.status, ['pending', 'accepted'])
            )
          );
      }
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    logger.error('DELETE /api/driver/series/[seriesId] error', {
      requestId,
      error,
    });
    return apiError('series_delete_failed', 500, { requestId });
  }
}
