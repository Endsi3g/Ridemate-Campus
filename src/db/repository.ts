import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  or,
} from 'drizzle-orm';
import { db, withDbRetry } from './index.ts';
import {
  blocks,
  bookings,
  conversations,
  driverReviews,
  favorites,
  offers,
  offerWaitlist,
  reports,
  schools,
  users,
} from './schema.ts';
import {
  computeEffectiveOfferStatus,
  computeHaversineKm,
  getMontrealDateString,
  getSchoolCategoryLabel,
  groupSchoolsByCategory,
  localizeSchoolName,
  normalizeSchoolCategory,
  OfferStatus,
  resolveVisibleLicensePlate,
  sanitizePublicUser,
  sortFavoriteOffers,
  type Locale,
  type SchoolCategoryKey,
  type WeekdayCode,
} from '../../lib/ridemate-rules.ts';
import type {
  BookingApprovalMode,
  CostShareMode,
  DeclineReasonCode,
  PassengerBoardingStatus,
  RideOffer,
  SeatBooking,
  TripPhase,
  TrunkCapacity,
  VehicleBodyType,
  VehiclePowertrain,
} from '../../components/types';
import { logger } from '../lib/logger.ts';
import { SEED_SCHOOLS } from '../../lib/mock/seed-data.ts';

let seedPromise: Promise<void> | null = null;

export function resetSeedCacheForTests(): void {
  seedPromise = null;
  cachedSchoolRows = null;
  cachedSchoolRowsAt = 0;
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: number | null;
  hasMore: boolean;
}

/**
 * Slices an ordered list using a cursor (last seen item id) and a clamped limit (1..50).
 */
export function paginateByCursor<T extends { id: number }>(
  allItems: T[],
  options?: { cursor?: number | null; limit?: number | null }
): CursorPage<T> {
  const rawLimit = options?.limit ?? 20;
  const limit = Number.isFinite(rawLimit)
    ? Math.min(50, Math.max(1, Math.floor(rawLimit)))
    : 20;

  let startIndex = 0;
  if (
    typeof options?.cursor === 'number' &&
    Number.isInteger(options.cursor) &&
    options.cursor > 0
  ) {
    const foundIdx = allItems.findIndex((item) => item.id === options.cursor);
    if (foundIdx >= 0) {
      startIndex = foundIdx + 1;
    }
  }

  const sliced = allItems.slice(startIndex, startIndex + limit);
  const hasMore = startIndex + sliced.length < allItems.length;
  const nextCursor =
    hasMore && sliced.length > 0 ? sliced[sliced.length - 1].id : null;

  return { items: sliced, nextCursor, hasMore };
}

export function resolvePublicAuthorSchoolName(
  author: { showSchoolOnProfile?: boolean | null },
  school: { name: string } | null | undefined
): string {
  if (author.showSchoolOnProfile === false) {
    return 'CSSDA Vérifié';
  }
  return school?.name ?? 'Campus';
}

export function sanitizePublicParticipant(
  user: {
    id: number;
    firstName: string;
    emailVerified: boolean;
    showSchoolOnProfile?: boolean | null;
    hideAvatarPublicly?: boolean | null;
    avatarUrl?: string | null;
  },
  school: { name: string } | null | undefined
) {
  return {
    id: user.id,
    firstName: user.firstName,
    schoolName: resolvePublicAuthorSchoolName(user, school),
    emailVerified: user.emailVerified,
    avatarUrl: user.hideAvatarPublicly ? null : (user.avatarUrl ?? null),
  };
}

function normalizeFold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const VALID_WEEKDAYS = new Set<WeekdayCode>([
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
]);

function parseRecurrenceDays(raw: string | null | undefined): WeekdayCode[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((v) => v.trim().toLowerCase() as WeekdayCode)
    .filter((code) => VALID_WEEKDAYS.has(code));
}

interface DriverAggregate {
  rating?: number;
  reviewCount: number;
  completedRides: number;
}

