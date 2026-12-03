import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, withDbRetry } from '../../../../../src/db/index.ts';
import { offers, reservations } from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import { getBlockedUserIdsFor } from '../../../../../src/db/repository.ts';
import { parseJsonBody, reserveOfferSchema } from '../../../../../src/lib/validate.ts';
import {
  computeEffectiveOfferStatus,
  OfferStatus,
} from '../../../../../lib/ridemate-rules.ts';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const offerId = Number(id);
    if (!Number.isInteger(offerId) || offerId <= 0) {
      return NextResponse.json({ error: 'Invalid offer ID' }, { status: 400 });
    }

    const existing = await withDbRetry(() =>
      db
        .select()
        .from(reservations)
        .where(
          and(
            eq(reservations.offerId, offerId),
            eq(reservations.passengerId, authUser.id),
            eq(reservations.status, 'confirmed')
          )
        )
        .limit(1)
    );

    return NextResponse.json({
      reserved: existing.length > 0,
      reservation: existing[0] ?? null,
    });
  } catch (error) {
    console.error('GET /api/offers/[id]/reserve error:', error);
    return NextResponse.json(
      { error: 'Unable to check reservation.' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const offerId = Number(id);
    if (!Number.isInteger(offerId) || offerId <= 0) {
      return NextResponse.json({ error: 'Invalid offer ID' }, { status: 400 });
    }

    const parsed = await parseJsonBody(req, reserveOfferSchema);
    if (!parsed.ok) return parsed.response;
    const seatsRequested = parsed.data.seats;

    const blockedSet = await getBlockedUserIdsFor(authUser.id);

    const outcome = await withDbRetry(() =>
      db.transaction(async (tx) => {
        const offerRows = await tx
          .select()
          .from(offers)
          .where(eq(offers.id, offerId))
          .limit(1);

        if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
          return { kind: 'not_found' as const };
        }

        const offer = offerRows[0];
        if (offer.authorId === authUser.id) {
          return { kind: 'self_reserve' as const };
        }
        if (blockedSet.has(offer.authorId)) {
          return { kind: 'blocked' as const };
        }

        const effective = computeEffectiveOfferStatus(
          offer.status as OfferStatus,
          offer.departureTime
        );
        if (effective === 'expired') {
          return { kind: 'expired' as const };
        }

        const existingRes = await tx
          .select()
          .from(reservations)
          .where(
            and(
              eq(reservations.offerId, offerId),
              eq(reservations.passengerId, authUser.id)
            )
          )
          .limit(1);

        if (
          existingRes.length > 0 &&
          existingRes[0].status === 'confirmed'
        ) {
          return {
            kind: 'already_reserved' as const,
            reservation: existingRes[0],
            seatsRemaining: offer.seats,
            offerStatus: offer.status,
          };
        }

        if (offer.status !== 'open' || offer.seats < seatsRequested) {
          return {
            kind: 'not_enough_seats' as const,
            availableSeats: offer.seats,
          };
        }

        const nextSeats = offer.seats - seatsRequested;
        const nextStatus = nextSeats <= 0 ? 'full' : 'open';

        await tx
          .update(offers)
          .set({ seats: nextSeats, status: nextStatus })
          .where(eq(offers.id, offerId));

        const [saved] = await tx
          .insert(reservations)
          .values({
            offerId,
            passengerId: authUser.id,
            seatsReserved: seatsRequested,
            status: 'confirmed',
          })
          .onConflictDoUpdate({
            target: [reservations.offerId, reservations.passengerId],
            set: {
              seatsReserved: seatsRequested,
              status: 'confirmed',
            },
          })
          .returning();

        return {
          kind: 'reserved' as const,
          reservation: saved,
          seatsRemaining: nextSeats,
          offerStatus: nextStatus,
        };
      })
    );

    switch (outcome.kind) {
      case 'not_found':
        return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
      case 'self_reserve':
        return NextResponse.json(
          { error: 'cannot_reserve_own_offer' },
          { status: 403 }
        );
      case 'blocked':
        return NextResponse.json({ error: 'user_blocked' }, { status: 403 });
      case 'expired':
        return NextResponse.json({ error: 'offer_expired' }, { status: 400 });
      case 'not_enough_seats':
        return NextResponse.json(
          {
            error: 'not_enough_seats',
            availableSeats: outcome.availableSeats,
          },
          { status: 409 }
        );
      case 'already_reserved':
        return NextResponse.json({
          reserved: true,
          alreadyReserved: true,
          reservation: outcome.reservation,
          seatsRemaining: outcome.seatsRemaining,
          offerStatus: outcome.offerStatus,
        });
      case 'reserved':
        return NextResponse.json(
          {
            reserved: true,
            reservation: outcome.reservation,
            seatsRemaining: outcome.seatsRemaining,
            offerStatus: outcome.offerStatus,
          },
          { status: 201 }
        );
    }
  } catch (error) {
    console.error('POST /api/offers/[id]/reserve error:', error);
    return NextResponse.json(
      { error: 'Unable to reserve seat.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const offerId = Number(id);
    if (!Number.isInteger(offerId) || offerId <= 0) {
      return NextResponse.json({ error: 'Invalid offer ID' }, { status: 400 });
    }

    const outcome = await withDbRetry(() =>
      db.transaction(async (tx) => {
        const existingRes = await tx
          .select()
          .from(reservations)
          .where(
            and(
              eq(reservations.offerId, offerId),
              eq(reservations.passengerId, authUser.id),
              eq(reservations.status, 'confirmed')
            )
          )
          .limit(1);

        if (existingRes.length === 0) {
          return { kind: 'not_found' as const };
        }

        const resRow = existingRes[0];
        const offerRows = await tx
          .select()
          .from(offers)
          .where(eq(offers.id, offerId))
          .limit(1);

        await tx
          .update(reservations)
          .set({ status: 'cancelled' })
          .where(eq(reservations.id, resRow.id));

        if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
          return { kind: 'cancelled_no_offer' as const };
        }

        const offer = offerRows[0];
        const nextSeats = Math.min(6, offer.seats + resRow.seatsReserved);
        const isStillFuture = offer.departureTime.getTime() > Date.now();
        const nextStatus =
          offer.status === 'full' && isStillFuture ? 'open' : offer.status;

        await tx
          .update(offers)
          .set({ seats: nextSeats, status: nextStatus })
          .where(eq(offers.id, offerId));

        return {
          kind: 'cancelled' as const,
          seatsRemaining: nextSeats,
          offerStatus: nextStatus,
        };
      })
    );

    if (outcome.kind === 'not_found') {
      return NextResponse.json(
        { error: 'Reservation not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      reserved: false,
      cancelled: true,
      seatsRemaining:
        outcome.kind === 'cancelled' ? outcome.seatsRemaining : undefined,
      offerStatus:
        outcome.kind === 'cancelled' ? outcome.offerStatus : undefined,
    });
  } catch (error) {
    console.error('DELETE /api/offers/[id]/reserve error:', error);
    return NextResponse.json(
      { error: 'Unable to cancel reservation.' },
      { status: 500 }
    );
  }
}
