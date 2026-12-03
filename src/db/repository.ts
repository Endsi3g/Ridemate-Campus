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
  getSchoolCategoryLabel,
  groupSchoolsByCategory,
  localizeSchoolName,
  normalizeSchoolCategory,
  OfferStatus,
  sanitizePublicUser,
  sortFavoriteOffers,
} from '../../lib/ridemate-rules.ts';

let seedPromise: Promise<void> | null = null;

export function resetSeedCacheForTests(): void {
  seedPromise = null;
}

export async function ensureSeedData(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const existingSchools = await db.select().from(schools).limit(1);
      let jbmId: number;
      let corbeilId: number;
      let cfpMoulinsId: number;
      let cfpRiverainsId: number;

      if (existingSchools.length === 0) {
        const cssdaDomains =
          'ele.cssda.ca,ele.gouv.qc.ca,ele.cssda.gouv.qc.ca,cssda.gouv.qc.ca,csaffluents.qc.ca';
        const insertedSchools = await db
          .insert(schools)
          .values([
            // Écoles secondaires — Repentigny
            {
              name: 'École secondaire Jean-Baptiste-Meilleur',
              emailDomains: cssdaDomains,
              campusLocation: '777, boulevard Iberville, Repentigny (QC) J5Y 1A2',
              lat: 45.7623,
              lng: -73.4349,
              institutionType: 'secondary',
            },
            {
              name: 'École secondaire Jean-Claude-Crevier',
              emailDomains: cssdaDomains,
              campusLocation: '370, rue Valmont, Repentigny (QC) J5Y 1V4',
              lat: 45.7625,
              lng: -73.4258,
              institutionType: 'secondary',
            },
            {
              name: "École secondaire L'Horizon",
              emailDomains: cssdaDomains,
              campusLocation: '239, boulevard J.-A.-Paré, Repentigny (QC) J6A 5V4',
              lat: 45.7637,
              lng: -73.4778,
              institutionType: 'secondary',
            },
            {
              name: 'École secondaire Félix-Leclerc',
              emailDomains: cssdaDomains,
              campusLocation: '250, boulevard Louis-Philippe-Picard, Repentigny (QC) J5Y 3W9',
              lat: 45.7923,
              lng: -73.4122,
              institutionType: 'secondary',
            },
            // Écoles secondaires — Terrebonne
            {
              name: 'École secondaire Armand-Corbeil',
              emailDomains: cssdaDomains,
              campusLocation: '795, rue John-F.-Kennedy, Terrebonne (QC) J6W 1X2',
              lat: 45.7078,
              lng: -73.6417,
              institutionType: 'secondary',
            },
            {
              name: 'École secondaire des Trois-Saisons',
              emailDomains: cssdaDomains,
              campusLocation: '1658, boulevard des Seigneurs, Terrebonne (QC) J6X 4T1',
              lat: 45.7142,
              lng: -73.6715,
              institutionType: 'secondary',
            },
            {
              name: "École secondaire de l'Odyssée",
              emailDomains: cssdaDomains,
              campusLocation: '2201, rue de la Jonquille, Terrebonne (QC) J6X 0G8',
              lat: 45.7683,
              lng: -73.7262,
              institutionType: 'secondary',
            },
            {
              name: 'École secondaire des Rives',
              emailDomains: cssdaDomains,
              campusLocation: '400, montée Dumais, Terrebonne (QC) J6W 4M8',
              lat: 45.7128,
              lng: -73.5769,
              institutionType: 'secondary',
            },
            {
              name: 'École secondaire du Havre',
              emailDomains: cssdaDomains,
              campusLocation: '2471, chemin Gascon, Terrebonne (QC) J6X 4H3',
              lat: 45.7223,
              lng: -73.6627,
              institutionType: 'secondary',
            },
            {
              name: 'École secondaire de la Rive-Nord',
              emailDomains: cssdaDomains,
              campusLocation: '310, montée de la Mascotte, Terrebonne (QC) J7M 2H3',
              lat: 45.7911,
              lng: -73.7658,
              institutionType: 'secondary',
            },
            // Écoles secondaires — Mascouche
            {
              name: 'École secondaire Le Prélude',
              emailDomains: cssdaDomains,
              campusLocation: '2995, avenue des Ancêtres, Mascouche (QC) J7K 1X6',
              lat: 45.7457,
              lng: -73.603,
              institutionType: 'secondary',
            },
            {
              name: 'École secondaire du Coteau',
              emailDomains: cssdaDomains,
              campusLocation: "2121, rue de l'Alizé, Mascouche (QC) J7K 0T2",
              lat: 45.7488,
              lng: -73.6359,
              institutionType: 'secondary',
            },
            {
              name: "École secondaire L'Impact",
              emailDomains: cssdaDomains,
              campusLocation: '815, rue Bombardier, Mascouche (QC) J7K 1X9',
              lat: 45.7401,
              lng: -73.5923,
              institutionType: 'secondary',
            },
            // Écoles secondaires — L'Assomption
            {
              name: 'École secondaire Paul-Arseneau',
              emailDomains: cssdaDomains,
              campusLocation: "170, boulevard Hector-Papin, L'Assomption (QC) J5W 3L1",
              lat: 45.8206,
              lng: -73.4318,
              institutionType: 'secondary',
            },
            {
              name: "École secondaire de l'Amitié",
              emailDomains: cssdaDomains,
              campusLocation: "1600, boulevard de l'Ange-Gardien Nord, L'Assomption (QC) J5W 4T4",
              lat: 45.8559,
              lng: -73.4352,
              institutionType: 'secondary',
            },
            // Centres de formation professionnelle (CFP)
            {
              name: 'CFP des Moulins',
              emailDomains: cssdaDomains,
              campusLocation: '2525, boulevard des Entreprises, Terrebonne (QC) J6X 4J9',
              lat: 45.7226,
              lng: -73.704,
              institutionType: 'cfp',
            },
            {
              name: 'CFP des Moulins — Édifice des Industries',
              emailDomains: cssdaDomains,
              campusLocation: '3275, avenue de la Gare, Mascouche (QC) J7K 0R5',
              lat: 45.7199,
              lng: -73.5859,
              institutionType: 'cfp',
            },
            {
              name: 'CFP des Riverains',
              emailDomains: cssdaDomains,
              campusLocation: '120, rue Valmont, Repentigny (QC) J5Y 1N9',
              lat: 45.7635,
              lng: -73.4338,
              institutionType: 'cfp',
            },
            // Centres d'éducation des adultes (CEA / FGA)
            {
              name: "Centre l'Avenir (CEA)",
              emailDomains: cssdaDomains,
              campusLocation: '508, montée Masson, Terrebonne (QC) J6W 2Z3',
              lat: 45.6963,
              lng: -73.6357,
              institutionType: 'cea',
            },
            {
              name: 'Centre la Croisée (CEA)',
              emailDomains: cssdaDomains,
              campusLocation: '777, boulevard Iberville, aile C, Repentigny (QC) J5Y 1A2',
              lat: 45.7623,
              lng: -73.4349,
              institutionType: 'cea',
            },
          ])
          .returning();

        jbmId = insertedSchools[0].id;
        corbeilId = insertedSchools[4].id;
        cfpMoulinsId = insertedSchools[15].id;
        cfpRiverainsId = insertedSchools[17].id;
      } else {
        const allSchools = await db.select().from(schools);
        jbmId = allSchools[0].id;
        corbeilId = allSchools[4]?.id ?? jbmId;
        cfpMoulinsId = allSchools[15]?.id ?? jbmId;
        cfpRiverainsId = allSchools[17]?.id ?? jbmId;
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

      // Seed pilot CSSDA drivers (real records in PostgreSQL for initial CSSDA pilot)
      const seedDrivers = [
        {
          uid: 'pilot-driver-camille',
          schoolEmail: 'camille.tremblay@ele.cssda.ca',
          firstName: 'Camille',
          schoolId: jbmId,
          role: 'student',
          emailVerified: true,
        },
        {
          uid: 'pilot-driver-malik',
          schoolEmail: 'malik.benali@ele.cssda.ca',
          firstName: 'Malik',
          schoolId: cfpMoulinsId,
          role: 'student',
          emailVerified: true,
        },
        {
          uid: 'pilot-driver-sophie',
          schoolEmail: 'sophie.gagne@ele.gouv.qc.ca',
          firstName: 'Sophie',
          schoolId: corbeilId,
          role: 'student',
          emailVerified: true,
        },
        {
          uid: 'pilot-driver-thomas',
          schoolEmail: 'thomas.lavoie@ele.gouv.qc.ca',
          firstName: 'Thomas',
          schoolId: cfpRiverainsId,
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
          departure: 'Gare Repentigny — Exo',
          destination: 'École secondaire Jean-Baptiste-Meilleur — Repentigny',
          departureLat: 45.7545,
          departureLng: -73.4694,
          destinationLat: 45.7623,
          destinationLng: -73.4349,
          departureTime: futureAt(1, 7, 45),
          seats: 3,
          description:
            'Départ devant le dépose-minute de la gare de Repentigny vers J.-B.-Meilleur / Centre la Croisée. Place pour sacs dans le coffre.',
          vehicleModel: 'Honda Civic 2022',
          vehicleColor: 'Gris métallisé',
          ridePreferences: 'non_fumeur,bagages,musique_calme',
          status: 'open',
        },
        {
          authorId: driverIds['pilot-driver-malik'],
          departure: 'Terminus Terrebonne — Rue de la Croisée',
          destination: 'CFP des Moulins — Terrebonne',
          departureLat: 45.7124,
          departureLng: -73.6584,
          destinationLat: 45.7226,
          destinationLng: -73.704,
          departureTime: futureAt(1, 8, 15),
          seats: 2,
          description:
            'Trajet direct par le boulevard des Entreprises pour les ateliers de 8 h 30 au CFP des Moulins.',
          vehicleModel: 'Mazda 3 2021',
          vehicleColor: 'Noir',
          ridePreferences: 'non_fumeur,ponctuel',
          status: 'open',
        },
        {
          authorId: driverIds['pilot-driver-sophie'],
          departure: 'Gare Mascouche — Exo',
          destination: 'École secondaire Armand-Corbeil — Terrebonne',
          departureLat: 45.7253,
          departureLng: -73.5975,
          destinationLat: 45.7078,
          destinationLng: -73.6417,
          departureTime: futureAt(2, 8, 0),
          seats: 4,
          description:
            'Départ du stationnement incitatif de la gare Mascouche. Arrêt possible près de l’École secondaire des Rives.',
          vehicleModel: 'Toyota Corolla Hybride 2023',
          vehicleColor: 'Blanc perle',
          ridePreferences: 'non_fumeur,bagages,detour_flexible',
          status: 'open',
        },
        {
          authorId: driverIds['pilot-driver-thomas'],
          departure: 'CFP des Riverains — Repentigny',
          destination: 'Centre-ville L’Assomption — Boul. de l’Ange-Gardien',
          departureLat: 45.7635,
          departureLng: -73.4338,
          destinationLat: 45.8271,
          destinationLng: -73.4227,
          departureTime: futureAt(2, 16, 45),
          seats: 2,
          description:
            'Retour en fin d’après-midi du CFP des Riverains vers L’Assomption (secteur Paul-Arseneau).',
          vehicleModel: 'Subaru Crosstrek 2022',
          vehicleColor: 'Bleu nuit',
          ridePreferences: 'non_fumeur,musique_calme',
          status: 'open',
        },
        {
          authorId: driverIds['pilot-driver-camille'],
          departure: 'Métro Radisson — Terminus Est (Montréal)',
          destination: 'École secondaire Le Prélude — Mascouche',
          departureLat: 45.5892,
          departureLng: -73.5396,
          destinationLat: 45.7457,
          destinationLng: -73.603,
          departureTime: futureAt(3, 8, 10),
          seats: 3,
          description:
            'Je pars de Radisson via la 40 et la 25 vers Mascouche. Parfait pour les élèves/stagiaires du secteur Le Prélude.',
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
      const rows = await db.select().from(schools);
      const enriched = rows.map((s) => {
        const category = normalizeSchoolCategory(s.institutionType, s.name);
        return {
          ...s,
          nameFr: s.name,
          nameEn: localizeSchoolName(s.name, 'en'),
          category,
          categoryLabel: getSchoolCategoryLabel(category, 'fr'),
        };
      });
      return groupSchoolsByCategory(enriched, 'fr').flatMap((g) => g.schools);
    });
  } catch (error) {
    console.error('Failed to load schools:', error);
    throw new Error('Unable to load campus list.', { cause: error });
  }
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

export async function listPublicOffers(params: {
  viewerId?: number | null;
  viewerSchoolId?: number | null;
  sameSchoolOnly?: boolean;
  schoolId?: number | null;
  minSeats?: number | null;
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
      .filter(({ offer, author }) => {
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
          schoolName: resolvePublicAuthorSchoolName(author, school),
          emailVerified: author.emailVerified,
        }),
      }));
    });
  } catch (error) {
    console.error('Failed to list public offers:', error);
    throw new Error('Unable to load ride offers.', { cause: error });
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
    console.error('Failed to load blocked users details:', error);
    throw new Error('Unable to load blocked users.', { cause: error });
  }
}

