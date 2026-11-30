import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../src/db/index.ts';
import { offers } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import {
  listPublicOffers,
  listUserOwnOffers,
} from '../../../src/db/repository.ts';
import {
  findMatchingSpotCoords,
  sanitizeRidePreferences,
  validateOfferInput,
  validatePhotoDataUrl,
} from '../../../lib/ridemate-rules.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    const { searchParams } = new URL(req.url);
    const mine = searchParams.get('mine') === '1';

    if (mine) {
      if (!authUser) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      const myOffers = await listUserOwnOffers(authUser.id);
      return NextResponse.json({ offers: myOffers });
    }

    const departure = searchParams.get('departure') ?? undefined;
    const destination = searchParams.get('destination') ?? undefined;
    const date = searchParams.get('date') ?? undefined;

    const results = await listPublicOffers({
      viewerId: authUser?.id ?? null,
      departure,
      destination,
      date,
    });

    return NextResponse.json({ offers: results });
  } catch (error) {
    console.error('GET /api/offers error:', error);
    return NextResponse.json(
      { error: 'Unable to load offers.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const departure =
      typeof body.departure === 'string' ? body.departure.trim() : '';
    const destination =
      typeof body.destination === 'string' ? body.destination.trim() : '';
    const departureTime =
      typeof body.departureTime === 'string' ? body.departureTime : '';
    const seats = Number(body.seats);
    const description =
      typeof body.description === 'string' ? body.description.trim() : '';
    const vehicleModel =
      typeof body.vehicleModel === 'string'
        ? body.vehicleModel.trim().slice(0, 80)
        : '';
    const vehicleColor =
      typeof body.vehicleColor === 'string'
        ? body.vehicleColor.trim().slice(0, 40)
        : '';
    const ridePreferences = sanitizeRidePreferences(body.ridePreferences);
    const photoCheck = validatePhotoDataUrl(body.photoUrl);

    if (!photoCheck.valid) {
      return NextResponse.json(
        { error: 'Invalid photo format or size (max 400KB JPEG/PNG/WebP).' },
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

    const departureLat =
      typeof body.departureLat === 'number'
        ? body.departureLat
        : fallbackDep?.lat ?? null;
    const departureLng =
      typeof body.departureLng === 'number'
        ? body.departureLng
        : fallbackDep?.lng ?? null;
    const destinationLat =
      typeof body.destinationLat === 'number'
        ? body.destinationLat
        : fallbackDest?.lat ?? null;
    const destinationLng =
      typeof body.destinationLng === 'number'
        ? body.destinationLng
        : fallbackDest?.lng ?? null;

    const [created] = await db
      .insert(offers)
      .values({
        authorId: authUser.id,
        departure,
        destination,
        departureLat,
        departureLng,
        destinationLat,
        destinationLng,
        departureTime: new Date(departureTime),
        seats,
        description,
        vehicleModel,
        vehicleColor,
        photoUrl: photoCheck.sanitized,
        ridePreferences,
        status: 'open',
      })
      .returning();

    return NextResponse.json(
      {
        offer: {
          ...created,
          ridePreferences: created.ridePreferences
            ? created.ridePreferences.split(',').filter(Boolean)
            : [],
          departureTime: created.departureTime.toISOString(),
          createdAt: created.createdAt.toISOString(),
          author: {
            id: authUser.id,
            firstName: authUser.firstName,
            schoolName: authUser.schoolName ?? 'Campus',
            emailVerified: authUser.emailVerified,
          },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/offers error:', error);
    return NextResponse.json(
      { error: 'Unable to publish offer.' },
      { status: 500 }
    );
  }
}