export async function loadDriverAggregates(
  authorIds: number[]
): Promise<Map<number, DriverAggregate>> {
  const uniqueIds = [...new Set(authorIds.filter((id) => id > 0))];
  const map = new Map<number, DriverAggregate>();
  if (uniqueIds.length === 0) return map;

  const [reviewRows, completedOfferRows] = await Promise.all([
    db
      .select({
        driverId: driverReviews.driverId,
        rating: driverReviews.rating,
      })
      .from(driverReviews)
      .where(inArray(driverReviews.driverId, uniqueIds)),
    db
      .select({
        authorId: offers.authorId,
        id: offers.id,
      })
      .from(offers)
      .where(
        and(
          inArray(offers.authorId, uniqueIds),
          isNotNull(offers.completedAt)
        )
      ),
  ]);

  const ratingBuckets = new Map<number, { sum: number; count: number }>();
  for (const r of reviewRows) {
    const bucket = ratingBuckets.get(r.driverId) ?? { sum: 0, count: 0 };
    bucket.sum += r.rating;
    bucket.count += 1;
    ratingBuckets.set(r.driverId, bucket);
  }

  const completedCounts = new Map<number, number>();
  for (const o of completedOfferRows) {
    completedCounts.set(o.authorId, (completedCounts.get(o.authorId) ?? 0) + 1);
  }

  for (const id of uniqueIds) {
    const rb = ratingBuckets.get(id);
    map.set(id, {
      rating:
        rb && rb.count > 0
          ? Number((rb.sum / rb.count).toFixed(1))
          : undefined,
      reviewCount: rb?.count ?? 0,
      completedRides: completedCounts.get(id) ?? 0,
    });
  }

  return map;
}

export async function loadPendingBookingCounts(
  offerIds: number[]
): Promise<Map<number, number>> {
  const uniqueIds = [...new Set(offerIds.filter((id) => id > 0))];
  const map = new Map<number, number>();
  if (uniqueIds.length === 0) return map;

  const pendingRows = await db
    .select({ offerId: bookings.offerId })
    .from(bookings)
    .where(
      and(
        inArray(bookings.offerId, uniqueIds),
        eq(bookings.status, 'pending')
      )
    );

  for (const row of pendingRows) {
    map.set(row.offerId, (map.get(row.offerId) ?? 0) + 1);
  }
  return map;
}

export function serializeOfferRow(params: {
  offer: typeof offers.$inferSelect;
  author: typeof users.$inferSelect;
  schoolName: string | null;
  aggregate?: DriverAggregate;
  pendingRequestsCount?: number;
  viewerId?: number | null;
  viewerHasAcceptedBooking?: boolean;
  now?: Date;
}): RideOffer {
  const {
    offer,
    author,
    schoolName,
    aggregate,
    pendingRequestsCount,
    viewerId,
    viewerHasAcceptedBooking,
    now,
  } = params;
  const effectiveNow = now ?? new Date();
  const effectiveStatus = computeEffectiveOfferStatus(
    offer.status as OfferStatus,
    offer.departureTime,
    effectiveNow
  );

  const revealedPlate = resolveVisibleLicensePlate({
    plate: author.licensePlate,
    revealFullPlateAtPickup: author.revealFullPlateAtPickup,
    departureTime: offer.departureTime,
    tripPhase: (offer.tripPhase as TripPhase) || 'scheduled',
    isAcceptedPassenger: Boolean(viewerHasAcceptedBooking),
    now: effectiveNow,
  });

  const computedKm =
    typeof offer.estimatedKm === 'number' && offer.estimatedKm > 0
      ? offer.estimatedKm
      : typeof offer.departureLat === 'number' &&
          typeof offer.departureLng === 'number' &&
          typeof offer.destinationLat === 'number' &&
          typeof offer.destinationLng === 'number'
        ? Math.max(
            2,
            Math.round(
              computeHaversineKm(
                { lat: offer.departureLat, lng: offer.departureLng },
                { lat: offer.destinationLat, lng: offer.destinationLng }
              ) * 1.25
            )
          )
        : undefined;

  return {
    id: offer.id,
    authorId: offer.authorId,
    departure: offer.departure,
    destination: offer.destination,
    departureLat: offer.departureLat,
    departureLng: offer.departureLng,
    destinationLat: offer.destinationLat,
    destinationLng: offer.destinationLng,
    departureTime: offer.departureTime.toISOString(),
    seats: offer.seats,
    initialSeats: offer.initialSeats ?? Math.max(1, offer.seats),
    description: offer.description,
    vehicleModel: offer.vehicleModel || 'Véhicule personnel',
    vehicleColor: offer.vehicleColor || '',
    photoUrl: offer.photoUrl ?? null,
    ridePreferences: offer.ridePreferences
      ? offer.ridePreferences.split(',').filter(Boolean)
      : [],
    nonSmoking:
      offer.nonSmoking ??
      Boolean(
        offer.ridePreferences &&
          offer.ridePreferences.split(',').includes('non_fumeur')
      ),
    status: effectiveStatus,
    createdAt: offer.createdAt.toISOString(),
    recurrenceDays: parseRecurrenceDays(offer.recurrenceDays),
    returnOfferId: offer.returnOfferId ?? null,
    seriesId: offer.seriesId ?? null,
    completedAt: offer.completedAt ? offer.completedAt.toISOString() : null,
    estimatedKm: computedKm,
    pendingRequestsCount: pendingRequestsCount ?? 0,
    approvalMode: (offer.approvalMode as BookingApprovalMode) || 'manual',
    costShareMode: (offer.costShareMode as CostShareMode) || 'free',
    waitWindowMinutes: (offer.waitWindowMinutes === 10 ||
    offer.waitWindowMinutes === 15
      ? offer.waitWindowMinutes
      : 5) as 5 | 10 | 15,
    maxDetourMinutes: (offer.maxDetourMinutes === 0 ||
    offer.maxDetourMinutes === 10 ||
    offer.maxDetourMinutes === 15
      ? offer.maxDetourMinutes
      : 5) as 0 | 5 | 10 | 15,
    campusOnly: offer.campusOnly ?? false,
    maxBackSeatTwo: offer.maxBackSeatTwo ?? false,
    approvedMeetingSpots: Array.isArray(offer.approvedMeetingSpots)
      ? offer.approvedMeetingSpots
      : [],
    tripPhase: (offer.tripPhase as TripPhase) || 'scheduled',
    delayMinutes: offer.delayMinutes ?? 0,
    driverArrivedAt: offer.driverArrivedAt
      ? offer.driverArrivedAt.toISOString()
      : null,
    startedAt: offer.startedAt ? offer.startedAt.toISOString() : null,
    pausedAt: offer.pausedAt ? offer.pausedAt.toISOString() : null,
    revealedPlate,
    author: {
      ...sanitizePublicUser({
        id: author.id,
        firstName: author.firstName,
        schoolName: resolvePublicAuthorSchoolName(
          author,
          schoolName ? { name: schoolName } : null
        ),
        emailVerified: author.emailVerified,
      }),
      avatarUrl: author.hideAvatarPublicly ? null : (author.avatarUrl ?? null),
      rating: aggregate?.rating,
      reviewCount: aggregate?.reviewCount ?? 0,
      completedRides: aggregate?.completedRides ?? 0,
    },
  };
}

