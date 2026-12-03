import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, withDbRetry } from '../../../../src/db/index.ts';
import { offers, schools, users } from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import { getBlockedUserIdsFor } from '../../../../src/db/repository.ts';
import {
  computeEffectiveOfferStatus,
  findMatchingSpotCoords,
  OfferStatus,
  sanitizePublicUser,
  sanitizeRidePreferences,
  validateOfferInput,
  validatePhotoDataUrl,
} from '../../../../lib/ridemate-rules.ts';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    const { id } = await context.params;
    const offerId = Number(id);
    if (!Number.isInteger(offerId) || offerId <= 0) {
      return NextResponse.json({ error: 'Invalid offer ID' }, { status: 400 });
    }

    const rows = await withDbRetry(() =>
      db
        .select({ offer: offers, author: users, school: schools })
        .from(offers)
        .innerJoin(users, eq(offers.authorId, users.id))
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(eq(offers.id, offerId))
        .limit(1)
    );

    if (
      rows.length === 0 ||
      rows[0].offer.status === 'deleted' ||
      rows[0].author.deletedAt
    ) {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }

    if (authUser) {
      const blockedSet = await getBlockedUserIdsFor(authUser.id);
      if (blockedSet.has(rows[0].offer.authorId)) {
        return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
      }
    }

    const { offer, author, school } = rows[0];
    const effectiveStatus = computeEffectiveOfferStatus(
      offer.status as OfferStatus,
      offer.departureTime
    );

    return NextResponse.json({
      offer: {
        id: offer.id,
        authorId: offer.authorId,
        departure: offer.departure,
        destination: offer.destination,
        departureLat: offer.departureLat,
        departureLng: offer.departureLng,
        destinationLat: offer.destinationLat,
        destinationLng: offer.destinationLng,
        departureTime: offer.departureTime.toISOString(),
        seats: offer.seats,
        description: offer.description,
        vehicleModel: offer.vehicleModel || 'Véhicule personnel',
        vehicleColor: offer.vehicleColor || '',
        photoUrl: offer.photoUrl ?? null,
        ridePreferences: offer.ridePreferences
          ? offer.ridePreferences.split(',').filter(Boolean)
          : [],
        status: effectiveStatus,
        createdAt: offer.createdAt.toISOString(),
        author: sanitizePublicUser({
          id: author.id,
          firstName: author.firstName,
          schoolName:
            author.showSchoolOnProfile === false
              ? 'CSSDA Vérifié'
              : school?.name ?? 'Campus',
          emailVerified: author.emailVerified,
        }),
      },
    });
  } catch (error) {
    console.error('GET /api/offers/[id] error:', error);
    return NextResponse.json(
      { error: 'Unable to load offer.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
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

    const existingRows = await withDbRetry(() =>
      db.select().from(offers).where(eq(offers.id, offerId)).limit(1)
    );

    if (existingRows.length === 0 || existingRows[0].status === 'deleted') {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }

    const existing = existingRows[0];
    if (existing.authorId !== authUser.id && authUser.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();

    // Quick status toggle (open <-> full)
    if (
      body.status &&
      (body.status === 'open' || body.status === 'full') &&
      body.departure === undefined &&
      body.seats === undefined
    ) {
      if (
        body.status === 'open' &&
        computeEffectiveOfferStatus('open', existing.departureTime) === 'expired'
      ) {
        return NextResponse.json(
          { error: 'Cannot reopen an expired offer.' },
          { status: 400 }
        );
      }
      const [updated] = await withDbRetry(() =>
        db
          .update(offers)
          .set({ status: body.status })
          .where(eq(offers.id, offerId))
          .returning()
      );
      return NextResponse.json({
        offer: {
          ...updated,
          ridePreferences: updated.ridePreferences
            ? updated.ridePreferences.split(',').filter(Boolean)
            : [],
          departureTime: updated.departureTime.toISOString(),
          createdAt: updated.createdAt.toISOString(),
        },
      });
    }

    const departure =
      typeof body.departure === 'string'
        ? body.departure.trim()
        : existing.departure;
    const destination =
      typeof body.destination === 'string'
        ? body.destination.trim()
        : existing.destination;
    const departureTime =
      typeof body.departureTime === 'string'
        ? body.departureTime
        : existing.departureTime.toISOString();
    const seats =
      body.seats !== undefined ? Number(body.seats) : existing.seats;
    const description =
      typeof body.description === 'string'
        ? body.description.trim()
        : existing.description;
    const vehicleModel =
      typeof body.vehicleModel === 'string'
        ? body.vehicleModel.trim().slice(0, 80)
        : existing.vehicleModel;
    const vehicleColor =
      typeof body.vehicleColor === 'string'
        ? body.vehicleColor.trim().slice(0, 40)
        : existing.vehicleColor;
    const ridePreferences =
      body.ridePreferences !== undefined
        ? sanitizeRidePreferences(body.ridePreferences)
        : existing.ridePreferences;
    const photoCheck =
      body.photoUrl !== undefined
        ? validatePhotoDataUrl(body.photoUrl)
        : { valid: true, sanitized: existing.photoUrl };

    if (!photoCheck.valid) {
      return NextResponse.json(
        { error: 'Invalid photo format or size.' },
        { status: 400 }
      );
    }

    const validation = validateOfferInput({
      departure,
      destination,
      departureTime,
      seats,
      description,
    });
    if (!validation.valid) {
      return NextResponse.json(
        { error: 'Validation failed', errors: validation.errors },
        { status: 400 }
      );
    }

    const fallbackDep = findMatchingSpotCoords(departure);
    const fallbackDest = findMatchingSpotCoords(destination);

    const [updated] = await withDbRetry(() =>
      db
        .update(offers)
        .set({
          departure,
          destination,
          departureLat:
            typeof body.departureLat === 'number'
              ? body.departureLat
              : fallbackDep?.lat ?? existing.departureLat,
          departureLng:
            typeof body.departureLng === 'number'
              ? body.departureLng
              : fallbackDep?.lng ?? existing.departureLng,
          destinationLat:
            typeof body.destinationLat === 'number'
              ? body.destinationLat
              : fallbackDest?.lat ?? existing.destinationLat,
          destinationLng:
            typeof body.destinationLng === 'number'
              ? body.destinationLng
              : fallbackDest?.lng ?? existing.destinationLng,
          departureTime: new Date(departureTime),
          seats,
          description,
          vehicleModel,
          vehicleColor,
          photoUrl: photoCheck.sanitized,
          ridePreferences,
          status:
            body.status === 'open' || body.status === 'full'
              ? body.status
              : existing.status,
        })
        .where(eq(offers.id, offerId))
        .returning()
    );

    return NextResponse.json({
      offer: {
        ...updated,
        ridePreferences: updated.ridePreferences
          ? updated.ridePreferences.split(',').filter(Boolean)
          : [],
        departureTime: updated.departureTime.toISOString(),
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('PATCH /api/offers/[id] error:', error);
    return NextResponse.json(
      { error: 'Unable to update offer.' },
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

    const existingRows = await withDbRetry(() =>
      db.select().from(offers).where(eq(offers.id, offerId)).limit(1)
    );

    if (existingRows.length === 0 || existingRows[0].status === 'deleted') {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }

    if (existingRows[0].authorId !== authUser.id && authUser.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await withDbRetry(() =>
      db
        .update(offers)
        .set({ status: 'deleted' })
        .where(eq(offers.id, offerId))
    );

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/offers/[id] error:', error);
    return NextResponse.json(
      { error: 'Unable to delete offer.' },
      { status: 500 }
    );
  }
}
