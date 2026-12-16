import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import { offers } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import {
  getSerializedOfferById,
  listPublicOffers,
  listUserOwnOffers,
  paginateByCursor,
} from '../../../src/db/repository.ts';
import {
  computeHaversineKm,
  sanitizeRidePreferences,
  validateOfferInput,
  validatePhotoDataUrl,
} from '../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  syncNonSmokingPreferences,
} from '../../../src/lib/api-utils.ts';
import { logger } from '../../../src/lib/logger.ts';
import { resolveRouteCoords } from '../../../src/lib/routing-service.ts';
import type { RideOffer } from '../../../components/types';

export const dynamic = 'force-dynamic';

const CreateOfferSchema = z.object({
  departure: z.string().trim().min(2).max(160),
  destination: z.string().trim().min(2).max(160),
  departureLat: z.number().min(-90).max(90).nullable().optional(),
  departureLng: z.number().min(-180).max(180).nullable().optional(),
  destinationLat: z.number().min(-90).max(90).nullable().optional(),
  destinationLng: z.number().min(-180).max(180).nullable().optional(),
  departureTime: z.string().min(8).max(60),
  seats: z.coerce.number().int().min(1).max(6),
  description: z.string().trim().max(1000).optional().default(''),
  vehicleModel: z.string().trim().max(80).optional().default(''),
  vehicleColor: z.string().trim().max(40).optional().default(''),
  photoUrl: z.string().max(600_000).nullable().optional(),
  ridePreferences: z.union([z.array(z.string()), z.string()]).optional(),
  nonSmoking: z.boolean().optional(),
  recurrenceDays: z
    .array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri']))
    .max(5)
    .optional(),
  weeksCount: z.coerce.number().int().min(1).max(4).optional().default(1),
  createReturnTrip: z.boolean().optional(),
  returnTime: z.string().max(10).optional(),
  approvalMode: z.enum(['manual', 'instant']).optional().default('manual'),
  costShareMode: z.enum(['free', 'fuel_split']).optional().default('free'),
  waitWindowMinutes: z.coerce
    .number()
    .int()
    .refine((v) => v === 5 || v === 10 || v === 15, { message: 'Invalid wait window' })
    .optional()
    .default(5),
  maxDetourMinutes: z.coerce
    .number()
    .int()
    .refine((v) => v === 0 || v === 5 || v === 10 || v === 15, { message: 'Invalid detour' })
    .optional()
    .default(5),
  campusOnly: z.boolean().optional().default(false),
  maxBackSeatTwo: z.boolean().optional().default(false),
  approvedMeetingSpots: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        label: z.string().trim().min(1).max(160),
        lat: z.number().nullable().optional(),
        lng: z.number().nullable().optional(),
      })
    )
    .max(6)
    .optional()
    .default([]),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const { searchParams } = new URL(req.url);
    const mine = searchParams.get('mine') === '1';

    if (mine) {
      const myOffers = await listUserOwnOffers(authUser.id);
      return NextResponse.json({ offers: myOffers });
    }

    const departure = searchParams.get('departure') ?? undefined;
    const destination = searchParams.get('destination') ?? undefined;
    const date = searchParams.get('date') ?? undefined;
    const sameSchoolOnly = searchParams.get('sameSchool') === '1';
    const schoolIdParam = searchParams.get('schoolId');
    const minSeatsParam = searchParams.get('minSeats');
    const cursorParam = searchParams.get('cursor');
    const limitParam = searchParams.get('limit');

    const schoolId =
      schoolIdParam && Number.isInteger(Number(schoolIdParam))
        ? Number(schoolIdParam)
        : undefined;
    const minSeats =
      minSeatsParam && Number.isInteger(Number(minSeatsParam))
        ? Number(minSeatsParam)
        : undefined;
    const cursor =
      cursorParam && Number.isInteger(Number(cursorParam))
        ? Number(cursorParam)
        : undefined;
    const limit =
      limitParam && Number.isFinite(Number(limitParam))
        ? Number(limitParam)
        : undefined;

    const results = await listPublicOffers({
      viewerId: authUser.id,
      viewerSchoolId: authUser.schoolId,
      sameSchoolOnly,
      schoolId,
      minSeats,
      nonSmoking: searchParams.get('nonSmoking') === '1',
      departure,
      destination,
      date,
    });

    const page = paginateByCursor(results, { cursor, limit: limit ?? 50 });

    return NextResponse.json({
      offers: page.items,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    });
  } catch (error) {
    logger.error('GET /api/offers error', { requestId, error });
    return apiError('offers_load_failed', 500, {
      message: 'Unable to load offers.',
      requestId,
    });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    if (
      authUser.role !== 'admin' &&
      authUser.accountApprovalStatus !== 'approved'
    ) {
      return apiError('account_approval_required', 403, {
        message:
          'Votre compte CSSDA est en attente de validation par un administrateur.',
        requestId,
      });
    }
    if (
      authUser.role !== 'admin' &&
      authUser.driverApprovalStatus !== 'approved'
    ) {
      return apiError('driver_approval_required', 403, {
        message:
          'Votre statut conducteur doit être accepté par un administrateur CSSDA avant de publier un trajet.',
        requestId,
      });
    }

    const parsed = await parseJsonBody(req, CreateOfferSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const sanitizedRaw = sanitizeRidePreferences(
      body.ridePreferences !== undefined ? body.ridePreferences : ['non_fumeur']
    );
    const { ridePreferences, nonSmoking } = syncNonSmokingPreferences(
      sanitizedRaw,
      body.nonSmoking
    );
    const photoCheck = validatePhotoDataUrl(body.photoUrl);

    if (!photoCheck.valid) {
      return apiError('invalid_photo', 400, {
        message: 'Invalid photo format or size (max 550KB JPEG/PNG/WebP).',
        requestId,
      });
    }

    const validation = validateOfferInput({
      departure: body.departure,
      destination: body.destination,
      departureTime: body.departureTime,
      seats: body.seats,
      description: body.description,
    });

    if (!validation.valid) {
      return apiError('validation_failed', 400, {
        message: 'Validation failed',
        errors: validation.errors,
        requestId,
      });
    }

    const [resolvedDep, resolvedDest] = await Promise.all([
      resolveRouteCoords(body.departure, body.departureLat, body.departureLng),
      resolveRouteCoords(body.destination, body.destinationLat, body.destinationLng),
    ]);

    const departureLat = body.departureLat ?? resolvedDep?.lat ?? null;
    const departureLng = body.departureLng ?? resolvedDep?.lng ?? null;
    const destinationLat = body.destinationLat ?? resolvedDest?.lat ?? null;
    const destinationLng = body.destinationLng ?? resolvedDest?.lng ?? null;

    const estimatedKm =
      departureLat !== null &&
      departureLng !== null &&
      destinationLat !== null &&
      destinationLng !== null
        ? Math.max(
            2,
            Math.round(
              computeHaversineKm(
                { lat: departureLat, lng: departureLng },
                { lat: destinationLat, lng: destinationLng }
              ) * 1.25
            )
          )
        : null;

    const baseDate = new Date(body.departureTime);
    const recurrenceDays = [...new Set(body.recurrenceDays ?? [])].sort();
    const weeksCount =
      recurrenceDays.length > 0 ? Math.min(4, Math.max(1, body.weeksCount ?? 1)) : 1;
    const seriesId =
      recurrenceDays.length > 0 || body.createReturnTrip
        ? `series-${crypto.randomUUID().slice(0, 8)}`
        : null;
    const driverRulesFields = {
      initialSeats: body.seats,
      approvalMode: body.approvalMode ?? 'manual',
      costShareMode: body.costShareMode ?? 'free',
      waitWindowMinutes: body.waitWindowMinutes ?? 5,
      maxDetourMinutes: body.maxDetourMinutes ?? 5,
      campusOnly: body.campusOnly ?? false,
      maxBackSeatTwo: body.maxBackSeatTwo ?? false,
      approvedMeetingSpots: (body.approvedMeetingSpots ?? []).map((s) => ({
        id: s.id,
        label: s.label,
        lat: s.lat ?? null,
        lng: s.lng ?? null,
      })),
    };

    const createdIds: number[] = [];

    await db.transaction(async (tx) => {
      const [primary] = await tx
        .insert(offers)
        .values({
          authorId: authUser.id,
          departure: body.departure,
          destination: body.destination,
          departureLat,
          departureLng,
          destinationLat,
          destinationLng,
          departureTime: baseDate,
          seats: body.seats,
          ...driverRulesFields,
          description: body.description,
          vehicleModel: body.vehicleModel,
          vehicleColor: body.vehicleColor,
          photoUrl: photoCheck.sanitized,
          ridePreferences,
          nonSmoking,
          recurrenceDays: recurrenceDays.join(','),
          seriesId,
          estimatedKm,
          status: 'open',
        })
        .returning();

      createdIds.push(primary.id);

      // Optional linked return trip
      if (body.createReturnTrip) {
        const returnDate = new Date(baseDate.getTime());
        if (body.returnTime && /^\d{2}:\d{2}$/.test(body.returnTime)) {
          const [rh, rm] = body.returnTime.split(':').map(Number);
          returnDate.setHours(rh, rm, 0, 0);
          if (returnDate.getTime() <= baseDate.getTime()) {
            returnDate.setTime(baseDate.getTime() + 4 * 60 * 60 * 1000);
          }
        } else {
          returnDate.setTime(baseDate.getTime() + 4 * 60 * 60 * 1000);
        }

        const [ret] = await tx
          .insert(offers)
          .values({
            authorId: authUser.id,
            departure: body.destination,
            destination: body.departure,
            departureLat: destinationLat,
            departureLng: destinationLng,
            destinationLat: departureLat,
            destinationLng: departureLng,
            departureTime: returnDate,
            seats: body.seats,
            ...driverRulesFields,
            description: body.description,
            vehicleModel: body.vehicleModel,
            vehicleColor: body.vehicleColor,
            photoUrl: photoCheck.sanitized,
            ridePreferences,
            nonSmoking,
            recurrenceDays: recurrenceDays.join(','),
            returnOfferId: primary.id,
            seriesId,
            estimatedKm,
            status: 'open',
          })
          .returning();

        createdIds.push(ret.id);
      }

      // Optional additional weekday occurrences across configured weeksCount (1..4 weeks)
      if (recurrenceDays.length > 0) {
        const weekdayToIso: Record<string, number> = {
          mon: 1,
          tue: 2,
          wed: 3,
          thu: 4,
          fri: 5,
          sat: 6,
          sun: 7,
        };
        const baseIsoDay = baseDate.getDay() === 0 ? 7 : baseDate.getDay();
        for (let week = 0; week < weeksCount; week++) {
          for (const targetCode of recurrenceDays) {
            const targetDay = weekdayToIso[targetCode];
            if (!targetDay) continue;
            const offsetInWeek = (targetDay - baseIsoDay + 7) % 7;
            const totalOffsetDays = week * 7 + offsetInWeek;
            if (totalOffsetDays === 0) continue;
            const nextDt = new Date(
              baseDate.getTime() + totalOffsetDays * 86_400_000
            );
            const [rec] = await tx
              .insert(offers)
              .values({
                authorId: authUser.id,
                departure: body.departure,
                destination: body.destination,
                departureLat,
                departureLng,
                destinationLat,
                destinationLng,
                departureTime: nextDt,
                seats: body.seats,
                ...driverRulesFields,
                description: body.description,
                vehicleModel: body.vehicleModel,
                vehicleColor: body.vehicleColor,
                photoUrl: photoCheck.sanitized,
                ridePreferences,
                nonSmoking,
                recurrenceDays: recurrenceDays.join(','),
                seriesId,
                estimatedKm,
                status: 'open',
              })
              .returning();
            createdIds.push(rec.id);
          }
        }
      }
    });

    const serialized: RideOffer[] = [];
    for (const id of createdIds) {
      const item = await getSerializedOfferById(id, authUser.id);
      if (item) serialized.push(item);
    }

    return NextResponse.json(
      {
        offers: serialized,
        offer: serialized[0],
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/offers error', { requestId, error });
    return apiError('offer_create_failed', 500, {
      message: 'Unable to publish offer.',
      requestId,
    });
  }
}
