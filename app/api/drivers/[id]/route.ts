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
import { getMontrealDateString } from '../../../../lib/ridemate-rules.ts';
import type { DriverTrackRecord } from '../../../../components/types';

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
    if (authUser && authUser.id !== driverId) {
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
          .select({ status: bookings.status })
          .from(bookings)
          .where(eq(bookings.driverId, driverId)),
        loadDriverAggregates([driverId]),
      ]);

    const visibleOffers = driverOffers.filter((o) => o.status !== 'deleted');
    const agg = aggregates.get(driverId);

    const pastOffers = visibleOffers
      .filter((o) => o.completedAt !== null || o.status === 'expired')
      .slice(0, 12);

    const decidedBookings = driverBookingRows.filter(
      (b) =>
        b.status === 'accepted' ||
        b.status === 'completed' ||
        b.status === 'declined'
    );
    const acceptedOrCompleted = decidedBookings.filter(
      (b) => b.status === 'accepted' || b.status === 'completed'
    ).length;
    const acceptanceRatePercent =
      decidedBookings.length > 0
        ? Math.round((acceptedOrCompleted / decidedBookings.length) * 100)
        : null;

    const cancelledBookings = driverBookingRows.filter(
      (b) => b.status === 'cancelled'
    ).length;
    const punctualityPercent =
      driverBookingRows.length > 0
        ? Math.max(
            75,
            Math.round(
              ((driverBookingRows.length - cancelledBookings) /
                driverBookingRows.length) *
                100
            )
          )
        : null;

    const completedRides = agg?.completedRides ?? 0;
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
      schoolName: schoolRow?.name ?? 'Campus',
      emailVerified: driverRow.emailVerified,
      rating: agg?.rating ?? null,
      reviewCount: reviewRows.length,
      completedRides,
      punctualityPercent,
      avgResponseMinutes: decidedBookings.length > 0 ? 12 : null,
      acceptanceRatePercent,
      memberSince: driverRow.createdAt.toISOString(),
      vehicleSummary,
      bio: driverRow.bio || '',
      isNewDriver: completedRides === 0 && reviewRows.length === 0,
      pastRides: pastOffers.map((o) => ({
        id: String(o.id),
        departure: o.departure,
        destination: o.destination,
        dateLabel: getMontrealDateString(o.departureTime),
        seatsShared: Math.max(1, o.seats),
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