export async function getSerializedOfferById(
  offerId: number,
  viewerId?: number | null
): Promise<RideOffer | null> {
  const rows = await db
    .select({ offer: offers, author: users, school: schools })
    .from(offers)
    .innerJoin(users, eq(offers.authorId, users.id))
    .leftJoin(schools, eq(users.schoolId, schools.id))
    .where(eq(offers.id, offerId))
    .limit(1);

  if (
    rows.length === 0 ||
    rows[0].offer.status === 'deleted' ||
    rows[0].author.deletedAt
  ) {
    return null;
  }

  const row = rows[0];
  if (viewerId && viewerId !== row.offer.authorId) {
    const blocked = await getBlockedUserIdsFor(viewerId);
    if (blocked.has(row.offer.authorId)) {
      return null;
    }
  }

  const [aggregates, pendingCounts] = await Promise.all([
    loadDriverAggregates([row.offer.authorId]),
    loadPendingBookingCounts([row.offer.id]),
  ]);

  return serializeOfferRow({
    offer: row.offer,
    author: row.author,
    schoolName: row.school?.name ?? 'Campus',
    aggregate: aggregates.get(row.offer.authorId),
    pendingRequestsCount: pendingCounts.get(row.offer.id) ?? 0,
  });
}

/**
 * Batch-serializes bookings with a single passenger/school lookup (zero N+1 queries).
 */
