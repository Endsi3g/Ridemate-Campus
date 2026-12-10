import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import {
  blocks,
  bookings,
  corridorAlerts,
  driverLedgerEntries,
  driverMutationReceipts,
  favorites,
  nurturingLeads,
  offers,
  offerWaitlist,
  passengerReviews,
  regularRiders,
  rideTemplates,
  schools,
  users,
} from '../../../../src/db/schema.ts';
import {
  clearSessionCookie,
  resolveAuthFromRequest,
} from '../../../../src/lib/auth-server.ts';
import {
  getBlockedUsersDetails,
  listAllSchools,
} from '../../../../src/db/repository.ts';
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

const FavoriteCorridorSchema = z.object({
  id: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(120),
  origin: z.string().trim().min(2).max(160),
  destination: z.string().trim().min(2).max(160),
  originLat: z.number().min(-90).max(90).nullable().optional(),
  originLng: z.number().min(-180).max(180).nullable().optional(),
  destinationLat: z.number().min(-90).max(90).nullable().optional(),
  destinationLng: z.number().min(-180).max(180).nullable().optional(),
});

const UpdateProfileSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().max(60).optional(),
  schoolId: z.number().int().positive().nullable().optional(),
  commuteRole: z.enum(['driver', 'passenger', 'both']).optional(),
  nurturingOptIn: z.boolean().optional(),
  showSchoolOnProfile: z.boolean().optional(),
  allowDirectMessages: z.boolean().optional(),
  sameSchoolOnly: z.boolean().optional(),
  hideAvatarPublicly: z.boolean().optional(),
  vehicleModel: z.string().trim().max(80).optional(),
  vehicleColor: z.string().trim().max(40).optional(),
  vehicleBodyType: z
    .enum(['compact', 'sedan', 'hatchback', 'suv', 'minivan'])
    .optional(),
  vehiclePowertrain: z.enum(['gas', 'hybrid', 'ev']).optional(),
  fuelLPer100Km: z.number().min(0).max(25).optional(),
  winterTiresEquipped: z.boolean().optional(),
  trunkCapacity: z.enum(['backpacks', 'medium', 'large']).optional(),
  licensePlate: z.string().trim().max(16).optional(),
  revealFullPlateAtPickup: z.boolean().optional(),
  driverAttestationAccepted: z.boolean().optional(),
  favoriteCorridors: z.array(FavoriteCorridorSchema).max(6).optional(),
  defaultSeats: z.number().int().min(1).max(6).optional(),
  preferredAmenities: z.array(z.string().max(40)).max(12).optional(),
  bio: z.string().trim().max(400).optional(),
  avatarUrl: z.string().max(600_000).nullable().optional(),
  bannerUrl: z.string().max(600_000).nullable().optional(),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const optional = req.nextUrl.searchParams.get('optional') === '1';
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      if (optional) {
        const schoolsList = await listAllSchools().catch(() => []);
        return NextResponse.json({
          authenticated: false,
          user: null,
          schools: schoolsList,
          blockedUsers: [],
        });
      }
      return apiError('unauthorized', 401, { requestId });
    }
    const [schoolsList, blockedUsers] = await Promise.all([
      listAllSchools(),
      getBlockedUsersDetails(authUser.id),
    ]);

    return NextResponse.json({
      user: authUser,
      schools: schoolsList,
      blockedUsers,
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

    let bannerUrl = authUser.bannerUrl;
    if (body.bannerUrl !== undefined) {
      if (body.bannerUrl === null || body.bannerUrl === '') {
        bannerUrl = null;
      } else {
        const bannerCheck = validatePhotoDataUrl(body.bannerUrl);
        if (!bannerCheck.valid) {
          return apiError('invalid_banner', 400, {
            message: 'Invalid banner format or size.',
            requestId,
          });
        }
        bannerUrl = bannerCheck.sanitized;
      }
    }

    const preferredAmenitiesCsv =
      body.preferredAmenities !== undefined
        ? sanitizeRidePreferences(body.preferredAmenities)
        : authUser.preferredAmenities.join(',');

    const nextAttestationAt =
      body.driverAttestationAccepted === true
        ? authUser.driverAttestationAcceptedAt
          ? new Date(authUser.driverAttestationAcceptedAt)
          : new Date()
        : body.driverAttestationAccepted === false
          ? null
          : authUser.driverAttestationAcceptedAt
            ? new Date(authUser.driverAttestationAcceptedAt)
            : null;

    const nextCommuteRole = body.commuteRole ?? authUser.commuteRole;
    const nextDriverApprovalStatus =
      authUser.role === 'admin'
        ? 'approved'
        : (nextCommuteRole === 'driver' || nextCommuteRole === 'both') &&
            authUser.driverApprovalStatus === 'none'
          ? 'pending'
          : authUser.driverApprovalStatus;

    const [updated] = await db
      .update(users)
      .set({
        firstName: body.firstName ?? authUser.firstName,
        lastName: body.lastName ?? authUser.lastName,
        schoolId,
        commuteRole: nextCommuteRole,
        driverApprovalStatus: nextDriverApprovalStatus,
        nurturingOptIn: body.nurturingOptIn ?? authUser.nurturingOptIn,
        showSchoolOnProfile:
          body.showSchoolOnProfile ?? authUser.showSchoolOnProfile,
        allowDirectMessages:
          body.allowDirectMessages ?? authUser.allowDirectMessages,
        sameSchoolOnly: body.sameSchoolOnly ?? authUser.sameSchoolOnly,
        hideAvatarPublicly:
          body.hideAvatarPublicly ?? authUser.hideAvatarPublicly,
        vehicleModel: body.vehicleModel ?? authUser.vehicleModel,
        vehicleColor: body.vehicleColor ?? authUser.vehicleColor,
        vehicleBodyType: body.vehicleBodyType ?? authUser.vehicleBodyType,
        vehiclePowertrain: body.vehiclePowertrain ?? authUser.vehiclePowertrain,
        fuelLPer100Km: body.fuelLPer100Km ?? authUser.fuelLPer100Km,
        winterTiresEquipped:
          body.winterTiresEquipped ?? authUser.winterTiresEquipped,
        trunkCapacity: body.trunkCapacity ?? authUser.trunkCapacity,
        licensePlate:
          body.licensePlate !== undefined
            ? body.licensePlate.toUpperCase()
            : authUser.licensePlate,
        revealFullPlateAtPickup:
          body.revealFullPlateAtPickup ?? authUser.revealFullPlateAtPickup,
        driverAttestationAcceptedAt: nextAttestationAt,
        favoriteCorridors:
          body.favoriteCorridors ?? authUser.favoriteCorridors,
        defaultSeats: body.defaultSeats ?? authUser.defaultSeats,
        preferredAmenities: preferredAmenitiesCsv,
        bio: body.bio ?? authUser.bio,
        avatarUrl,
        bannerUrl,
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
        lastName: updated.lastName || '',
        schoolId: updated.schoolId,
        schoolName: schoolRow?.name ?? null,
        commuteRole:
          (updated.commuteRole as 'driver' | 'passenger' | 'both') || 'both',
        nurturingOptIn: updated.nurturingOptIn,
        showSchoolOnProfile: updated.showSchoolOnProfile,
        allowDirectMessages: updated.allowDirectMessages,
        sameSchoolOnly: updated.sameSchoolOnly,
        hideAvatarPublicly: updated.hideAvatarPublicly,
        vehicleModel: updated.vehicleModel || '',
        vehicleColor: updated.vehicleColor || '',
        vehicleBodyType: updated.vehicleBodyType,
        vehiclePowertrain: updated.vehiclePowertrain,
        fuelLPer100Km: updated.fuelLPer100Km,
        winterTiresEquipped: updated.winterTiresEquipped,
        trunkCapacity: updated.trunkCapacity,
        licensePlate: updated.licensePlate || '',
        revealFullPlateAtPickup: updated.revealFullPlateAtPickup,
        driverAttestationAcceptedAt: updated.driverAttestationAcceptedAt
          ? updated.driverAttestationAcceptedAt.toISOString()
          : null,
        favoriteCorridors: updated.favoriteCorridors ?? [],
        defaultSeats: updated.defaultSeats ?? 3,
        preferredAmenities: updated.preferredAmenities
          ? updated.preferredAmenities.split(',').filter(Boolean)
          : [],
        bio: updated.bio || '',
        avatarUrl: updated.avatarUrl ?? null,
        bannerUrl: updated.bannerUrl ?? null,
        accountApprovalStatus:
          authUser.role === 'admin'
            ? 'approved'
            : (updated.accountApprovalStatus as typeof authUser.accountApprovalStatus),
        driverApprovalStatus:
          authUser.role === 'admin'
            ? 'approved'
            : (updated.driverApprovalStatus as typeof authUser.driverApprovalStatus),
        approvalReviewedAt: updated.approvalReviewedAt
          ? updated.approvalReviewedAt.toISOString()
          : null,
        approvalNote: updated.approvalNote || '',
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
        .delete(rideTemplates)
        .where(eq(rideTemplates.ownerId, authUser.id));
      await tx
        .delete(offerWaitlist)
        .where(eq(offerWaitlist.passengerId, authUser.id));
      await tx
        .delete(driverLedgerEntries)
        .where(eq(driverLedgerEntries.driverId, authUser.id));
      await tx
        .delete(passengerReviews)
        .where(
          or(
            eq(passengerReviews.driverId, authUser.id),
            eq(passengerReviews.passengerId, authUser.id)
          )
        );
      await tx
        .delete(regularRiders)
        .where(
          or(
            eq(regularRiders.driverId, authUser.id),
            eq(regularRiders.passengerId, authUser.id)
          )
        );
      await tx
        .delete(driverMutationReceipts)
        .where(eq(driverMutationReceipts.driverId, authUser.id));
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
          lastName: '',
          schoolEmail: `deleted-${authUser.id}@deleted.invalid`,
          avatarUrl: null,
          bannerUrl: null,
          vehicleModel: '',
          vehicleColor: '',
          licensePlate: '',
          revealFullPlateAtPickup: false,
          driverAttestationAcceptedAt: null,
          favoriteCorridors: [],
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
