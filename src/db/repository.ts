import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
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
  reports,
  schools,
  users,
} from './schema.ts';
import {
  computeEffectiveOfferStatus,
  computeHaversineKm,
  getMontrealDateString,
  OfferStatus,
  sanitizePublicUser,
  sortFavoriteOffers,
  type WeekdayCode,
} from '../../lib/ridemate-rules.ts';
import type { RideOffer, SeatBooking } from '../../components/types';
import { logger } from '../lib/logger.ts';

let seedPromise: Promise<void> | null = null;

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
  now?: Date;
}): RideOffer {
  const { offer, author, schoolName, aggregate, pendingRequestsCount, now } =
    params;
  const effectiveStatus = computeEffectiveOfferStatus(
    offer.status as OfferStatus,
    offer.departureTime,
    now ?? new Date()
  );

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
    description: offer.description,
    vehicleModel: offer.vehicleModel || 'Véhicule personnel',
    vehicleColor: offer.vehicleColor || '',
    photoUrl: offer.photoUrl ?? null,
    ridePreferences: offer.ridePreferences
      ? offer.ridePreferences.split(',').filter(Boolean)
      : [],
    status: effectiveStatus,
    createdAt: offer.createdAt.toISOString(),
    recurrenceDays: parseRecurrenceDays(offer.recurrenceDays),
    returnOfferId: offer.returnOfferId ?? null,
    seriesId: offer.seriesId ?? null,
    completedAt: offer.completedAt ? offer.completedAt.toISOString() : null,
    estimatedKm: computedKm,
    pendingRequestsCount: pendingRequestsCount ?? 0,
    author: {
      ...sanitizePublicUser({
        id: author.id,
        firstName: author.firstName,
        schoolName: schoolName ?? 'Campus',
        emailVerified: author.emailVerified,
      }),
      avatarUrl: author.avatarUrl ?? null,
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

export async function serializeBookingRow(
  bookingRow: typeof bookings.$inferSelect
): Promise<SeatBooking> {
  const [passengerRows] = await Promise.all([
    db
      .select({ user: users, school: schools })
      .from(users)
      .leftJoin(schools, eq(users.schoolId, schools.id))
      .where(eq(users.id, bookingRow.passengerId))
      .limit(1),
  ]);

  const p = passengerRows[0];
  return {
    id: bookingRow.id,
    offerId: bookingRow.offerId,
    conversationId: bookingRow.conversationId,
    passengerId: bookingRow.passengerId,
    passenger: {
      id: p?.user.id ?? bookingRow.passengerId,
      firstName: p?.user.firstName ?? 'Étudiant',
      schoolName: p?.school?.name ?? 'Campus',
      emailVerified: p?.user.emailVerified ?? false,
      avatarUrl: p?.user.avatarUrl ?? null,
    },
    driverId: bookingRow.driverId,
    seatsRequested: bookingRow.seatsRequested,
    meetingSpotId: bookingRow.meetingSpotId,
    meetingSpotLabel: bookingRow.meetingSpotLabel,
    note: bookingRow.note,
    status: bookingRow.status as SeatBooking['status'],
    cancellationKind:
      (bookingRow.cancellationKind as SeatBooking['cancellationKind']) ?? null,
    reviewedByPassenger: bookingRow.reviewedByPassenger,
    createdAt: bookingRow.createdAt.toISOString(),
    updatedAt: bookingRow.updatedAt.toISOString(),
  };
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
      let udemId: number;
      let polyId: number;
      let hecId: number;

      if (existingSchools.length === 0) {
        const insertedSchools = await db
          .insert(schools)
          .values([
            {
              name: 'Université de Montréal',
              emailDomains: 'umontreal.ca,ridemate.campus',
              campusLocation:
                'Pavillon Roger-Gaudry — 2900 boul. Édouard-Montpetit',
              lat: 45.5017,
              lng: -73.6157,
            },
            {
              name: 'Polytechnique Montréal',
              emailDomains: 'polymtl.ca',
              campusLocation:
                'Pavillon Principal — 2500 chemin de Polytechnique',
              lat: 45.5048,
              lng: -73.6132,
            },
            {
              name: 'HEC Montréal',
              emailDomains: 'hec.ca',
              campusLocation: '3000 chemin de la Côte-Sainte-Catherine',
              lat: 45.5032,
              lng: -73.6203,
            },
            {
              name: 'Université Concordia',
              emailDomains: 'concordia.ca',
              campusLocation: 'Hall Building — 1455 boul. de Maisonneuve O.',
              lat: 45.4972,
              lng: -73.5789,
            },
            {
              name: 'Université McGill',
              emailDomains: 'mcgill.ca,mail.mcgill.ca',
              campusLocation: '845 rue Sherbrooke Ouest',
              lat: 45.5048,
              lng: -73.5772,
            },
            {
              name: 'UQAM',
              emailDomains: 'uqam.ca,courrier.uqam.ca',
              campusLocation:
                'Pavillon Judith-Jasmin — 405 rue Sainte-Catherine E.',
              lat: 45.5137,
              lng: -73.5612,
            },
          ])
          .returning();

        udemId = insertedSchools[0].id;
        polyId = insertedSchools[1].id;
        hecId = insertedSchools[2].id;
      } else {
        const allSchools = await db.select().from(schools);
        udemId = allSchools[0].id;
        polyId = allSchools[1]?.id ?? udemId;
        hecId = allSchools[2]?.id ?? udemId;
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
              [1, 8, 15],
              [2, 8, 0],
              [2, 16, 45],
              [3, 9, 10],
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
          schoolEmail: 'camille.tremblay@umontreal.ca',
          firstName: 'Camille',
          schoolId: udemId,
          role: 'student',
          emailVerified: true,
        },
        {
          uid: 'pilot-driver-malik',
          schoolEmail: 'malik.benali@polymtl.ca',
          firstName: 'Malik',
          schoolId: polyId,
          role: 'student',
          emailVerified: true,
        },
        {
          uid: 'pilot-driver-sophie',
          schoolEmail: 'sophie.gagne@hec.ca',
          firstName: 'Sophie',
          schoolId: hecId,
          role: 'student',
          emailVerified: true,
        },
        {
          uid: 'pilot-driver-thomas',
          schoolEmail: 'thomas.lavoie@umontreal.ca',
          firstName: 'Thomas',
          schoolId: udemId,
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
            set: { firstName: d.firstName },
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
          departure: 'Métro Longueuil–Université-de-Sherbrooke',
          destination: 'Pavillon Roger-Gaudry — Université de Montréal',
          departureLat: 45.5252,
          departureLng: -73.5219,
          destinationLat: 45.5017,
          destinationLng: -73.6157,
          departureTime: futureAt(1, 7, 45),
          seats: 3,
          description:
            'Rendez-vous devant le dépose-minute de la sortie principale du métro Longueuil. Espace pour sacs à dos dans le coffre.',
          vehicleModel: 'Honda Civic 2022',
          vehicleColor: 'Gris métallisé',
          ridePreferences: 'non_fumeur,bagages,musique_calme',
          status: 'open',
        },
        {
          authorId: driverIds['pilot-driver-malik'],
          departure: 'Station Montmorency — Laval',
          destination: 'Pavillon Principal — Polytechnique Montréal',
          departureLat: 45.5586,
          departureLng: -73.7219,
          destinationLat: 45.5048,
          destinationLng: -73.6132,
          departureTime: futureAt(1, 8, 15),
          seats: 2,
          description:
            'Trajet direct par l’autoroute 15 et le boulevard Édouard-Montpetit. Arrivée vers 8 h 50 avant les cours de 9 h.',
          vehicleModel: 'Mazda 3 2021',
          vehicleColor: 'Noir',
          ridePreferences: 'non_fumeur,ponctuel',
          status: 'open',
        },
        {
          authorId: driverIds['pilot-driver-sophie'],
          departure: 'Station REM Brossard — Quartier DIX30',
          destination: 'Édifice Côte-Sainte-Catherine — HEC Montréal',
          departureLat: 45.4422,
          departureLng: -73.4437,
          destinationLat: 45.5032,
          destinationLng: -73.6203,
          departureTime: futureAt(2, 8, 0),
          seats: 4,
          description:
            'Départ du stationnement incitatif près du terminus Brossard. Retour aussi possible en fin d’après-midi (17 h 15).',
          vehicleModel: 'Toyota Corolla Hybride 2023',
          vehicleColor: 'Blanc perle',
          ridePreferences: 'non_fumeur,bagages,detour_flexible',
          status: 'open',
        },
        {
          authorId: driverIds['pilot-driver-thomas'],
          departure: 'Pavillon Roger-Gaudry — Université de Montréal',
          destination: 'Gare Sainte-Thérèse — Rive-Nord',
          departureLat: 45.5017,
          departureLng: -73.6157,
          destinationLat: 45.6401,
          destinationLng: -73.8355,
          departureTime: futureAt(2, 16, 45),
          seats: 2,
          description:
            'Départ du dépose-minute devant le pavillon Roger-Gaudry après le laboratoire. Musique calme, conduite prudente.',
          vehicleModel: 'Subaru Crosstrek 2022',
          vehicleColor: 'Bleu nuit',
          ridePreferences: 'non_fumeur,musique_calme',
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

export async function listAllSchools() {
  try {
    return await withDbRetry(async () => {
      await ensureSeedData();
      return await db.select().from(schools);
    });
  } catch (error) {
    logger.error('Failed to load schools', { error });
    throw new Error('Unable to load campus list.', { cause: error });
  }
}

export async function listPublicOffers(params: {
  viewerId?: number | null;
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

      const upcomingRows = await db
        .select({
          offer: offers,
          author: users,
          school: schools,
        })
        .from(offers)
        .innerJoin(users, eq(offers.authorId, users.id))
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(
          and(
            inArray(offers.status, ['open', 'full']),
            gte(offers.departureTime, now),
            isNull(users.deletedAt)
          )
        )
        .limit(cap);

      const blockedSet = params.viewerId
        ? await getBlockedUserIdsFor(params.viewerId)
        : new Set<number>();

      const depQuery = normalizeFold(params.departure ?? '');
      const destQuery = normalizeFold(params.destination ?? '');
      const dateQuery = (params.date ?? '').trim();

      const filtered = upcomingRows.filter(({ offer }) => {
        if (blockedSet.has(offer.authorId)) return false;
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
  } catch (error) {
    logger.error('Failed to list user offers', { error });
    throw new Error('Unable to load your ride offers.', { cause: error });
  }
}

export async function countRecentConversations(userId: number): Promise<number> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recent = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.initiatorId, userId),
        gte(conversations.createdAt, oneHourAgo)
      )
    );
  return recent.length;
}

export async function listReportsForAdmin() {
  try {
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
  } catch (error) {
    logger.error('Failed to list reports', { error });
    throw new Error('Unable to load moderation reports.', { cause: error });
  }
}

export async function listUserFavoriteOffers(
  userId: number
): Promise<RideOffer[]> {
  try {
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
  } catch (error) {
    logger.error('Failed to list favorite offers', { error });
    throw new Error('Unable to load favorite offers.', { cause: error });
  }
}
