import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, gte } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import { driverLedgerEntries } from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../src/lib/api-utils.ts';
import { summarizeDriverLedger } from '../../../../lib/ridemate-rules.ts';
import { logger } from '../../../../src/lib/logger.ts';
import type {
  CostShareMode,
  DriverFuelLedgerEntry,
  VehiclePowertrain,
} from '../../../../components/types';

export const dynamic = 'force-dynamic';

const SettleSchema = z.object({
  entryId: z.string().trim().min(1),
  settledOffApp: z.boolean(),
});

function serializeLedgerRow(
  row: typeof driverLedgerEntries.$inferSelect
): DriverFuelLedgerEntry {
  return {
    id: String(row.id),
    driverId: row.driverId,
    offerId: row.offerId,
    corridor: row.corridor,
    departureIso: row.departureIso.toISOString(),
    completedAt: row.completedAt.toISOString(),
    distanceKm: row.distanceKm,
    seatsOffered: row.seatsOffered,
    onboardPassengers: row.onboardPassengers,
    actualOccupants: row.actualOccupants,
    powertrain: row.powertrain as VehiclePowertrain,
    costShareMode: row.costShareMode as CostShareMode,
    estimatedOperatingCostCad: row.estimatedOperatingCostCad,
    suggestedPerPassengerCad: row.suggestedPerPassengerCad,
    saaqCeilingPerPassengerCad: row.saaqCeilingPerPassengerCad,
    co2SavedKg: row.co2SavedKg,
    settledOffApp: row.settledOffApp,
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const rawPeriod = req.nextUrl.searchParams.get('period') ?? 'all';
    const period: 'month' | 'term' | 'all' =
      rawPeriod === 'month' || rawPeriod === 'term' ? rawPeriod : 'all';

    const cutoffMs =
      period === 'month'
        ? Date.now() - 30 * 86_400_000
        : period === 'term'
          ? Date.now() - 120 * 86_400_000
          : null;

    const rows = await db
      .select()
      .from(driverLedgerEntries)
      .where(
        cutoffMs !== null
          ? and(
              eq(driverLedgerEntries.driverId, authUser.id),
              gte(driverLedgerEntries.completedAt, new Date(cutoffMs))
            )
          : eq(driverLedgerEntries.driverId, authUser.id)
      )
      .orderBy(desc(driverLedgerEntries.completedAt));

    const entries = rows.map(serializeLedgerRow);
    const summary = summarizeDriverLedger(entries);

    return NextResponse.json({ entries, summary });
  } catch (error) {
    logger.error('GET /api/driver/ledger error', { requestId, error });
    return apiError('ledger_load_failed', 500, { requestId });
  }
}

export async function PATCH(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const parsed = await parseJsonBody(req, SettleSchema);
    if (!parsed.ok) return parsed.response;

    const numericId = parsePositiveIntId(parsed.data.entryId);
    if (!numericId) {
      return apiError('invalid_ledger_entry_id', 400, { requestId });
    }

    const [updated] = await db
      .update(driverLedgerEntries)
      .set({ settledOffApp: parsed.data.settledOffApp })
      .where(
        and(
          eq(driverLedgerEntries.id, numericId),
          eq(driverLedgerEntries.driverId, authUser.id)
        )
      )
      .returning();

    if (!updated) {
      return apiError('ledger_entry_not_found', 404, { requestId });
    }

    return NextResponse.json({ entry: serializeLedgerRow(updated) });
  } catch (error) {
    logger.error('PATCH /api/driver/ledger error', { requestId, error });
    return apiError('ledger_update_failed', 500, { requestId });
  }
}
