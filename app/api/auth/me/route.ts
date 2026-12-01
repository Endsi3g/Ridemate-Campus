import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import {
  blocks,
  bookings,
  corridorAlerts,
  favorites,
  nurturingLeads,
  offers,
  schools,
  users,
} from '../../../../src/db/schema.ts';
import {
  clearSessionCookie,
  resolveAuthFromRequest,
} from '../../../../src/lib/auth-server.ts';
import { listAllSchools } from '../../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../../src/lib/api-utils.ts';
import {
  normalizeEmail,
  sanitizeRidePreferences,
  validatePhotoDataUrl,
} from '../../../../lib/ridemate-rules.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const UpdateProfileSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  schoolId: z.number().int().positive().nullable().optional(),
  commuteRole: z.enum(['driver', 'passenger', 'both']).optional(),
  nurturingOptIn: z.boolean().optional(),
  vehicleModel: z.string().trim().max(80).optional(),
  vehicleColor: z.string().trim().max(40).optional(),
  defaultSeats: z.number().int().min(1).max(6).optional(),
  preferredAmenities: z.array(z.string().max(40)).max(12).optional(),
  bio: z.string().trim().max(400).optional(),
  avatarUrl: z.string().max(600_000).nullable().optional(),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const [schoolsList, blockedRows] = await Promise.all([
      listAllSchools(),
      db
        .select({
          blockId: blocks.id,
          blockedId: blocks.blockedId,
          firstName: users.firstName,
          schoolName: schools.name,
        })
        .from(blocks)
        .innerJoin(users, eq(blocks.blockedId, users.id))
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(eq(blocks.authorId, authUser.id)),
    ]);

    return NextResponse.json({
      user: authUser,
      schools: schoolsList,
      blockedUsers: blockedRows.map((b) => ({
        id: b.blockedId,
        firstName: b.firstName,
        schoolName: b.schoolName ?? 'Campus',
      })),
    });
  } catch (error) {
    logger.error('GET /api/auth/me error', { requestId, error });
    return apiError('profile_load_failed', 500, {
      message: 'Unable to load profile.',
      requestId,
    });
  }
}

export async function PATCH(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const parsed = await parseJsonBody(req, UpdateProfileSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    let schoolId = authUser.schoolId;
    if (body.schoolId !== undefined) {
      if (body.schoolId === null) {
        schoolId = null;
      } else {
        const schoolExists = await db
          .select({ id: schools.id })
          .from(schools)
          .where(eq(schools.id, body.schoolId))
          .limit(1);
        if (schoolExists.length === 0) {
          return apiError('invalid_school', 400, {
            message: 'Selected campus does not exist.',
            requestId,
          });
        }
        schoolId = body.schoolId;
      }
    }

    let avatarUrl = authUser.avatarUrl;
    if (body.avatarUrl !== undefined) {
      if (body.avatarUrl === null || body.avatarUrl === '') {
        avatarUrl = null;
      } else {
        const photoCheck = validatePhotoDataUrl(body.avatarUrl);
        if (!photoCheck.valid) {
          return apiError('invalid_avatar', 400, {
            message: 'Invalid avatar format or size.',
            requestId,
          });
        }
        avatarUrl = photoCheck.sanitized;
      }
    }

    const preferredAmenitiesCsv =
      body.preferredAmenities !== undefined
        ? sanitizeRidePreferences(body.preferredAmenities)
        : authUser.preferredAmenities.join(',');

    const [updated] = await db
      .update(users)
      .set({
        firstName: body.firstName ?? authUser.firstName,
        schoolId,
        commuteRole: body.commuteRole ?? authUser.commuteRole,
        nurturingOptIn: body.nurturingOptIn ?? authUser.nurturingOptIn,
        vehicleModel: body.vehicleModel ?? authUser.vehicleModel,
        vehicleColor: body.vehicleColor ?? authUser.vehicleColor,
        defaultSeats: body.defaultSeats ?? authUser.defaultSeats,
        preferredAmenities: preferredAmenitiesCsv,
        bio: body.bio ?? authUser.bio,
        avatarUrl,
        updatedAt: new Date(),
      })
      .where(eq(users.id, authUser.id))
      .returning();

    const schoolRow = updated.schoolId
      ? (
          await db
            .select()
            .from(schools)
            .where(eq(schools.id, updated.schoolId))
            .limit(1)
        )[0]
      : null;

    return NextResponse.json({
      user: {
        ...authUser,
        firstName: updated.firstName,
        schoolId: updated.schoolId,
        schoolName: schoolRow?.name ?? null,
        commuteRole:
          (updated.commuteRole as 'driver' | 'passenger' | 'both') || 'both',
        nurturingOptIn: updated.nurturingOptIn,
        vehicleModel: updated.vehicleModel || '',
        vehicleColor: updated.vehicleColor || '',
        defaultSeats: updated.defaultSeats ?? 3,
        preferredAmenities: updated.preferredAmenities
          ? updated.preferredAmenities.split(',').filter(Boolean)
          : [],
        bio: updated.bio || '',
        avatarUrl: updated.avatarUrl ?? null,
      },
    });
  } catch (error) {
    logger.error('PATCH /api/auth/me error', { requestId, error });
    return apiError('profile_update_failed', 500, {
      message: 'Unable to update profile.',
      requestId,
    });
  }
}

