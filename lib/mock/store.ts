import type {
  AdminReportItem,
  ChatMessage,
  CorridorAlertItem,
  DriverFuelLedgerEntry,
  DriverReview,
  MockEventLogEntry,
  PassengerReview,
  RegularRider,
  ResilienceConfig,
  RideTemplate,
  SchoolItem,
  SeatBooking,
  WaitlistEntry,
} from '@/components/types';
import {
  buildSeedBookings,
  buildSeedConversations,
  buildSeedDriverLedger,
  buildSeedMessages,
  buildSeedOffers,
  buildSeedPassengerReviews,
  buildSeedRegularRiders,
  buildSeedTemplates,
  buildSeedWaitlist,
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

export const LEGACY_MOCK_STORE_KEY_V3 = 'ridemate_mock_store_v3';
export const LEGACY_MOCK_STORE_KEY_V4 = 'ridemate_mock_store_v4';
export const MOCK_STORE_KEY = 'ridemate_mock_store_v5';
export const MOCK_STORE_VERSION = 5;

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
  favorites: Array<{
    id: number;
    userId: number;
    offerId: number;
    createdAt: string;
  }>;
  conversations: StoredMockConversation[];
  messages: ChatMessage[];
  blocks: Array<{
    id: number;
    authorId: number;
    blockedId: number;
    createdAt: string;
  }>;
  reports: AdminReportItem[];
  reviews: DriverReview[];
  nurturingLeads: NurturingLeadRecord[];
  corridorAlerts: CorridorAlertItem[];
  rideTemplates: RideTemplate[];
  waitlist: WaitlistEntry[];
  driverLedger: DriverFuelLedgerEntry[];
  passengerReviews: PassengerReview[];
  regularRiders: RegularRider[];
  appliedMutationIds: string[];
  broadcastHistory: Array<{ offerId: number; sentAt: string }>;
  eventLog: MockEventLogEntry[];
}