export async function serializeBookingRows(
  bookingRows: (typeof bookings.$inferSelect)[]
): Promise<SeatBooking[]> {
  if (bookingRows.length === 0) return [];

  const passengerIds = [...new Set(bookingRows.map((b) => b.passengerId))];
  const passengerRows = await db
    .select({ user: users, school: schools })
    .from(users)
    .leftJoin(schools, eq(users.schoolId, schools.id))
    .where(inArray(users.id, passengerIds));

  const passengerMap = new Map(passengerRows.map((p) => [p.user.id, p]));

  return bookingRows.map((bookingRow) => {
    const p = passengerMap.get(bookingRow.passengerId);
    return {
      id: bookingRow.id,
      offerId: bookingRow.offerId,
      conversationId: bookingRow.conversationId,
      passengerId: bookingRow.passengerId,
      passenger: p
        ? sanitizePublicParticipant(p.user, p.school)
        : {
            id: bookingRow.passengerId,
            firstName: 'Étudiant',
            schoolName: 'Campus',
            emailVerified: false,
            avatarUrl: null,
          },
      driverId: bookingRow.driverId,
      seatsRequested: bookingRow.seatsRequested,
      meetingSpotId: bookingRow.meetingSpotId,
      meetingSpotLabel: bookingRow.meetingSpotLabel,
      note: bookingRow.note,
      status: bookingRow.status as SeatBooking['status'],
      cancellationKind:
        (bookingRow.cancellationKind as SeatBooking['cancellationKind']) ?? null,
      boardingStatus:
        (bookingRow.boardingStatus as PassengerBoardingStatus) || 'waiting',
      declineReason:
        (bookingRow.declineReason as DeclineReasonCode | null) ?? null,
      counterProposedSpot: bookingRow.counterProposedSpot ?? null,
      estimatedDetourMinutes: bookingRow.estimatedDetourMinutes ?? undefined,
      reviewedByPassenger: bookingRow.reviewedByPassenger,
      reviewedByDriver: bookingRow.reviewedByDriver ?? false,
      createdAt: bookingRow.createdAt.toISOString(),
      updatedAt: bookingRow.updatedAt.toISOString(),
    };
  });
}

export async function serializeBookingRow(
  bookingRow: typeof bookings.$inferSelect
): Promise<SeatBooking> {
  const [serialized] = await serializeBookingRows([bookingRow]);
  return serialized;
}

