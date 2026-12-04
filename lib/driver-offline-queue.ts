import type {
  OfflineDriverMutation,
  PassengerBoardingStatus,
  TripPhase,
} from '@/components/types';
import { ApiError, type RideMateApiClient } from '@/lib/api/types';

export const OFFLINE_DRIVER_QUEUE_KEY = 'ridemate_driver_offline_queue_v1';

let memoryQueue: OfflineDriverMutation[] = [];

function canUseStorage(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  );
}

export function listOfflineDriverMutations(
  offerId?: number
): OfflineDriverMutation[] {
  let items = memoryQueue;
  if (canUseStorage()) {
    try {
      const raw = window.localStorage.getItem(OFFLINE_DRIVER_QUEUE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          items = parsed as OfflineDriverMutation[];
          memoryQueue = items;
        }
      }
    } catch {
      // Ignore malformed queue
    }
  }
  return offerId !== undefined
    ? items.filter((m) => m.offerId === offerId)
    : [...items];
}

function saveQueue(items: OfflineDriverMutation[]): void {
  memoryQueue = items;
  if (canUseStorage()) {
    try {
      window.localStorage.setItem(
        OFFLINE_DRIVER_QUEUE_KEY,
        JSON.stringify(items)
      );
    } catch {
      // Keep in-memory copy
    }
  }
}

export function enqueueOfflineDriverMutation(params: {
  offerId: number;
  kind: OfflineDriverMutation['kind'];
  payload: Record<string, unknown>;
}): OfflineDriverMutation {
  const mutation: OfflineDriverMutation = {
    clientMutationId: `drv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    offerId: params.offerId,
    kind: params.kind,
    payload: params.payload,
    createdAt: new Date().toISOString(),
    retryCount: 0,
    state: 'queued',
  };
  const current = listOfflineDriverMutations();
  saveQueue([...current, mutation]);
  return mutation;
}

export function removeOfflineDriverMutation(clientMutationId: string): void {
  const next = listOfflineDriverMutations().filter(
    (m) => m.clientMutationId !== clientMutationId
  );
  saveQueue(next);
}

export function clearOfflineDriverQueue(offerId?: number): void {
  if (offerId === undefined) {
    saveQueue([]);
    return;
  }
  saveQueue(
    listOfflineDriverMutations().filter((m) => m.offerId !== offerId)
  );
}

export async function flushOfflineDriverQueue(
  api: RideMateApiClient,
  offerId?: number
): Promise<{ synced: number; conflicts: OfflineDriverMutation[] }> {
  const all = listOfflineDriverMutations();
  const remaining: OfflineDriverMutation[] = [];
  const conflicts: OfflineDriverMutation[] = [];
  let synced = 0;

  for (const item of all) {
    if (offerId !== undefined && item.offerId !== offerId) {
      remaining.push(item);
      continue;
    }
    if (item.state === 'conflict') {
      remaining.push(item);
      conflicts.push(item);
      continue;
    }

    try {
      if (item.kind === 'trip_phase') {
        await api.updateTripPhase({
          offerId: item.offerId,
          nextPhase: item.payload.nextPhase as TripPhase,
          clientMutationId: item.clientMutationId,
          onboardBookingIds: item.payload.onboardBookingIds as
            | number[]
            | undefined,
          settledOffApp: item.payload.settledOffApp as boolean | undefined,
        });
      } else if (item.kind === 'boarding') {
        await api.updatePassengerBoarding({
          offerId: item.offerId,
          bookingId: Number(item.payload.bookingId),
          boardingStatus: item.payload.boardingStatus as PassengerBoardingStatus,
          overrideWaitWindow: Boolean(item.payload.overrideWaitWindow),
          clientMutationId: item.clientMutationId,
        });
      } else if (item.kind === 'broadcast_delay') {
        await api.broadcastToOfferPassengers({
          offerId: item.offerId,
          body: String(item.payload.body ?? ''),
          kind: 'delay',
          delayMinutes: item.payload.delayMinutes as 5 | 10 | 15 | undefined,
        });
      }
      synced += 1;
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const conflicted: OfflineDriverMutation = {
          ...item,
          state: 'conflict',
          conflictMessage: err.message || err.code,
        };
        remaining.push(conflicted);
        conflicts.push(conflicted);
      } else if (err instanceof ApiError && err.isOffline) {
        remaining.push({ ...item, state: 'queued' });
      } else {
        remaining.push({
          ...item,
          retryCount: item.retryCount + 1,
          state: item.retryCount >= 3 ? 'failed' : 'queued',
        });
      }
    }
  }

  saveQueue(remaining);
  return { synced, conflicts };
}