export function createInitialSnapshot(): MockStoreSnapshot {
  const nowIso = new Date().toISOString();
  return {
    version: MOCK_STORE_VERSION,
    seededAt: nowIso,
    activeUserId: 101,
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
        email: 'alex.roy@ele.cssda.gouv.qc.ca',
        firstName: 'Alex',
        schoolName: 'Centre de formation professionnelle des Riverains (CFPR)',
        commuteRole: 'both',
        locale: 'fr',
        createdAt: nowIso,
      },
    ],
    corridorAlerts: [
      {
        id: 'alert-seed-1',
        origin: 'Gare Exo Repentigny',
        destination: 'Centre de formation professionnelle des Riverains (CFPR)',
        campus: 'Centre de formation professionnelle des Riverains (CFPR)',
        createdAt: nowIso,
      },
      {
        id: 'alert-seed-2',
        origin: 'Gare Exo Mascouche',
        destination: 'Centre de formation professionnelle des Moulins — Terrebonne',
        campus: 'Centre de formation professionnelle des Moulins — Terrebonne',
        createdAt: nowIso,
      },
      {
        id: 'alert-seed-3',
        origin: 'Terminus Terrebonne',
        destination: 'École secondaire Félix-Leclerc',
        campus: 'École secondaire Félix-Leclerc',
        createdAt: nowIso,
      },
    ],
    rideTemplates: buildSeedTemplates(),
    waitlist: buildSeedWaitlist(),
    driverLedger: buildSeedDriverLedger(),
    passengerReviews: buildSeedPassengerReviews(),
    regularRiders: buildSeedRegularRiders(),
    appliedMutationIds: [],
    broadcastHistory: [],
    eventLog: [
      {
        id: 'evt-seed-init',
        timestamp: nowIso,
        category: 'system',
        action: 'mock_store_initialized',
        detail:
          'ridemate_mock_store_v5 ready (20 établissements CSSDA, 0 $, 19 trajets Lanaudière-Sud)',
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
  return (
    typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  );
}

function autoRollExpiredSeedOffers(snapshot: MockStoreSnapshot): boolean {
  const now = new Date();
  let changed = false;

  // Keep Camille's imminent demo offer #19 upcoming if it has not been started/completed
  const liveOffer = snapshot.offers.find((o) => o.id === 19);
  if (
    liveOffer &&
    liveOffer.status !== 'deleted' &&
    (!liveOffer.tripPhase || liveOffer.tripPhase === 'scheduled') &&
    new Date(liveOffer.departureTime).getTime() < now.getTime() + 5 * 60_000
  ) {
    liveOffer.departureTime = new Date(
      now.getTime() + 45 * 60_000
    ).toISOString();
    changed = true;
  }

  const hasAnyUpcomingOpen = snapshot.offers.some(
    (o) =>
      o.id !== 19 &&
      o.status === 'open' &&
      computeEffectiveOfferStatus(o.status, o.departureTime, now) === 'open'
  );
  if (hasAnyUpcomingOpen) return changed;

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
  if (!raw || typeof raw !== 'object') {
    return createInitialSnapshot();
  }
  const version = (raw as Partial<MockStoreSnapshot>).version;
  if (version !== MOCK_STORE_VERSION) {
    const fresh = createInitialSnapshot();
    if ('version' in raw) {
      fresh.eventLog.unshift({
        id: `evt-mig-${Date.now()}`,
        timestamp: new Date().toISOString(),
        category: 'system',
        action: 'mock_store_migrated',
        detail: `Migrated from v${String(version ?? '?')} to CSSDA v${MOCK_STORE_VERSION}`,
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
  if (!Array.isArray(candidate.reviews))
    candidate.reviews = structuredClone(SEED_REVIEWS);
  if (!Array.isArray(candidate.reports))
    candidate.reports = structuredClone(SEED_REPORTS);
  if (!Array.isArray(candidate.rideTemplates))
    candidate.rideTemplates = buildSeedTemplates();
  if (!Array.isArray(candidate.waitlist))
    candidate.waitlist = buildSeedWaitlist();
  if (!Array.isArray(candidate.driverLedger))
    candidate.driverLedger = buildSeedDriverLedger();
  if (!Array.isArray(candidate.passengerReviews))
    candidate.passengerReviews = buildSeedPassengerReviews();
  if (!Array.isArray(candidate.regularRiders))
    candidate.regularRiders = buildSeedRegularRiders();
  if (!Array.isArray(candidate.appliedMutationIds))
    candidate.appliedMutationIds = [];
  if (!Array.isArray(candidate.broadcastHistory))
    candidate.broadcastHistory = [];

  // Sync canonical CSSDA school coordinates & addresses onto any cached snapshot
  const seedSchoolMap = new Map(SEED_SCHOOLS.map((s) => [s.id, s]));
  for (const existing of candidate.schools) {
    const canonical = seedSchoolMap.get(existing.id);
    if (canonical) {
      existing.lat = canonical.lat;
      existing.lng = canonical.lng;
      existing.campusLocation = canonical.campusLocation;
    }
  }
  const seedOfferMap = new Map(buildSeedOffers().map((o) => [o.id, o]));
  for (const existingOffer of candidate.offers) {
    const canonical = seedOfferMap.get(existingOffer.id);
    if (
      canonical &&
      existingOffer.departure === canonical.departure &&
      existingOffer.destination === canonical.destination
    ) {
      existingOffer.departureLat = canonical.departureLat;
      existingOffer.departureLng = canonical.departureLng;
      existingOffer.destinationLat = canonical.destinationLat;
      existingOffer.destinationLng = canonical.destinationLng;
    }
  }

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

export function invalidateMemoryStoreCache(): void {
  memorySnapshot = null;
}

export function saveMockStore(snapshot: MockStoreSnapshot): void {
  memorySnapshot = snapshot;
  if (canUseStorage()) {
    try {
      window.localStorage.setItem(MOCK_STORE_KEY, JSON.stringify(snapshot));
    } catch {
      // Handle QuotaExceededError gracefully: trim eventLog & retry once before falling back to RAM
      try {
        const trimmed: MockStoreSnapshot = {
          ...snapshot,
          eventLog: snapshot.eventLog.slice(0, 20),
          appliedMutationIds: snapshot.appliedMutationIds.slice(-30),
        };
        memorySnapshot = trimmed;
        window.localStorage.setItem(MOCK_STORE_KEY, JSON.stringify(trimmed));
      } catch {
        // Keep in-memory snapshot active without crashing UI
      }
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

export function getResilienceConfig(): ResilienceConfig {
  return { ...resilienceConfig };
}

export function updateResilienceConfig(
  patch: Partial<ResilienceConfig>
): ResilienceConfig {
  resilienceConfig = { ...resilienceConfig, ...patch };
  return { ...resilienceConfig };
}

export function consumeFailNextFlag(): boolean {
  if (!resilienceConfig.failNextRequest) return false;
  resilienceConfig = { ...resilienceConfig, failNextRequest: false };
  return true;
}