export async function ensureSeedData(): Promise<void> {
  // Never run automatic dev seeding on live production traffic unless explicitly enabled
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.ALLOW_RUNTIME_SEED !== 'true'
  ) {
    return;
  }

  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const existingSchools = await db.select().from(schools).limit(1);
      let riverainsId: number;
      let moulinsTbId: number;
      let moulinsMaId: number;

      if (existingSchools.length === 0) {
        const insertedSchools = await db
          .insert(schools)
          .values(
            SEED_SCHOOLS.map((s) => ({
              name: s.name,
              emailDomains: s.emailDomains,
              campusLocation: s.campusLocation,
              lat: s.lat,
              lng: s.lng,
              verifiedByGoogle: true,
              institutionType: s.institutionType ?? 'school',
            }))
          )
          .returning();

        riverainsId = insertedSchools[0].id;
        moulinsTbId = insertedSchools[1]?.id ?? riverainsId;
        moulinsMaId = insertedSchools[2]?.id ?? riverainsId;
      } else {
        const allSchools = await db.select().from(schools);
        const seedByName = new Map(
          SEED_SCHOOLS.map((s) => [normalizeFold(s.name), s])
        );
        for (const existing of allSchools) {
          const target = seedByName.get(normalizeFold(existing.name));
          if (!target) continue;
          const coordsDiffer =
            Math.abs((existing.lat ?? 0) - target.lat) > 0.0002 ||
            Math.abs((existing.lng ?? 0) - target.lng) > 0.0002 ||
            existing.campusLocation !== target.campusLocation;
          if (coordsDiffer) {
            await db
              .update(schools)
              .set({
                lat: target.lat,
                lng: target.lng,
                campusLocation: target.campusLocation,
              })
              .where(eq(schools.id, existing.id));
          }
        }
        cachedSchoolRows = null;
        riverainsId = allSchools[0].id;
        moulinsTbId = allSchools[1]?.id ?? riverainsId;
        moulinsMaId = allSchools[2]?.id ?? riverainsId;
      }

      const existingOffers = await db.select().from(offers).limit(1);
      if (existingOffers.length > 0) {
        const now = new Date();
        const openUpcoming = await db
          .select({ id: offers.id })
          .from(offers)
          .where(and(eq(offers.status, 'open'), gte(offers.departureTime, now)))
          .limit(1);

        if (openUpcoming.length === 0) {
          const pilotDrivers = await db
            .select({ id: users.id })
            .from(users)
            .where(like(users.uid, 'pilot-driver-%'));

          if (pilotDrivers.length > 0) {
            const pilotOfferRows = await db
              .select({ id: offers.id })
              .from(offers)
              .where(
                inArray(
                  offers.authorId,
                  pilotDrivers.map((d) => d.id)
                )
              );

            const scheduleOffsets: [number, number, number][] = [
              [1, 7, 45],
              [1, 8, 0],
              [2, 7, 50],
              [2, 16, 15],
              [3, 8, 10],
            ];

            for (let i = 0; i < pilotOfferRows.length; i++) {
              const [daysAhead, hour, minute] =
                scheduleOffsets[i % scheduleOffsets.length];
              const nextDt = new Date();
              nextDt.setDate(nextDt.getDate() + daysAhead);
              nextDt.setHours(hour, minute, 0, 0);
              await db
                .update(offers)
                .set({ departureTime: nextDt, status: 'open' })
                .where(eq(offers.id, pilotOfferRows[i].id));
            }
          }
        }
        return;
      }

      const seedDrivers = [
        {
          uid: 'pilot-driver-camille',
          schoolEmail: 'camille.tremblay@cssda.gouv.qc.ca',
          firstName: 'Camille',
          lastName: 'Tremblay',
          schoolId: moulinsTbId,
          role: 'student',
          emailVerified: true,
        },
        {
          uid: 'pilot-driver-malik',
          schoolEmail: 'malik.benali@ele.cssda.gouv.qc.ca',
          firstName: 'Malik',
          lastName: 'Benali',
          schoolId: moulinsMaId,
          role: 'student',
          emailVerified: true,
        },
        {
          uid: 'pilot-driver-sophie',
          schoolEmail: 'sophie.gagne@cssda.gouv.qc.ca',
          firstName: 'Sophie',
          lastName: 'Gagné',
          schoolId: riverainsId,
          role: 'student',
          emailVerified: true,
        },
        {
          uid: 'pilot-driver-thomas',
          schoolEmail: 'thomas.lavoie@cssda.gouv.qc.ca',
          firstName: 'Thomas',
          lastName: 'Lavoie',
          schoolId: moulinsTbId,
          role: 'student',
          emailVerified: true,
        },
      ];

      const driverIds: Record<string, number> = {};
      for (const d of seedDrivers) {
        const [u] = await db
          .insert(users)
          .values(d)
          .onConflictDoUpdate({
            target: users.uid,
            set: { firstName: d.firstName, lastName: d.lastName },
          })
          .returning();
        driverIds[d.uid] = u.id;
      }

      const futureAt = (daysAhead: number, hour: number, minute: number) => {
        const dt = new Date();
        dt.setDate(dt.getDate() + daysAhead);
        dt.setHours(hour, minute, 0, 0);
        return dt;
      };

      await db.insert(offers).values([
        {
          authorId: driverIds['pilot-driver-camille'],
          departure: 'Mascouche — Centre-ville',
          destination: 'Centre de formation professionnelle des Moulins — Terrebonne',
          departureLat: 45.7454,
          departureLng: -73.6006,
          destinationLat: 45.7226,
          destinationLng: -73.704,
          departureTime: futureAt(1, 7, 45),
          seats: 3,
          description:
            'Rendez-vous au stationnement municipal du centre-ville de Mascouche. Trajet 100 % gratuit.',
          vehicleModel: 'Honda Civic 2022',
          vehicleColor: 'Gris métallisé',
          ridePreferences: 'non_fumeur,bagages,musique_calme',
          costShareMode: 'free',
          status: 'open',
        },
        {
          authorId: driverIds['pilot-driver-malik'],
          departure: 'Terrebonne — Boul. des Seigneurs',
          destination: 'Centre de formation professionnelle des Moulins — Édifice des Industries',
          departureLat: 45.7152,
          departureLng: -73.6975,
          destinationLat: 45.7199,
          destinationLng: -73.5859,
          departureTime: futureAt(1, 7, 50),
          seats: 2,
          description:
            "Trajet direct par la montée Masson jusqu'à Mascouche avant les cours de 8 h 15.",
          vehicleModel: 'Mazda 3 2021',
          vehicleColor: 'Noir',
          ridePreferences: 'non_fumeur,ponctuel',
          costShareMode: 'free',
          status: 'open',
        },
        {
          authorId: driverIds['pilot-driver-sophie'],
          departure: 'Repentigny — Secteur Le Gardeur',
          destination: 'Centre de formation professionnelle des Riverains (CFPR)',
          departureLat: 45.7511,
          departureLng: -73.4702,
          destinationLat: 45.7635,
          destinationLng: -73.4338,
          departureTime: futureAt(2, 8, 0),
          seats: 4,
          description:
            'Départ depuis le secteur Le Gardeur à Repentigny vers le 120, rue Valmont (CFP des Riverains).',
          vehicleModel: 'Toyota Corolla Hybride 2023',
          vehicleColor: 'Blanc perle',
          ridePreferences: 'non_fumeur,bagages,detour_flexible',
          costShareMode: 'free',
          status: 'open',
        },
        {
          authorId: driverIds['pilot-driver-thomas'],
          departure: 'École secondaire Armand-Corbeil',
          destination: 'École secondaire Félix-Leclerc',
          departureLat: 45.7078,
          departureLng: -73.6417,
          destinationLat: 45.7912,
          destinationLng: -73.412,
          departureTime: futureAt(2, 16, 15),
          seats: 2,
          description:
            "Retour Terrebonne → Repentigny par l'A-640 Est. Arrêt rapide possible à Lachenaie.",
          vehicleModel: 'Subaru Crosstrek 2022',
          vehicleColor: 'Bleu nuit',
          ridePreferences: 'non_fumeur,musique_calme',
          costShareMode: 'free',
          status: 'open',
        },
      ]);
    } catch (error) {
      seedPromise = null;
      logger.warn('Seed check error', { error });
    }
  })();

  return seedPromise;
}

