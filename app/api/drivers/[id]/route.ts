import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import {
  bookings,
  driverReviews,
  offers,
  schools,
  users,
} from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import {
  getBlockedUserIdsFor,
  loadDriverAggregates,
} from '../../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parsePositiveIntId,
} from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';
import {
  computeRealDriverMetrics,
  getMontrealDateString,
  type CancellationKind,
  type OfferStatus,
} from '../../../../lib/ridemate-rules.ts';
import type {
  DriverTrackRecord,
  VehiclePowertrain,
} from '../../../../components/types';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const { id } = await context.params;
    const driverId = parsePositiveIntId(id);
    if (!driverId) {
      return apiError('invalid_driver_id', 400, { requestId });
    }

    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    if (authUser.id !== driverId) {
      const blocked = await getBlockedUserIdsFor(authUser.id);
      if (blocked.has(driverId)) {
        return apiError('driver_not_found', 404, { requestId });
      }
    }

    const driverRows = await db
      .select({ user: users, school: schools })
      .from(users)
      .leftJoin(schools, eq(users.schoolId, schools.id))
      .where(eq(users.id, driverId))
      .limit(1);

    if (driverRows.length === 0 || driverRows[0].user.deletedAt) {
      return apiError('driver_not_found', 404, { requestId });
    }

    const { user: driverRow, school: schoolRow } = driverRows[0];

    const [driverOffers, reviewRows, driverBookingRows, aggregates] =
      await Promise.all([
        db
          .select()
          .from(offers)
          .where(eq(offers.authorId, driverId))
          .orderBy(desc(offers.departureTime)),
        db
          .select()
          .from(driverReviews)
          .where(eq(driverReviews.driverId, driverId))
          .orderBy(desc(driverReviews.createdAt)),
        db
          .select({
            status: bookings.status,
            cancellationKind: bookings.cancellationKind,
            createdAt: bookings.createdAt,
            updatedAt: bookings.updatedAt,
          })
          .from(bookings)
          .where(eq(bookings.driverId, driverId)),
        loadDriverAggregates([driverId]),
      ]);

    const visibleOffers = driverOffers.filter((o) => o.status !== 'deleted');
    const agg = aggregates.get(driverId);

    const pastOffers = visibleOffers
      .filter((o) => o.completedAt !== null || o.status === 'expired')
      .slice(0, 12);

    const realMetrics = computeRealDriverMetrics({
      driverId,
      bookings: driverBookingRows.map((b) => ({
        driverId,
        status: b.status as
          | 'pending'
          | 'accepted'
          | 'declined'
          | 'cancelled'
          | 'completed'
          | 'expired',
        cancellationKind: (b.cancellationKind as CancellationKind | null) ?? null,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      })),
      offers: visibleOffers.map((o) => ({
        id: o.id,
        authorId: o.authorId,
        status: o.status as OfferStatus,
        completedAt: o.completedAt ? o.completedAt.toISOString() : null,
      })),
      reviews: reviewRows.map((r) => ({ driverId: r.driverId, rating: r.rating })),
    });

    const completedRides = agg?.completedRides ?? 0;
    const badges: DriverTrackRecord['badges'] = [];
    if (driverRow.emailVerified) badges.push('verified_campus');
    if (driverRow.winterTiresEquipped) badges.push('winter_ready');
    if (completedRides >= 10) badges.push('experienced_10');
    if (
      realMetrics.avgResponseMinutes !== null &&
      realMetrics.avgResponseMinutes <= 15
    ) {
      badges.push('fast_responder');
    }

    const vehicleModel =
      driverRow.vehicleModel || visibleOffers[0]?.vehicleModel || '';
    const vehicleColor =
      driverRow.vehicleColor || visibleOffers[0]?.vehicleColor || '';
    const vehicleSummary = [vehicleModel, vehicleColor]
      .filter(Boolean)
      .join(' · ');

    const driver: DriverTrackRecord = {
      driverId: driverRow.id,
      firstName: driverRow.firstName,
      schoolName:
        driverRow.showSchoolOnProfile !== false
          ? schoolRow?.name ?? 'Campus'
          : 'Campus',
      avatarUrl: driverRow.hideAvatarPublicly ? null : (driverRow.avatarUrl ?? null),
      bannerUrl: driverRow.bannerUrl ?? null,
      emailVerified: driverRow.emailVerified,
      rating: agg?.rating ?? null,
      reviewCount: reviewRows.length,
      completedRides,
      punctualityPercent: realMetrics.punctualityPercent,
      avgResponseMinutes: realMetrics.avgResponseMinutes,
      acceptanceRatePercent: realMetrics.acceptanceRatePercent,
      memberSince: driverRow.createdAt.toISOString(),
      vehicleSummary,
      vehiclePowertrain:
        (driverRow.vehiclePowertrain as VehiclePowertrain) || 'gas',
      winterTiresEquipped: driverRow.winterTiresEquipped ?? false,
      badges,
      bio: driverRow.bio || '',
      isNewDriver: completedRides === 0 && reviewRows.length === 0,
      pastRides: pastOffers.map((o) => ({
        id: String(o.id),
        departure: o.departure,
        destination: o.destination,
        dateLabel: getMontrealDateString(o.departureTime),
        seatsShared: Math.max(1, o.initialSeats ?? o.seats),
        vehicleModel: o.vehicleModel || vehicleModel || 'Véhicule personnel',
      })),
      reviews: reviewRows.map((r) => ({
        id: String(r.id),
        bookingId: r.bookingId,
        driverId: r.driverId,
        reviewerId: r.reviewerId,
        reviewerName: r.reviewerName,
        reviewerSchool: r.reviewerSchool,
        rating: r.rating,
        comment: r.comment,
        corridor: r.corridor,
        driverReply: r.driverReply ?? null,
        driverRepliedAt: r.driverRepliedAt
          ? r.driverRepliedAt.toISOString()
          : null,
        createdAt: r.createdAt.toISOString(),
      })),
    };

    return NextResponse.json({ driver });
  } catch (error) {
    logger.error('GET /api/drivers/[id] error', { requestId, error });
    return apiError('driver_profile_failed', 500, {
      message: 'Unable to load driver profile.',
      requestId,
    });
  }
}