export async function DELETE(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    // Quebec Law 25 transactional erasure: restore seats on accepted bookings,
    // revoke active tokens via tokenVersion bump, purge personal records & anonymize user.
    await db.transaction(async (tx) => {
      const activePassengerBookings = await tx
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.passengerId, authUser.id),
            inArray(bookings.status, ['pending', 'accepted'])
          )
        );

      for (const b of activePassengerBookings) {
        if (b.status === 'accepted') {
          await tx
            .update(offers)
            .set({
              seats: sql`LEAST(6, ${offers.seats} + ${b.seatsRequested})`,
              status: 'open',
              updatedAt: new Date(),
            })
            .where(eq(offers.id, b.offerId));
        }
      }

      await tx
        .update(bookings)
        .set({
          status: 'cancelled',
          cancellationKind: 'early',
          updatedAt: new Date(),
        })
        .where(
          and(
            or(
              eq(bookings.passengerId, authUser.id),
              eq(bookings.driverId, authUser.id)
            ),
            inArray(bookings.status, ['pending', 'accepted'])
          )
        );

      await tx
        .update(offers)
        .set({ status: 'deleted', updatedAt: new Date() })
        .where(eq(offers.authorId, authUser.id));

      await tx.delete(favorites).where(eq(favorites.userId, authUser.id));
      await tx
        .delete(corridorAlerts)
        .where(eq(corridorAlerts.userId, authUser.id));
      await tx
        .delete(blocks)
        .where(
          or(eq(blocks.authorId, authUser.id), eq(blocks.blockedId, authUser.id))
        );
      await tx
        .delete(nurturingLeads)
        .where(eq(nurturingLeads.email, normalizeEmail(authUser.schoolEmail)));

      await tx
        .update(users)
        .set({
          firstName: 'Compte supprimé',
          schoolEmail: `deleted-${authUser.id}@deleted.invalid`,
          avatarUrl: null,
          vehicleModel: '',
          vehicleColor: '',
          preferredAmenities: '',
          bio: '',
          emailVerified: false,
          nurturingOptIn: false,
          verificationCode: null,
          verificationExpiresAt: null,
          verificationAttempts: 0,
          tokenVersion: sql`${users.tokenVersion} + 1`,
          deletedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, authUser.id));
    });

    const res = NextResponse.json({ deleted: true });
    clearSessionCookie(res);
    return res;
  } catch (error) {
    logger.error('DELETE /api/auth/me error', { requestId, error });
    return apiError('account_delete_failed', 500, {
      message: 'Unable to delete account.',
      requestId,
    });
  }
}