export async function getBlockedUserIdsFor(
  userId: number
): Promise<Set<number>> {
  try {
    const rows = await withDbRetry(() =>
      db
        .select()
        .from(blocks)
        .where(or(eq(blocks.authorId, userId), eq(blocks.blockedId, userId)))
    );
    const blocked = new Set<number>();
    for (const row of rows) {
      if (row.authorId === userId) blocked.add(row.blockedId);
      if (row.blockedId === userId) blocked.add(row.authorId);
    }
    return blocked;
  } catch (error) {
    logger.error('Failed to query blocks', { error });
    throw new Error('Unable to verify block list.', { cause: error });
  }
}

export async function getBlockedUsersDetails(userId: number) {
  try {
    const blockedRows = await withDbRetry(() =>
      db
        .select({
          blockedId: blocks.blockedId,
          firstName: users.firstName,
          schoolName: schools.name,
        })
        .from(blocks)
        .innerJoin(users, eq(blocks.blockedId, users.id))
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(eq(blocks.authorId, userId))
    );

    return blockedRows.map((b) => ({
      id: b.blockedId,
      firstName: b.firstName,
      schoolName: b.schoolName ?? 'Campus',
    }));
  } catch (error) {
    logger.error('Failed to load blocked users details', { error });
    throw new Error('Unable to load blocked users.', { cause: error });
  }
}

let cachedSchoolRows: (typeof schools.$inferSelect)[] | null = null;
let cachedSchoolRowsAt = 0;
const SCHOOLS_CACHE_TTL_MS = 120_000;

export async function listAllSchools(options?: {
  category?: SchoolCategoryKey | null;
  locale?: Locale;
}) {
  const locale: Locale = options?.locale === 'en' ? 'en' : 'fr';
  try {
    const now = Date.now();
    const rows =
      cachedSchoolRows &&
      cachedSchoolRows.length > 0 &&
      now - cachedSchoolRowsAt < SCHOOLS_CACHE_TTL_MS
        ? cachedSchoolRows
        : await withDbRetry(async () => {
            await ensureSeedData();
            const fresh = await db.select().from(schools);
            if (fresh.length > 0) {
              cachedSchoolRows = fresh;
              cachedSchoolRowsAt = Date.now();
            }
            return fresh;
          });
    const enriched = rows.map((s) => {
      const category = normalizeSchoolCategory(s.institutionType, s.name);
      const localized = localizeSchoolName(s.name, locale);
      return {
        ...s,
        name: localized,
        nameFr: s.name,
        nameEn: localizeSchoolName(s.name, 'en'),
        category,
        categoryLabel: getSchoolCategoryLabel(category, locale),
      };
    });
    const ordered = groupSchoolsByCategory(enriched, locale).flatMap(
      (g) => g.schools
    );
    if (options?.category) {
      return ordered.filter((s) => s.category === options.category);
    }
    return ordered;
  } catch (error) {
    logger.error('Failed to load schools', { error });
    throw new Error('Unable to load campus list.', { cause: error });
  }
}

