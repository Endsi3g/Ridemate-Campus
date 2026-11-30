import { and, desc, eq, gte, inArray, isNull, like, or } from 'drizzle-orm';
import { db, withDbRetry } from './index.ts';
import {
  blocks,
  conversations,
  favorites,
  messages,
  offers,
  reports,
  schools,
  users,
} from './schema.ts';
import {
  computeEffectiveOfferStatus,
  OfferStatus,
  sanitizePublicUser,
  sortFavoriteOffers,
} from '../../lib/ridemate-rules.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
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
              campusLocation: 'Pavillon Roger-Gaudry — 2900 boul. Édouard-Montpetit',
              lat: 45.5017,
              lng: -73.6157,
            },
            {
              name: 'Polytechnique Montréal',
              emailDomains: 'polymtl.ca',
              campusLocation: 'Pavillon Principal — 2500 chemin de Polytechnique',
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
              campusLocation: 'Pavillon Judith-Jasmin — 405 rue Sainte-Catherine E.',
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
        // Ensure pilot campus offers stay upcoming when testing on future dates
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

      // Seed pilot student drivers (real records in Cloud SQL for initial campus pilot)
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

      // Create upcoming future dates relative to current time so offers never appear expired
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
        {
          authorId: driverIds['pilot-driver-camille'],
          departure: 'Gare de banlieue Saint-Bruno / Promenades',
          destination: 'Campus MIL — Université de Montréal',
          departureLat: 45.5313,
          departureLng: -73.3526,
          destinationLat: 45.5227,
          destinationLng: -73.6194,
          departureTime: futureAt(3, 9, 10),
          seats: 3,
          description:
            'Je passe par la 116 puis le pont Jacques-Cartier. Parfait pour les cours de 10 h au Campus MIL.',
          vehicleModel: 'Hyundai Kona 2023',
          vehicleColor: 'Argent',
          ridePreferences: 'non_fumeur,bagages',
          status: 'open',
        },
      ]);
    } catch (error) {
      seedPromise = null;
      console.error('Seed check error:', error);
    }
  })();

  return seedPromise;
}

export async function getBlockedUserIdsFor(userId: number): Promise<Set<number>> {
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
    console.error('Failed to query blocks:', error);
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
    console.error('Failed to load schools:', error);
    throw new Error('Unable to load campus list.', { cause: error });
  }
}

export async function listPublicOffers(params: {
  viewerId?: number | null;
  departure?: string;
  destination?: string;
  date?: string;
}) {
  try {
    return await withDbRetry(async () => {
      await ensureSeedData();
      const now = new Date();

      // Auto-expire past open offers in DB (F4)
      const allOpen = await db
        .select({
          offer: offers,
          author: users,
          school: schools,
        })
        .from(offers)
        .innerJoin(users, eq(offers.authorId, users.id))
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(and(eq(offers.status, 'open'), isNull(users.deletedAt)));

    const expiredIds: number[] = [];
    const activeRows = [];

    for (const row of allOpen) {
      const effective = computeEffectiveOfferStatus(
        row.offer.status as OfferStatus,
        row.offer.departureTime,
        now
      );
      if (effective === 'expired') {
        expiredIds.push(row.offer.id);
      } else {
        activeRows.push(row);
      }
    }

    if (expiredIds.length > 0) {
      await db
        .update(offers)
        .set({ status: 'expired' })
        .where(inArray(offers.id, expiredIds));
    }

    const blockedSet = params.viewerId
      ? await getBlockedUserIdsFor(params.viewerId)
      : new Set<number>();

    const depQuery = (params.departure ?? '').trim().toLowerCase();
    const destQuery = (params.destination ?? '').trim().toLowerCase();
    const dateQuery = (params.date ?? '').trim();

    return activeRows
      .filter(({ offer }) => {
        if (blockedSet.has(offer.authorId)) return false;
        if (depQuery && !offer.departure.toLowerCase().includes(depQuery)) {
          return false;
        }
        if (destQuery && !offer.destination.toLowerCase().includes(destQuery)) {
          return false;
        }
        if (dateQuery) {
          const d = new Date(offer.departureTime);
          const yyyy = d.getFullYear();
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          if (`${yyyy}-${mm}-${dd}` !== dateQuery) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(a.offer.departureTime).getTime() -
          new Date(b.offer.departureTime).getTime()
      )
      .map(({ offer, author, school }) => ({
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
        status: offer.status as OfferStatus,
        createdAt: offer.createdAt.toISOString(),
        author: sanitizePublicUser({
          id: author.id,
          firstName: author.firstName,
          schoolName: school?.name ?? 'Campus',
          emailVerified: author.emailVerified,
        }),
      }));
    });
  } catch (error) {
    console.error('Failed to list public offers:', error);
    throw new Error('Unable to load ride offers.', { cause: error });
  }
}

export async function listUserOwnOffers(userId: number) {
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

    return rows
      .filter((r) => r.offer.status !== 'deleted')
      .map(({ offer, author, school }) => {
        const effectiveStatus = computeEffectiveOfferStatus(
          offer.status as OfferStatus,
          offer.departureTime,
          now
        );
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
          author: sanitizePublicUser({
            id: author.id,
            firstName: author.firstName,
            schoolName: school?.name ?? 'Campus',
            emailVerified: author.emailVerified,
          }),
        };
      });
  } catch (error) {
    console.error('Failed to list user offers:', error);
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
    console.error('Failed to list reports:', error);
    throw new Error('Unable to load moderation reports.', { cause: error });
  }
}

export async function listUserFavoriteOffers(userId: number) {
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

    const mapped = rows
      .filter(
        ({ offer }) =>
          offer.status !== 'deleted' && !blockedSet.has(offer.authorId)
      )
      .map(({ offer, author, school }) => {
        const effectiveStatus = computeEffectiveOfferStatus(
          offer.status as OfferStatus,
          offer.departureTime,
          now
        );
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
          author: sanitizePublicUser({
            id: author.id,
            firstName: author.firstName,
            schoolName: school?.name ?? 'Campus',
            emailVerified: author.emailVerified,
          }),
        };
      });

    return sortFavoriteOffers(mapped, now);
  } catch (error) {
    console.error('Failed to list favorite offers:', error);
    throw new Error('Unable to load favorite offers.', { cause: error });
  }
}
