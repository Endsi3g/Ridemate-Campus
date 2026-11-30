import type {
  AdminReportItem,
  ChatMessage,
  CorridorAlertItem,
  DriverReview,
  MockEventLogEntry,
  ResilienceConfig,
  SchoolItem,
  SeatBooking,
} from '@/components/types';
import {
  buildSeedBookings,
  buildSeedConversations,
  buildSeedMessages,
  buildSeedOffers,
  futureAt,
  SEED_REPORTS,
  SEED_REVIEWS,
  SEED_SCHOOLS,
  SEED_USERS,
  type StoredMockConversation,
  type StoredMockOffer,
  type StoredMockUser,
} from './seed-data';
import { computeEffectiveOfferStatus } from '@/lib/ridemate-rules';

export const MOCK_STORE_KEY = 'ridemate_mock_store_v3';
export const MOCK_STORE_VERSION = 3;

export interface NurturingLeadRecord {
  email: string;
  firstName: string;
  schoolName: string;
  commuteRole: 'driver' | 'passenger' | 'both';
  locale: 'fr' | 'en';
  createdAt: string;
}

export interface MockStoreSnapshot {
  version: number;
  seededAt: string;
  activeUserId: number | null;
  nextIds: {
    schools: number;
    users: number;
    offers: number;
    bookings: number;
    favorites: number;
    conversations: number;
    messages: number;
    blocks: number;
    reports: number;
  };
  schools: SchoolItem[];
  users: StoredMockUser[];
  offers: StoredMockOffer[];
  bookings: SeatBooking[];
  favorites: Array<{ id: number; userId: number; offerId: number; createdAt: string }>;
  conversations: StoredMockConversation[];
  messages: ChatMessage[];
  blocks: Array<{ id: number; authorId: number; blockedId: number; createdAt: string }>;
  reports: AdminReportItem[];
  reviews: DriverReview[];
  nurturingLeads: NurturingLeadRecord[];
  corridorAlerts: CorridorAlertItem[];
  eventLog: MockEventLogEntry[];
}

export function createInitialSnapshot(): MockStoreSnapshot {
  const nowIso = new Date().toISOString();
  return {
    version: MOCK_STORE_VERSION,
    seededAt: nowIso,
    activeUserId: 101, // Default demo persona: Alex (Passenger & Driver · UdeM)
    nextIds: {
      schools: 100,
      users: 200,
      offers: 100,
      bookings: 300,
      favorites: 100,
      conversations: 400,
      messages: 500,
      blocks: 100,
      reports: 600,
    },
    schools: structuredClone(SEED_SCHOOLS),
    users: structuredClone(SEED_USERS),
    offers: buildSeedOffers(),
    bookings: buildSeedBookings(),
    favorites: [
      { id: 1, userId: 101, offerId: 1, createdAt: nowIso },
      { id: 2, userId: 101, offerId: 6, createdAt: nowIso },
      { id: 3, userId: 106, offerId: 8, createdAt: nowIso },
    ],
    conversations: buildSeedConversations(),
    messages: buildSeedMessages(),
    blocks: [],
    reports: structuredClone(SEED_REPORTS),
    reviews: structuredClone(SEED_REVIEWS),
    nurturingLeads: [
      {
        email: 'alex.roy@umontreal.ca',
        firstName: 'Alex',
        schoolName: 'Université de Montréal',
        commuteRole: 'both',
        locale: 'fr',
        createdAt: nowIso,
      },
    ],
    corridorAlerts: [],
    eventLog: [
      {
        id: 'evt-seed-init',
        timestamp: nowIso,
        category: 'system',
        action: 'mock_store_initialized',
        detail: 'ridemate_mock_store_v3 ready (24 campuses, 18 rides, 4 personas)',
      },
    ],
  };
}

let memorySnapshot: MockStoreSnapshot | null = null;
let resilienceConfig: ResilienceConfig = {
  latencyMs: 0,
  failNextRequest: false,
  offlineMode: false,
};

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function autoRollExpiredSeedOffers(snapshot: MockStoreSnapshot): boolean {
  const now = new Date();
  const hasAnyUpcomingOpen = snapshot.offers.some(
    (o) =>
      o.status === 'open' &&
      computeEffectiveOfferStatus(o.status, o.departureTime, now) === 'open'
  );
  if (hasAnyUpcomingOpen) return false;

  let changed = false;
  for (const offer of snapshot.offers) {
    if (
      offer.seedOffsetDays !== undefined &&
      offer.seedHour !== undefined &&
      offer.seedMinute !== undefined &&
      offer.status !== 'deleted'
    ) {
      offer.departureTime = futureAt(
        offer.seedOffsetDays,
        offer.seedHour,
        offer.seedMinute
      );
      if (offer.seats > 0) {
        offer.status = 'open';
      }
      changed = true;
    }
  }
  return changed;
}