export async function listPublicOffers(params: {
  viewerId?: number | null;
  viewerSchoolId?: number | null;
  sameSchoolOnly?: boolean;
  schoolId?: number | null;
  minSeats?: number | null;
  nonSmoking?: boolean;
  departure?: string;
  destination?: string;
  date?: string;
  limit?: number;
}): Promise<RideOffer[]> {
  try {
    return await withDbRetry(async () => {
      await ensureSeedData();
      const now = new Date();
      const cap = Math.min(Math.max(params.limit ?? 150, 1), 250);

      // Auto-expire past open offers cleanly in DB
      await db
        .update(offers)
        .set({ status: 'expired', updatedAt: now })
        .where(and(eq(offers.status, 'open'), lt(offers.departureTime, now)));

      const conditions = [
        inArray(offers.status, ['open', 'full']),
        gte(offers.departureTime, now),
        isNull(users.deletedAt),
      ];
      if (
        typeof params.schoolId === 'number' &&
        Number.isInteger(params.schoolId) &&
        params.schoolId > 0
      ) {
        conditions.push(eq(users.schoolId, params.schoolId));
      }
      if (
        typeof params.minSeats === 'number' &&
        Number.isInteger(params.minSeats) &&
        params.minSeats > 1
      ) {
        conditions.push(gte(offers.seats, params.minSeats));
      }
      if (params.nonSmoking) {
        conditions.push(eq(offers.nonSmoking, true));
      }

      const upcomingRows = await db
        .select({
          offer: offers,
          author: users,
          school: schools,
        })
        .from(offers)
        .innerJoin(users, eq(offers.authorId, users.id))
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(and(...conditions))
        .orderBy(asc(offers.departureTime))
        .limit(cap);

      const blockedSet = params.viewerId
        ? await getBlockedUserIdsFor(params.viewerId)
        : new Set<number>();

      const depQuery = normalizeFold(params.departure ?? '');
      const destQuery = normalizeFold(params.destination ?? '');
      const dateQuery = (params.date ?? '').trim();

      const filtered = upcomingRows.filter(({ offer, author }) => {
        if (blockedSet.has(offer.authorId)) return false;
        if (
          author.sameSchoolOnly &&
          params.viewerId !== offer.authorId &&
          params.viewerSchoolId &&
          author.schoolId &&
          author.schoolId !== params.viewerSchoolId
        ) {
          return false;
        }
        if (
          params.sameSchoolOnly &&
          params.viewerSchoolId &&
          author.schoolId !== params.viewerSchoolId
        ) {
          return false;
        }
        if (
          typeof params.schoolId === 'number' &&
          Number.isInteger(params.schoolId) &&
          params.schoolId > 0 &&
          author.schoolId !== params.schoolId
        ) {
          return false;
        }
        if (
          typeof params.minSeats === 'number' &&
          Number.isInteger(params.minSeats) &&
          offer.seats < params.minSeats
        ) {
          return false;
        }
        if (depQuery && !normalizeFold(offer.departure).includes(depQuery)) {
          return false;
        }
        if (destQuery && !normalizeFold(offer.destination).includes(destQuery)) {
          return false;
        }
        if (dateQuery) {
          const montrealDate = getMontrealDateString(offer.departureTime);
          if (montrealDate !== dateQuery) return false;
        }
        return true;
      });

      const [aggregates, pendingCounts] = await Promise.all([
        loadDriverAggregates(filtered.map((r) => r.offer.authorId)),
        loadPendingBookingCounts(filtered.map((r) => r.offer.id)),
      ]);

      return filtered
        .sort(
          (a, b) =>
            a.offer.departureTime.getTime() - b.offer.departureTime.getTime()
        )
        .map(({ offer, author, school }) =>
          serializeOfferRow({
            offer,
            author,
            schoolName: school?.name ?? 'Campus',
            aggregate: aggregates.get(offer.authorId),
            pendingRequestsCount: pendingCounts.get(offer.id) ?? 0,
            now,
          })
        );
    });
  } catch (error) {
    logger.error('Failed to list public offers', { error });
    throw new Error('Unable to load ride offers.', { cause: error });
  }
}

export async function listUserOwnOffers(userId: number): Promise<RideOffer[]> {
  try {
    return await withDbRetry(async () => {
      await ensureSeedData();
      const now = new Date();
      const rows = await db
        .select({
          offer: offers,
          author: users,
          school: schools,
        })
        .from(offers)
        .innerJoin(users, eq(offers.authorId, users.id))
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(eq(offers.authorId, userId))
        .orderBy(desc(offers.departureTime));

      const visible = rows.filter((r) => r.offer.status !== 'deleted');
      const [aggregates, pendingCounts] = await Promise.all([
        loadDriverAggregates([userId]),
        loadPendingBookingCounts(visible.map((r) => r.offer.id)),
      ]);

      return visible.map(({ offer, author, school }) =>
        serializeOfferRow({
          offer,
          author,
          schoolName: school?.name ?? 'Campus',
          aggregate: aggregates.get(offer.authorId),
          pendingRequestsCount: pendingCounts.get(offer.id) ?? 0,
          now,
        })
      );
    });
  } catch (error) {
    logger.error('Failed to list user offers', { error });
    throw new Error('Unable to load your ride offers.', { cause: error });
  }
}

export async function countRecentConversations(userId: number): Promise<number> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recent = await withDbRetry(() =>
    db
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          eq(conversations.initiatorId, userId),
          gte(conversations.createdAt, oneHourAgo)
        )
      )
  );
  return recent.length;
}

