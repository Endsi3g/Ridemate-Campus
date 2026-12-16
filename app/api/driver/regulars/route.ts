import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import {
  bookings,
  regularRiders,
  schools,
  users,
} from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import { getBlockedUserIdsFor } from '../../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';
import type { RegularRider } from '../../../../components/types';

export const dynamic = 'force-dynamic';

const UpsertRegularSchema = z.object({
  passengerId: z.number().int().positive(),
  autoAccept: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const rows = await db
      .select({ reg: regularRiders, passenger: users, school: schools })
      .from(regularRiders)
      .innerJoin(users, eq(regularRiders.passengerId, users.id))
      .leftJoin(schools, eq(users.schoolId, schools.id))
      .where(eq(regularRiders.driverId, authUser.id))
      .orderBy(desc(regularRiders.lastRideAt));

    const regulars: RegularRider[] = rows.map(({ reg, passenger, school }) => ({
      id: String(reg.id),
      driverId: reg.driverId,
      passengerId: reg.passengerId,
      passengerName: passenger.firstName,
      passengerSchool:
        passenger.showSchoolOnProfile !== false
          ? school?.name ?? 'Campus'
          : 'Campus',
      ridesTogether: reg.ridesTogether,
      autoAccept: reg.autoAccept,
      lastRideAt: reg.lastRideAt.toISOString(),
      createdAt: reg.createdAt.toISOString(),
    }));

    return NextResponse.json({ regulars });
  } catch (error) {
    logger.error('GET /api/driver/regulars error', { requestId, error });
    return apiError('regulars_load_failed', 500, { requestId });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const parsed = await parseJsonBody(req, UpsertRegularSchema);
    if (!parsed.ok) return parsed.response;
    const { passengerId, autoAccept } = parsed.data;

    if (passengerId === authUser.id) {
      return apiError('invalid_passenger_id', 400, { requestId });
    }

    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    if (blockedSet.has(passengerId)) {
      return apiError('user_blocked', 403, { requestId });
    }

    const priorBooking = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          eq(bookings.driverId, authUser.id),
          eq(bookings.passengerId, passengerId)
        )
      )
      .limit(1);
    if (priorBooking.length === 0 && authUser.role !== 'admin') {
      return apiError('no_shared_ride_history', 403, { requestId });
    }

    const passengerRows = await db
      .select({ user: users, school: schools })
      .from(users)
      .leftJoin(schools, eq(users.schoolId, schools.id))
      .where(eq(users.id, passengerId))
      .limit(1);
    if (passengerRows.length === 0 || passengerRows[0].user.deletedAt) {
      return apiError('passenger_not_found', 404, { requestId });
    }

    const [saved] = await db
      .insert(regularRiders)
      .values({
        driverId: authUser.id,
        passengerId,
        ridesTogether: 1,
        autoAccept: Boolean(autoAccept),
        lastRideAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [regularRiders.driverId, regularRiders.passengerId],
        set: {
          ...(autoAccept !== undefined ? { autoAccept } : {}),
          lastRideAt: new Date(),
        },
      })
      .returning();

    const regular: RegularRider = {
      id: String(saved.id),
      driverId: saved.driverId,
      passengerId: saved.passengerId,
      passengerName: passengerRows[0].user.firstName,
      passengerSchool:
        passengerRows[0].user.showSchoolOnProfile !== false
          ? passengerRows[0].school?.name ?? 'Campus'
          : 'Campus',
      ridesTogether: saved.ridesTogether,
      autoAccept: saved.autoAccept,
      lastRideAt: saved.lastRideAt.toISOString(),
      createdAt: saved.createdAt.toISOString(),
    };

    return NextResponse.json({ regular });
  } catch (error) {
    logger.error('POST /api/driver/regulars error', { requestId, error });
    return apiError('regular_upsert_failed', 500, { requestId });
  }
}

export async function DELETE(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const passengerId = parsePositiveIntId(
      req.nextUrl.searchParams.get('passengerId') ?? ''
    );
    if (!passengerId) {
      return apiError('invalid_passenger_id', 400, { requestId });
    }
    await db
      .delete(regularRiders)
      .where(
        and(
          eq(regularRiders.driverId, authUser.id),
          eq(regularRiders.passengerId, passengerId)
        )
      );
    return NextResponse.json({ removed: true });
  } catch (error) {
    logger.error('DELETE /api/driver/regulars error', { requestId, error });
    return apiError('regular_delete_failed', 500, { requestId });
  }
}
