import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import { schools, users } from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';
import { computeDriverReadiness } from '../../../../lib/ridemate-rules.ts';
import type {
  FavoriteCorridor,
  TrunkCapacity,
  UserProfile,
  VehicleBodyType,
  VehiclePowertrain,
} from '../../../../components/types';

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

const DriverReadinessSchema = z.object({
  commuteRole: z.enum(['driver', 'passenger', 'both']).optional(),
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
});

export async function PATCH(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const parsed = await parseJsonBody(req, DriverReadinessSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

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

    const [updated] = await db
      .update(users)
      .set({
        commuteRole: body.commuteRole ?? authUser.commuteRole,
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
        updatedAt: new Date(),
      })
      .where(eq(users.id, authUser.id))
      .returning();

    const schoolRow = updated.schoolId
      ? (
          await db
            .select({ name: schools.name })
            .from(schools)
            .where(eq(schools.id, updated.schoolId))
            .limit(1)
        )[0]
      : null;

    const user: UserProfile = {
      ...authUser,
      schoolName: schoolRow?.name ?? authUser.schoolName,
      commuteRole:
        (updated.commuteRole as UserProfile['commuteRole']) || 'both',
      vehicleModel: updated.vehicleModel || '',
      vehicleColor: updated.vehicleColor || '',
      vehicleBodyType:
        (updated.vehicleBodyType as VehicleBodyType) || 'sedan',
      vehiclePowertrain:
        (updated.vehiclePowertrain as VehiclePowertrain) || 'gas',
      fuelLPer100Km: updated.fuelLPer100Km,
      winterTiresEquipped: updated.winterTiresEquipped,
      trunkCapacity: (updated.trunkCapacity as TrunkCapacity) || 'medium',
      licensePlate: updated.licensePlate || '',
      revealFullPlateAtPickup: updated.revealFullPlateAtPickup,
      driverAttestationAcceptedAt: updated.driverAttestationAcceptedAt
        ? updated.driverAttestationAcceptedAt.toISOString()
        : null,
      favoriteCorridors: (updated.favoriteCorridors ??
        []) as FavoriteCorridor[],
      defaultSeats: updated.defaultSeats,
    };

    const readiness = computeDriverReadiness(user);
    return NextResponse.json({ user, readiness });
  } catch (error) {
    logger.error('PATCH /api/driver/readiness error', { requestId, error });
    return apiError('driver_readiness_update_failed', 500, {
      message: 'Unable to update driver readiness.',
      requestId,
    });
  }
}