export async function listReportsForAdmin() {
  try {
    return await withDbRetry(async () => {
      const rows = await db
        .select({
          report: reports,
          reporter: users,
        })
        .from(reports)
        .innerJoin(users, eq(reports.authorId, users.id))
        .orderBy(desc(reports.createdAt));

      return rows.map(({ report, reporter }) => ({
        id: report.id,
        targetType: report.targetType,
        targetId: report.targetId,
        reason: report.reason,
        details: report.details,
        status: report.status,
        createdAt: report.createdAt.toISOString(),
        reporterFirstName: reporter.firstName,
      }));
    });
  } catch (error) {
    logger.error('Failed to list reports', { error });
    throw new Error('Unable to load moderation reports.', { cause: error });
  }
}

export async function listUserFavoriteOffers(
  userId: number
): Promise<RideOffer[]> {
  try {
    return await withDbRetry(async () => {
      await ensureSeedData();
      const now = new Date();
      const blockedSet = await getBlockedUserIdsFor(userId);

      const rows = await db
        .select({
          favorite: favorites,
          offer: offers,
          author: users,
          school: schools,
        })
        .from(favorites)
        .innerJoin(offers, eq(favorites.offerId, offers.id))
        .innerJoin(users, eq(offers.authorId, users.id))
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(and(eq(favorites.userId, userId), isNull(users.deletedAt)));

      const visible = rows.filter(
        ({ offer }) =>
          offer.status !== 'deleted' && !blockedSet.has(offer.authorId)
      );

      const [aggregates, pendingCounts] = await Promise.all([
        loadDriverAggregates(visible.map((r) => r.offer.authorId)),
        loadPendingBookingCounts(visible.map((r) => r.offer.id)),
      ]);

      const mapped = visible.map(({ offer, author, school }) =>
        serializeOfferRow({
          offer,
          author,
          schoolName: school?.name ?? 'Campus',
          aggregate: aggregates.get(offer.authorId),
          pendingRequestsCount: pendingCounts.get(offer.id) ?? 0,
          now,
        })
      );

      return sortFavoriteOffers(mapped, now);
    });
  } catch (error) {
    logger.error('Failed to list favorite offers', { error });
    throw new Error('Unable to load favorite offers.', { cause: error });
  }
}

export interface BackendMaintenanceReport {
  executedAt: string;
  expiredOffers: number;
  expiredBookings: number;
  expiredWaitlist: number;
  clearedOtps: number;
}

/**
 * Expires past offers, stale pending bookings/waitlist rows, and expired OTPs.
 * Designed for idempotent periodic cron execution or admin manual runs.
 */
export async function runBackendMaintenance(
  now = new Date()
): Promise<BackendMaintenanceReport> {
  try {
    return await withDbRetry(async () => {
      const expiredOfferRows = await db
        .update(offers)
        .set({ status: 'expired', updatedAt: now })
        .where(
          and(
            inArray(offers.status, ['open', 'full']),
            lt(offers.departureTime, now)
          )
        )
        .returning({ id: offers.id });

      const deadOffersSubquery = db
        .select({ id: offers.id })
        .from(offers)
        .where(
          or(
            inArray(offers.status, ['expired', 'deleted']),
            lt(offers.departureTime, now)
          )
        );

      const expiredBookingRows = await db
        .update(bookings)
        .set({ status: 'expired', updatedAt: now })
        .where(
          and(
            eq(bookings.status, 'pending'),
            inArray(bookings.offerId, deadOffersSubquery)
          )
        )
        .returning({ id: bookings.id });

      const expiredWaitlistRows = await db
        .update(offerWaitlist)
        .set({ status: 'expired' })
        .where(
          and(
            eq(offerWaitlist.status, 'waiting'),
            inArray(offerWaitlist.offerId, deadOffersSubquery)
          )
        )
        .returning({ id: offerWaitlist.id });

      const clearedOtpRows = await db
        .update(users)
        .set({
          verificationCode: null,
          verificationExpiresAt: null,
          verificationAttempts: 0,
        })
        .where(
          and(
            isNotNull(users.verificationExpiresAt),
            lt(users.verificationExpiresAt, now)
          )
        )
        .returning({ id: users.id });

      return {
        executedAt: now.toISOString(),
        expiredOffers: expiredOfferRows.length,
        expiredBookings: expiredBookingRows.length,
        expiredWaitlist: expiredWaitlistRows.length,
        clearedOtps: clearedOtpRows.length,
      };
    });
  } catch (error) {
    logger.error('Failed to execute backend maintenance', { error });
    throw new Error('Unable to run database maintenance.', { cause: error });
  }
}
