import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../../src/db/index.ts';
import {
  bookings,
  driverLedgerEntries,
  driverMutationReceipts,
  messages,
  offers,
} from '../../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../../src/lib/auth-server.ts';
import {
  getSerializedOfferById,
  serializeBookingRow,
} from '../../../../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../../../src/lib/api-utils.ts';
import {
  canTransitionTripPhase,
  computeCo2SavedKg,
  computeDynamicSaaqShare,
  computeHaversineKm,
} from '../../../../../../lib/ridemate-rules.ts';
import { logger } from '../../../../../../src/lib/logger.ts';
import type {
  CostShareMode,
  DriverFuelLedgerEntry,
  TripPhase,
  VehiclePowertrain,
} from '../../../../../../components/types';

export const dynamic = 'force-dynamic';

const TripPhaseSchema = z.object({
  nextPhase: z.enum([
    'scheduled',
    'boarding',
    'in_progress',
    'arrived',
    'completed',
  ]),
  delayMinutes: z.number().int().min(0).max(120).optional(),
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

    const parsed = await parseJsonBody(req, TripPhaseSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    // Idempotent offline replay check
    if (body.clientMutationId) {
      const existingReceipt = await db
        .select({ id: driverMutationReceipts.id })
        .from(driverMutationReceipts)
        .where(
          eq(driverMutationReceipts.clientMutationId, body.clientMutationId)
        )
        .limit(1);
      if (existingReceipt.length > 0) {
        const [offer, offerBookingRows] = await Promise.all([
          getSerializedOfferById(offerId, authUser.id),
          db.select().from(bookings).where(eq(bookings.offerId, offerId)),
        ]);
        const serializedBookings = await Promise.all(
          offerBookingRows.map(serializeBookingRow)
        );
        return NextResponse.json({
          offer,
          bookings: serializedBookings,
          ledgerEntry: null,
        });
      }
    }

    const offerRows = await db
      .select()
      .from(offers)
      .where(eq(offers.id, offerId))
      .limit(1);
    if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
      return apiError('offer_not_found', 404, { requestId });
    }
    const offerRow = offerRows[0];
    if (offerRow.authorId !== authUser.id) {
      return apiError('forbidden', 403, { requestId });
    }

    const currentPhase = (offerRow.tripPhase as TripPhase) || 'scheduled';
    if (!canTransitionTripPhase(currentPhase, body.nextPhase)) {
      return apiError('invalid_trip_phase_transition', 409, {
        message: `Cannot transition trip phase from ${currentPhase} to ${body.nextPhase}.`,
        requestId,
      });
    }

    const now = new Date();
    let ledgerEntry: DriverFuelLedgerEntry | null = null;

    await db.transaction(async (tx) => {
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

      const nextOfferPatch: Partial<typeof offers.$inferInsert> = {
        tripPhase: body.nextPhase,
        updatedAt: now,
      };
      if (typeof body.delayMinutes === 'number') {
        nextOfferPatch.delayMinutes = body.delayMinutes;
      }
      if (body.nextPhase === 'boarding' && !offerRow.driverArrivedAt) {
        nextOfferPatch.driverArrivedAt = now;
      }
      if (body.nextPhase === 'in_progress' && !offerRow.startedAt) {
        nextOfferPatch.startedAt = now;
      }
      if (body.nextPhase === 'completed') {
        nextOfferPatch.status = 'expired';
        nextOfferPatch.completedAt = now;
      }

      await tx.update(offers).set(nextOfferPatch).where(eq(offers.id, offerId));

      const acceptedBookings = await tx
        .select()
        .from(bookings)
        .where(
          and(eq(bookings.offerId, offerId), eq(bookings.status, 'accepted'))
        );

      const eventForPhase =
        body.nextPhase === 'boarding'
          ? ('driver_arrived' as const)
          : body.nextPhase === 'in_progress'
            ? ('trip_started' as const)
            : body.nextPhase === 'completed'
              ? ('ride_completed' as const)
              : null;

      for (const b of acceptedBookings) {
        if (body.nextPhase === 'completed') {
          await tx
            .update(bookings)
            .set({
              status: 'completed',
              boardingStatus:
                b.boardingStatus === 'no_show' ? 'no_show' : 'onboard',
              updatedAt: now,
            })
            .where(eq(bookings.id, b.id));
        }
        if (eventForPhase) {
          await tx.insert(messages).values({
            conversationId: b.conversationId,
            senderId: authUser.id,
            body: `Phase du trajet : ${body.nextPhase}`,
            messageType: 'system_booking',
            systemMeta: {
              event: eventForPhase,
              bookingId: b.id,
              seatsRequested: b.seatsRequested,
              actorName: authUser.firstName,
            },
          });
        }
      }

      if (body.nextPhase === 'completed') {
        await tx
          .update(bookings)
          .set({ status: 'expired', updatedAt: now })
          .where(
            and(eq(bookings.offerId, offerId), eq(bookings.status, 'pending'))
          );

        const onboardSeats = acceptedBookings
          .filter((b) => b.boardingStatus !== 'no_show')
          .reduce((sum, b) => sum + b.seatsRequested, 0);
        const distanceKm =
          typeof offerRow.estimatedKm === 'number' && offerRow.estimatedKm > 0
            ? offerRow.estimatedKm
            : typeof offerRow.departureLat === 'number' &&
                typeof offerRow.departureLng === 'number' &&
                typeof offerRow.destinationLat === 'number' &&
                typeof offerRow.destinationLng === 'number'
              ? Math.max(
                  2,
                  Math.round(
                    computeHaversineKm(
                      { lat: offerRow.departureLat, lng: offerRow.departureLng },
                      {
                        lat: offerRow.destinationLat,
                        lng: offerRow.destinationLng,
                      }
                    ) * 1.25
                  )
                )
              : 15;

        const powertrain = authUser.vehiclePowertrain as VehiclePowertrain;
        const costShareMode: CostShareMode = 'free';
        const saaq = computeDynamicSaaqShare({
          distanceKm,
          actualOccupants: Math.max(2, onboardSeats + 1),
          powertrain,
          costShareMode,
        });
        const co2SavedKg = computeCo2SavedKg(distanceKm, onboardSeats);

        const [insertedLedger] = await tx
          .insert(driverLedgerEntries)
          .values({
            driverId: authUser.id,
            offerId,
            corridor: `${offerRow.departure} → ${offerRow.destination}`,
            departureIso: offerRow.departureTime,
            completedAt: now,
            distanceKm,
            seatsOffered: offerRow.initialSeats ?? Math.max(1, offerRow.seats),
            onboardPassengers: onboardSeats,
            actualOccupants: saaq.actualOccupants,
            powertrain,
            costShareMode: 'free',
            estimatedOperatingCostCad: 0,
            suggestedPerPassengerCad: 0,
            saaqCeilingPerPassengerCad: 0,
            co2SavedKg,
            settledOffApp: true,
          })
          .onConflictDoNothing()
          .returning();

        if (insertedLedger) {
          ledgerEntry = {
            id: String(insertedLedger.id),
            driverId: insertedLedger.driverId,
            offerId: insertedLedger.offerId,
            corridor: insertedLedger.corridor,
            departureIso: insertedLedger.departureIso.toISOString(),
            completedAt: insertedLedger.completedAt.toISOString(),
            distanceKm: insertedLedger.distanceKm,
            seatsOffered: insertedLedger.seatsOffered,
            onboardPassengers: insertedLedger.onboardPassengers,
            actualOccupants: insertedLedger.actualOccupants,
            powertrain: insertedLedger.powertrain as VehiclePowertrain,
            costShareMode: insertedLedger.costShareMode as CostShareMode,
            estimatedOperatingCostCad: insertedLedger.estimatedOperatingCostCad,
            suggestedPerPassengerCad: insertedLedger.suggestedPerPassengerCad,
            saaqCeilingPerPassengerCad:
              insertedLedger.saaqCeilingPerPassengerCad,
            co2SavedKg: insertedLedger.co2SavedKg,
            settledOffApp: insertedLedger.settledOffApp,
          };
        }
      }
    });

    const [offer, offerBookingRows] = await Promise.all([
      getSerializedOfferById(offerId, authUser.id),
      db.select().from(bookings).where(eq(bookings.offerId, offerId)),
    ]);
    const serializedBookings = await Promise.all(
      offerBookingRows.map(serializeBookingRow)
    );

    return NextResponse.json({
      offer,
      bookings: serializedBookings,
      ledgerEntry,
    });
  } catch (error) {
    logger.error('PATCH /api/driver/offers/[id]/trip-phase error', {
      requestId,
      error,
    });
    return apiError('trip_phase_update_failed', 500, { requestId });
  }
}