export function migrateOrRecoverSnapshot(raw: unknown): MockStoreSnapshot {
  if (
    !raw ||
    typeof raw !== 'object' ||
    (raw as Partial<MockStoreSnapshot>).version !== MOCK_STORE_VERSION
  ) {
    // Clean migration from v1/v2 or corrupted payloads into fresh v3 snapshot
    const fresh = createInitialSnapshot();
    if (raw && typeof raw === 'object' && 'version' in raw) {
      fresh.eventLog.unshift({
        id: `evt-mig-${Date.now()}`,
        timestamp: new Date().toISOString(),
        category: 'system',
        action: 'mock_store_migrated',
        detail: `Migrated from v${String((raw as { version?: unknown }).version ?? '?')} to v${MOCK_STORE_VERSION}`,
      });
    }
    return fresh;
  }

  const candidate = raw as MockStoreSnapshot;
  if (
    !Array.isArray(candidate.schools) ||
    !Array.isArray(candidate.users) ||
    !Array.isArray(candidate.offers) ||
    !Array.isArray(candidate.bookings) ||
    !Array.isArray(candidate.conversations) ||
    !Array.isArray(candidate.messages)
  ) {
    return createInitialSnapshot();
  }

  if (!Array.isArray(candidate.corridorAlerts)) candidate.corridorAlerts = [];
  if (!Array.isArray(candidate.eventLog)) candidate.eventLog = [];
  if (!Array.isArray(candidate.reviews)) candidate.reviews = structuredClone(SEED_REVIEWS);
  if (!Array.isArray(candidate.reports)) candidate.reports = structuredClone(SEED_REPORTS);

  autoRollExpiredSeedOffers(candidate);
  return candidate;
}

export function loadMockStore(): MockStoreSnapshot {
  if (memorySnapshot) {
    if (autoRollExpiredSeedOffers(memorySnapshot)) {
      saveMockStore(memorySnapshot);
    }
    return memorySnapshot;
  }

  if (canUseStorage()) {
    try {
      const rawText = window.localStorage.getItem(MOCK_STORE_KEY);
      if (rawText) {
        const parsed: unknown = JSON.parse(rawText);
        memorySnapshot = migrateOrRecoverSnapshot(parsed);
        saveMockStore(memorySnapshot);
        return memorySnapshot;
      }
    } catch {
      // Corrupted JSON recovers cleanly
      memorySnapshot = createInitialSnapshot();
      saveMockStore(memorySnapshot);
      return memorySnapshot;
    }
  }

  memorySnapshot = createInitialSnapshot();
  if (canUseStorage()) {
    saveMockStore(memorySnapshot);
  }
  return memorySnapshot;
}

export function saveMockStore(snapshot: MockStoreSnapshot): void {
  memorySnapshot = snapshot;
  if (canUseStorage()) {
    try {
      window.localStorage.setItem(MOCK_STORE_KEY, JSON.stringify(snapshot));
    } catch {
      // Storage quota fallback — keep in-memory store active
    }
  }
}

export function resetMockStore(): MockStoreSnapshot {
  const fresh = createInitialSnapshot();
  saveMockStore(fresh);
  resilienceConfig = {
    latencyMs: 0,
    failNextRequest: false,
    offlineMode: false,
  };
  return fresh;
}

export function appendMockEvent(
  snapshot: MockStoreSnapshot,
  category: MockEventLogEntry['category'],
  action: string,
  detail: string
): void {
  snapshot.eventLog.unshift({
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    category,
    action,
    detail,
  });
  if (snapshot.eventLog.length > 60) {
    snapshot.eventLog.length = 60;
  }
}

export function getResilienceSettings(): ResilienceConfig {
  return { ...resilienceConfig };
}

export function updateResilienceSettings(
  patch: Partial<ResilienceConfig>
): ResilienceConfig {
  resilienceConfig = { ...resilienceConfig, ...patch };
  return { ...resilienceConfig };
}

export function consumeFailNextRequest(): boolean {
  if (resilienceConfig.failNextRequest) {
    resilienceConfig.failNextRequest = false;
    return true;
  }
  return false;
}