export async function listUserConversationsWithPeers(userId: number) {
  try {
    return await withDbRetry(async () => {
      const blockedSet = await getBlockedUserIdsFor(userId);

      const rows = await db
        .select({
          conversation: conversations,
          offer: offers,
        })
        .from(conversations)
        .innerJoin(offers, eq(conversations.offerId, offers.id))
        .where(
          or(
            eq(conversations.initiatorId, userId),
            eq(offers.authorId, userId)
          )
        )
        .orderBy(desc(conversations.createdAt));

      if (rows.length === 0) return [];

      const peerIds = [
        ...new Set(
          rows.map((row) =>
            row.conversation.initiatorId === userId
              ? row.offer.authorId
              : row.conversation.initiatorId
          )
        ),
      ];
      const convIds = rows.map((row) => row.conversation.id);

      const [peerRows, msgRows] = await Promise.all([
        db
          .select({ user: users, school: schools })
          .from(users)
          .leftJoin(schools, eq(users.schoolId, schools.id))
          .where(inArray(users.id, peerIds)),
        db
          .select()
          .from(messages)
          .where(inArray(messages.conversationId, convIds))
          .orderBy(desc(messages.sentAt)),
      ]);

      const peerMap = new Map(peerRows.map((p) => [p.user.id, p]));
      const latestMessageByConv = new Map<number, (typeof msgRows)[number]>();
      for (const m of msgRows) {
        if (!latestMessageByConv.has(m.conversationId)) {
          latestMessageByConv.set(m.conversationId, m);
        }
      }

      const results = rows.map((row) => {
        const peerId =
          row.conversation.initiatorId === userId
            ? row.offer.authorId
            : row.conversation.initiatorId;
        const peer = peerMap.get(peerId);
        const lastMsg = latestMessageByConv.get(row.conversation.id) ?? null;

        return {
          id: row.conversation.id,
          offerId: row.offer.id,
          createdAt: row.conversation.createdAt.toISOString(),
          isBlocked: blockedSet.has(peerId),
          offer: {
            id: row.offer.id,
            departure: row.offer.departure,
            destination: row.offer.destination,
            departureTime: row.offer.departureTime.toISOString(),
            seats: row.offer.seats,
            status: row.offer.status,
            authorId: row.offer.authorId,
          },
          peer: peer
            ? sanitizePublicUser({
                id: peer.user.id,
                firstName: peer.user.firstName,
                schoolName: resolvePublicAuthorSchoolName(peer.user, peer.school),
              })
            : { id: peerId, firstName: 'Étudiant', schoolName: 'Campus' },
          lastMessage: lastMsg
            ? {
                id: lastMsg.id,
                body: lastMsg.body,
                senderId: lastMsg.senderId,
                sentAt: lastMsg.sentAt.toISOString(),
              }
            : null,
        };
      });

      results.sort((a, b) => {
        const ta = new Date(a.lastMessage?.sentAt ?? a.createdAt).getTime();
        const tb = new Date(b.lastMessage?.sentAt ?? b.createdAt).getTime();
        return tb - ta;
      });

      return results;
    });
  } catch (error) {
    console.error('Failed to list user conversations:', error);
    throw new Error('Unable to load conversations.', { cause: error });
  }
}

export async function listUserOwnOffers(userId: number) {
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
    });
  } catch (error) {
    console.error('Failed to list user offers:', error);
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
    const rows = await withDbRetry(() =>
      db
        .select({
          report: reports,
          reporter: users,
        })
        .from(reports)
        .innerJoin(users, eq(reports.authorId, users.id))
        .orderBy(desc(reports.createdAt))
    );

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
    });
  } catch (error) {
    console.error('Failed to list favorite offers:', error);
    throw new Error('Unable to load favorite offers.', { cause: error });
  }
}
