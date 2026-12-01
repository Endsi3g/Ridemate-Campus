import type {
  AdminReportItem,
  BlockedUserItem,
  ChatMessage,
  ConversationSummary,
  CorridorAlertItem,
  DemoPersonaId,
  DriverPastRide,
  DriverReview,
  DriverTrackRecord,
  GroundingCampusInfoResult,
  GroundingMeetingSpotsResult,
  NurturingStep,
  OfferSearchFilters,
  PlannedRouteSummary,
  PublicAuthor,
  RideOffer,
  SchoolItem,
  SeatBooking,
  UserProfile,
  VerifiedSchoolCandidate,
} from '@/components/types';
import {
  ApiError,
  type CreateBookingPayload,
  type CreateOfferPayload,
  type PlanRoutePayload,
  type RideMateApiClient,
  type SessionPayload,
  type UpdateOfferPayload,
  type UpdateProfilePayload,
} from '@/lib/api/types';
import {
  ADMIN_EMAILS,
  applyBookingTransition,
  canLeaveVerifiedReview,
  canStartConversation,
  classifyCancellationTiming,
  computeEffectiveOfferStatus,
  DEFAULT_ALLOWED_DOMAINS,
  estimateOfferDistanceKm,
  filterAndSortOffersAdvanced,
  findMatchingSpotCoords,
  formatSafetyCaseReference,
  generateVerificationCode,
  isAuthorizedSchoolEmail,
  isValidEmailAddress,
  MAX_SEATS,
  normalizeEmail,
  sanitizePublicUser,
  sanitizeRidePreferences,
  sortFavoriteOffers,
  stripDiacritics,
  validateBookingRequest,
  validateOfferInput,
  validatePhotoDataUrl,
  type BookingTransitionAction,
  type Locale,
  type ReportReason,
  type ReportTargetType,
  type WeekdayCode,
} from '@/lib/ridemate-rules';
import {
  appendMockEvent,
  consumeFailNextRequest,
  getResilienceSettings,
  loadMockStore,
  resetMockStore,
  saveMockStore,
  updateResilienceSettings,
  type MockStoreSnapshot,
} from './store';
import {
  buildOfflinePlannedRoute,
  type StoredMockOffer,
  type StoredMockUser,
} from './seed-data';
import { formatRideDate } from '@/lib/i18n';

const PERSONA_USER_IDS: Record<DemoPersonaId, number | null> = {
  alex: 101,
  camille: 102,
  nadia: 106,
  admin: 109,
  guest: null,
};

const WEEKDAY_INDEX: Record<WeekdayCode, number> = {
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
};

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function applyResilienceGate(options?: { allowOffline?: boolean }): Promise<void> {
  const cfg = getResilienceSettings();
  if (cfg.latencyMs > 0) {
    await sleep(cfg.latencyMs);
  }
  if (cfg.offlineMode && !options?.allowOffline) {
    throw new ApiError('Simulated offline mode active', {
      code: 'offline',
      status: 0,
      isOffline: true,
    });
  }
  if (consumeFailNextRequest()) {
    throw new ApiError('Simulated transient network error', {
      code: 'simulated_network_error',
      status: 503,
    });
  }
}

function getBlockedSetFor(store: MockStoreSnapshot, userId: number | null): Set<number> {
  const set = new Set<number>();
  if (!userId) return set;
  for (const b of store.blocks) {
    if (b.authorId === userId) set.add(b.blockedId);
    if (b.blockedId === userId) set.add(b.authorId);
  }
  return set;
}

function isBlockedEitherWay(
  store: MockStoreSnapshot,
  userA: number,
  userB: number
): boolean {
  return store.blocks.some(
    (b) =>
      (b.authorId === userA && b.blockedId === userB) ||
      (b.authorId === userB && b.blockedId === userA)
  );
}

function computeAuthorStats(store: MockStoreSnapshot, user: StoredMockUser): PublicAuthor {
  const driverReviews = store.reviews.filter((r) => r.driverId === user.id);
  const completedBookings = store.bookings.filter(
    (b) => b.driverId === user.id && b.status === 'completed'
  ).length;
  const pastOffers = store.offers.filter(
    (o) =>
      o.authorId === user.id &&
      (o.completedAt !== null && o.completedAt !== undefined)
  ).length;

  const reviewCount = driverReviews.length;
  const rating =
    reviewCount > 0
      ? Math.round(
          (driverReviews.reduce((acc, r) => acc + r.rating, 0) / reviewCount) * 10
        ) / 10
      : undefined;

  const baseCompleted =
    user.id === 102
      ? 28
      : user.id === 103
        ? 19
        : user.id === 104
          ? 24
          : user.id === 105
            ? 15
            : user.id === 107
              ? 11
              : user.id === 108
                ? 9
                : 0;

  return sanitizePublicUser({
    id: user.id,
    firstName: user.firstName,
    schoolName: user.schoolName,
    emailVerified: user.emailVerified,
    avatarUrl: user.avatarUrl,
    rating,
    reviewCount,
    completedRides: baseCompleted + completedBookings + pastOffers,
  });
}

function hydrateOffer(store: MockStoreSnapshot, raw: StoredMockOffer): RideOffer {
  const authorRow = store.users.find((u) => u.id === raw.authorId);
  const author: PublicAuthor = authorRow
    ? computeAuthorStats(store, authorRow)
    : {
        id: raw.authorId,
        firstName: 'Étudiant',
        schoolName: 'Campus',
        emailVerified: false,
      };
  const pendingRequestsCount = store.bookings.filter(
    (b) => b.offerId === raw.id && b.status === 'pending'
  ).length;

  return {
    id: raw.id,
    authorId: raw.authorId,
    departure: raw.departure,
    destination: raw.destination,
    departureLat: raw.departureLat,
    departureLng: raw.departureLng,
    destinationLat: raw.destinationLat,
    destinationLng: raw.destinationLng,
    departureTime: raw.departureTime,
    seats: raw.seats,
    description: raw.description,
    vehicleModel: raw.vehicleModel || 'Véhicule personnel',
    vehicleColor: raw.vehicleColor || '',
    photoUrl: raw.photoUrl,
    ridePreferences: [...raw.ridePreferences],
    status: computeEffectiveOfferStatus(raw.status, raw.departureTime),
    createdAt: raw.createdAt,
    author,
    recurrenceDays: raw.recurrenceDays ? [...raw.recurrenceDays] : undefined,
    returnOfferId: raw.returnOfferId ?? null,
    seriesId: raw.seriesId ?? null,
    completedAt: raw.completedAt ?? null,
    estimatedKm: raw.estimatedKm ?? estimateOfferDistanceKm(raw),
    pendingRequestsCount,
  };
}

function requireActiveUser(store: MockStoreSnapshot): StoredMockUser {
  if (!store.activeUserId) {
    throw new ApiError('Authentication required', {
      code: 'unauthorized',
      status: 401,
    });
  }
  const user = store.users.find(
    (u) => u.id === store.activeUserId && !u.deletedAt
  );
  if (!user) {
    throw new ApiError('Session expired', {
      code: 'unauthorized',
      status: 401,
    });
  }
  return user;
}

function buildBlockedList(
  store: MockStoreSnapshot,
  userId: number | null
): BlockedUserItem[] {
  if (!userId) return [];
  return store.blocks
    .filter((b) => b.authorId === userId)
    .map((b) => {
      const target = store.users.find((u) => u.id === b.blockedId);
      return {
        id: b.blockedId,
        firstName: target?.firstName ?? 'Utilisateur',
        schoolName: target?.schoolName ?? 'Campus',
      };
    });
}

function buildSessionPayload(store: MockStoreSnapshot): SessionPayload {
  const user = store.activeUserId
    ? store.users.find((u) => u.id === store.activeUserId && !u.deletedAt) ?? null
    : null;
  const cleanUser: UserProfile | null = user
    ? {
        id: user.id,
        uid: user.uid,
        schoolEmail: user.schoolEmail,
        firstName: user.firstName,
        schoolId: user.schoolId,
        schoolName: user.schoolName,
        role: user.role,
        authProvider: user.authProvider,
        avatarUrl: user.avatarUrl ?? null,
        commuteRole: user.commuteRole ?? 'both',
        nurturingOptIn: user.nurturingOptIn ?? true,
        emailVerified: user.emailVerified,
        vehicleModel: user.vehicleModel ?? '',
        vehicleColor: user.vehicleColor ?? '',
        defaultSeats: user.defaultSeats ?? 3,
        preferredAmenities: user.preferredAmenities ?? [],
        bio: user.bio ?? '',
        memberSince: user.memberSince ?? '2026',
      }
    : null;
  return {
    token: cleanUser ? `rm_mock_${cleanUser.uid}` : null,
    user: cleanUser,
    schools: structuredClone(store.schools),
    blockedUsers: buildBlockedList(store, cleanUser?.id ?? null),
  };
}

function buildNurturingSequence(
  locale: Locale,
  enrolled: boolean
): NurturingStep[] {
  if (locale === 'en') {
    return [
      {
        step: 1,
        dayOffset: 0,
        title: 'Welcome to RideMate Campus',
        summary: 'Quick overview of verified corridors, non-profit SAAQ rules, and safe pickup spots.',
        status: enrolled ? 'sent' : 'scheduled',
      },
      {
        step: 2,
        dayOffset: 2,
        title: 'Most active commutes at your campus',
        summary: 'Curated morning and late-afternoon rides leaving from STM and REM stations.',
        status: 'scheduled',
      },
      {
        step: 3,
        dayOffset: 5,
        title: 'Tips for smooth seat confirmations',
        summary: 'How to share a recurring schedule or save favorite drivers for the semester.',
        status: 'scheduled',
      },
      {
        step: 4,
        dayOffset: 10,
        title: 'Weekly campus digest',
        summary: 'One concise weekly recap of open seats along your preferred corridor.',
        status: 'scheduled',
      },
    ];
  }
  return [
    {
      step: 1,
      dayOffset: 0,
      title: 'Bienvenue sur RideMate Campus',
      summary: 'Aperçu rapide des corridors vérifiés, du cadre non lucratif SAAQ et des points de rencontre.',
      status: enrolled ? 'sent' : 'scheduled',
    },
    {
      step: 2,
      dayOffset: 2,
      title: 'Corridors les plus actifs de votre campus',
      summary: 'Sélection des départs matinaux et retours en fin de journée depuis les stations STM et REM.',
      status: 'scheduled',
    },
    {
      step: 3,
      dayOffset: 5,
      title: 'Astuces pour des réservations rapides',
      summary: 'Publier un trajet récurrent hebdomadaire ou suivre vos conducteurs favoris.',
      status: 'scheduled',
    },
    {
      step: 4,
      dayOffset: 10,
      title: 'Résumé hebdomadaire de votre campus',
      summary: 'Un seul courriel concis par semaine avec les places libres sur votre axe.',
      status: 'scheduled',
    },
  ];
}

function computeNextDateForWeekday(baseDate: Date, weekday: WeekdayCode): Date {
  const targetDay = WEEKDAY_INDEX[weekday];
  const candidate = new Date(baseDate.getTime());
  const currentDay = candidate.getDay();
  let diff = targetDay - currentDay;
  if (diff <= 0) diff += 7;
  candidate.setDate(candidate.getDate() + diff);
  return candidate;
}

export class MockApiClient implements RideMateApiClient {
  readonly mode = 'mock' as const;

  async getSession(): Promise<SessionPayload> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    return buildSessionPayload(store);
  }

  async signInPilot(): Promise<{ token: string; user: UserProfile }> {
    await applyResilienceGate();
    const store = loadMockStore();
    store.activeUserId = 101;
    appendMockEvent(store, 'auth', 'pilot_signin', 'Signed in as Alex Roy (UdeM)');
    saveMockStore(store);
    const session = buildSessionPayload(store);
    return { token: session.token!, user: session.user! };
  }

  async signInOAuth(
    provider: 'google' | 'apple'
  ): Promise<{ token: string; user: UserProfile }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const uid = `mock_${provider}_student`;
    let existing = store.users.find((u) => u.uid === uid && !u.deletedAt);
    if (!existing) {
      const id = ++store.nextIds.users;
      existing = {
        id,
        uid,
        schoolEmail:
          provider === 'google'
            ? 'sarah.tremblay@concordia.ca'
            : 'olivier.roy@umontreal.ca',
        firstName: provider === 'google' ? 'Sarah' : 'Olivier',
        schoolId: provider === 'google' ? 4 : 1,
        schoolName:
          provider === 'google'
            ? 'Université Concordia'
            : 'Université de Montréal',
        role: 'student',
        authProvider: provider,
        commuteRole: 'both',
        nurturingOptIn: true,
        emailVerified: true,
        defaultSeats: 3,
        preferredAmenities: ['non_fumeur'],
        memberSince: 'Nov 2026',
      };
      store.users.push(existing);
    }
    store.activeUserId = existing.id;
    appendMockEvent(store, 'auth', `oauth_${provider}`, `Signed in as ${existing.firstName}`);
    saveMockStore(store);
    const session = buildSessionPayload(store);
    return { token: session.token!, user: session.user! };
  }

  async requestEmailVerification(params: {
    email: string;
    firstName?: string;
    schoolId?: number | null;
    commuteRole?: 'driver' | 'passenger' | 'both';
    nurturingOptIn?: boolean;
    locale?: Locale;
  }): Promise<{
    ok: boolean;
    codeSent: boolean;
    isCampusDomain: boolean;
    previewCode?: string;
  }> {
    await applyResilienceGate();
    const email = normalizeEmail(params.email);
    if (!isValidEmailAddress(email)) {
      throw new ApiError('Invalid email address', {
        code: 'invalid_email',
        status: 400,
      });
    }
    const store = loadMockStore();
    const allDomains = [
      ...DEFAULT_ALLOWED_DOMAINS,
      ...store.schools.flatMap((s) =>
        s.emailDomains
          .split(',')
          .map((d) => d.trim().toLowerCase())
          .filter(Boolean)
      ),
    ];
    const domainCheck = isAuthorizedSchoolEmail(email, allDomains);
    const code = generateVerificationCode();
    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
    const uid = `school_${email}`;
    const chosenSchool =
      store.schools.find((s) => s.id === params.schoolId) ?? store.schools[0];

    let user = store.users.find((u) => u.uid === uid && !u.deletedAt);
    if (!user) {
      const id = ++store.nextIds.users;
      const inferredFirst =
        params.firstName?.trim() ||
        email.split('@')[0].split('.')[0].replace(/^\w/, (c) => c.toUpperCase());
      user = {
        id,
        uid,
        schoolEmail: email,
        firstName: inferredFirst,
        schoolId: chosenSchool?.id ?? 1,
        schoolName: chosenSchool?.name ?? 'Université de Montréal',
        role: ADMIN_EMAILS.includes(email) ? 'admin' : 'student',
        authProvider: 'email',
        commuteRole: params.commuteRole ?? 'both',
        nurturingOptIn: params.nurturingOptIn ?? true,
        emailVerified: domainCheck.valid,
        defaultSeats: 3,
        preferredAmenities: ['non_fumeur'],
        verificationCode: code,
        verificationExpiresAt: expiresAt,
        memberSince: 'Nov 2026',
      };
      store.users.push(user);
    } else {
      if (params.firstName?.trim()) user.firstName = params.firstName.trim();
      if (chosenSchool) {
        user.schoolId = chosenSchool.id;
        user.schoolName = chosenSchool.name;
      }
      user.verificationCode = code;
      user.verificationExpiresAt = expiresAt;
    }

    if (params.nurturingOptIn !== false) {
      const existingLead = store.nurturingLeads.find((l) => l.email === email);
      if (!existingLead) {
        store.nurturingLeads.push({
          email,
          firstName: user.firstName,
          schoolName: user.schoolName ?? 'Campus',
          commuteRole: user.commuteRole ?? 'both',
          locale: params.locale ?? 'fr',
          createdAt: new Date().toISOString(),
        });
      }
    }

    appendMockEvent(store, 'auth', 'email_code_requested', `Code generated for ${email}`);
    saveMockStore(store);

    return {
      ok: true,
      codeSent: true,
      isCampusDomain: domainCheck.valid,
      previewCode: code,
    };
  }

  async verifyEmailCode(params: {
    email: string;
    code: string;
  }): Promise<{ token: string; user: UserProfile }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const email = normalizeEmail(params.email);
    const uid = `school_${email}`;
    const user = store.users.find((u) => u.uid === uid && !u.deletedAt);
    if (
      !user ||
      !user.verificationCode ||
      user.verificationCode !== params.code.trim() ||
      (user.verificationExpiresAt &&
        new Date(user.verificationExpiresAt).getTime() < Date.now())
    ) {
      throw new ApiError('Invalid or expired verification code', {
        code: 'invalid_code',
        status: 400,
      });
    }

    user.emailVerified = true;
    user.verificationCode = null;
    user.verificationExpiresAt = null;
    store.activeUserId = user.id;
    appendMockEvent(store, 'auth', 'email_verified', `${user.firstName} verified`);
    saveMockStore(store);

    const session = buildSessionPayload(store);
    return { token: session.token!, user: session.user! };
  }

  async signOut(): Promise<void> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    store.activeUserId = null;
    appendMockEvent(store, 'auth', 'sign_out', 'Switched to visitor mode');
    saveMockStore(store);
  }

  async updateProfile(
    payload: UpdateProfilePayload
  ): Promise<{ user: UserProfile }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);

    if (payload.firstName !== undefined) {
      const trimmed = payload.firstName.trim();
      if (trimmed.length < 1 || trimmed.length > 60) {
        throw new ApiError('First name must be 1 to 60 characters', {
          code: 'invalid_first_name',
          status: 400,
        });
      }
      user.firstName = trimmed;
    }

    if (payload.schoolId !== undefined && payload.schoolId !== null) {
      const school = store.schools.find((s) => s.id === payload.schoolId);
      if (school) {
        user.schoolId = school.id;
        user.schoolName = school.name;
      }
    }

    if (payload.commuteRole !== undefined) user.commuteRole = payload.commuteRole;
    if (payload.nurturingOptIn !== undefined)
      user.nurturingOptIn = payload.nurturingOptIn;
    if (payload.vehicleModel !== undefined)
      user.vehicleModel = payload.vehicleModel.trim().slice(0, 80);
    if (payload.vehicleColor !== undefined)
      user.vehicleColor = payload.vehicleColor.trim().slice(0, 40);
    if (payload.defaultSeats !== undefined) {
      user.defaultSeats = Math.max(1, Math.min(MAX_SEATS, Math.round(payload.defaultSeats)));
    }
    if (payload.preferredAmenities !== undefined) {
      user.preferredAmenities = sanitizeRidePreferences(payload.preferredAmenities)
        .split(',')
        .filter(Boolean);
    }
    if (payload.bio !== undefined) user.bio = payload.bio.trim().slice(0, 300);
    if (payload.avatarUrl !== undefined) {
      const check = validatePhotoDataUrl(payload.avatarUrl);
      if (!check.valid) {
        throw new ApiError('Invalid avatar photo format or size', {
          code: 'photo_invalid',
          status: 400,
        });
      }
      user.avatarUrl = check.sanitized;
    }

    appendMockEvent(store, 'auth', 'profile_updated', `Updated profile for ${user.firstName}`);
    saveMockStore(store);

    const session = buildSessionPayload(store);
    return { user: session.user! };
  }

  async exportPersonalData(): Promise<Record<string, unknown>> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const myOffers = store.offers.filter((o) => o.authorId === user.id);
    const myBookings = store.bookings.filter(
      (b) => b.passengerId === user.id || b.driverId === user.id
    );
    const myFavorites = store.favorites.filter((f) => f.userId === user.id);
    const myConversations = store.conversations.filter((c) => {
      const offer = store.offers.find((o) => o.id === c.offerId);
      return c.initiatorId === user.id || offer?.authorId === user.id;
    });
    const myConvIds = new Set(myConversations.map((c) => c.id));
    const myMessages = store.messages.filter((m) => myConvIds.has(m.conversationId));

    appendMockEvent(store, 'auth', 'law25_export', `Exported JSON archive for ${user.firstName}`);
    saveMockStore(store);

    return {
      exportedAt: new Date().toISOString(),
      legalBasis: 'Quebec Law 25 — Right to Data Portability',
      profile: buildSessionPayload(store).user,
      offers: myOffers,
      bookings: myBookings,
      favorites: myFavorites,
      conversations: myConversations,
      messages: myMessages,
      corridorAlerts: store.corridorAlerts,
    };
  }

  async deleteAccount(): Promise<{ deleted: true }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const nowIso = new Date().toISOString();

    // Soft-delete all open offers by this user
    for (const offer of store.offers) {
      if (offer.authorId === user.id) {
        offer.status = 'deleted';
      }
    }

    // Cancel active bookings by this passenger and restore seats to drivers
    for (const booking of store.bookings) {
      if (
        booking.passengerId === user.id &&
        (booking.status === 'pending' || booking.status === 'accepted')
      ) {
        const offer = store.offers.find((o) => o.id === booking.offerId);
        if (offer && booking.status === 'accepted') {
          offer.seats = Math.min(MAX_SEATS, offer.seats + booking.seatsRequested);
          if (offer.status === 'full') offer.status = 'open';
        }
        booking.status = 'cancelled';
        booking.updatedAt = nowIso;
      }
    }

    user.firstName = 'Compte supprimé';
    user.schoolEmail = `deleted-${user.id}@deleted.invalid`;
    user.emailVerified = false;
    user.bio = '';
    user.avatarUrl = null;
    user.deletedAt = nowIso;
    store.activeUserId = null;

    appendMockEvent(store, 'auth', 'law25_account_deleted', `Anonymized user #${user.id}`);
    saveMockStore(store);
    return { deleted: true };
  }

  async listSchools(): Promise<SchoolItem[]> {
    await applyResilienceGate({ allowOffline: true });
    return structuredClone(loadMockStore().schools);
  }

  async searchSchools(params: {
    query: string;
    city?: string;
    locale?: Locale;
  }): Promise<{
    candidates: VerifiedSchoolCandidate[];
    existingMatches: SchoolItem[];
    usedGooglePlaces: boolean;
  }> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const q = stripDiacritics(params.query);
    if (q.length < 2) {
      return { candidates: [], existingMatches: [], usedGooglePlaces: false };
    }
    const existingMatches = store.schools
      .filter(
        (s) =>
          stripDiacritics(s.name).includes(q) ||
          stripDiacritics(s.campusLocation).includes(q)
      )
      .slice(0, 6);

    const candidates: VerifiedSchoolCandidate[] = existingMatches.map((s) => ({
      name: s.name,
      formattedAddress: s.campusLocation,
      placeId: s.googlePlaceId ?? `qc-dir-${s.id}`,
      lat: s.lat,
      lng: s.lng,
      institutionType:
        (s.institutionType as VerifiedSchoolCandidate['institutionType']) ??
        'university',
      verifiedByGoogle: Boolean(s.verifiedByGoogle),
    }));

    return {
      candidates,
      existingMatches,
      usedGooglePlaces: false,
    };
  }

  async registerSchool(params: {
    name: string;
    formattedAddress?: string;
    placeId?: string;
    lat?: number;
    lng?: number;
    institutionType?: string;
    verifiedByGoogle?: boolean;
  }): Promise<{ school: SchoolItem; created: boolean }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const trimmed = params.name.trim();
    if (trimmed.length < 3) {
      throw new ApiError('School name must be at least 3 characters', {
        code: 'invalid_school_name',
        status: 400,
      });
    }
    const existing = store.schools.find(
      (s) =>
        (params.placeId && s.googlePlaceId === params.placeId) ||
        stripDiacritics(s.name) === stripDiacritics(trimmed)
    );
    if (existing) {
      return { school: structuredClone(existing), created: false };
    }

    const id = ++store.nextIds.schools;
    const school: SchoolItem = {
      id,
      name: trimmed,
      emailDomains: '',
      campusLocation: params.formattedAddress?.trim() || 'Québec, Canada',
      lat: params.lat ?? 45.5017,
      lng: params.lng ?? -73.5673,
      googlePlaceId: params.placeId ?? null,
      verifiedByGoogle: Boolean(params.verifiedByGoogle),
      institutionType: params.institutionType ?? 'training_center',
    };
    store.schools.push(school);
    saveMockStore(store);
    return { school: structuredClone(school), created: true };
  }

  async listPublicOffers(filters: OfferSearchFilters = {}): Promise<RideOffer[]> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const blockedSet = getBlockedSetFor(store, store.activeUserId);
    const activeAuthorIds = new Set(
      store.users.filter((u) => !u.deletedAt).map((u) => u.id)
    );
    const hydrated = store.offers
      .filter((o) => activeAuthorIds.has(o.authorId))
      .map((o) => hydrateOffer(store, o));
    return filterAndSortOffersAdvanced(hydrated, filters, blockedSet);
  }

  async getOffer(id: number): Promise<RideOffer | null> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const row = store.offers.find((o) => o.id === id && o.status !== 'deleted');
    if (!row) return null;
    return hydrateOffer(store, row);
  }

  async listMyOffers(): Promise<RideOffer[]> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const user = requireActiveUser(store);
    return store.offers
      .filter((o) => o.authorId === user.id && o.status !== 'deleted')
      .map((o) => hydrateOffer(store, o))
      .sort(
        (a, b) =>
          new Date(b.departureTime).getTime() - new Date(a.departureTime).getTime()
      );
  }

  async createOffer(payload: CreateOfferPayload): Promise<{ offers: RideOffer[] }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);

    const photoCheck = validatePhotoDataUrl(payload.photoUrl);
    if (!photoCheck.valid) {
      throw new ApiError('Invalid photo format or size', {
        code: 'photo_invalid',
        status: 400,
      });
    }

    const validation = validateOfferInput({
      departure: payload.departure,
      destination: payload.destination,
      departureTime: payload.departureTime,
      seats: payload.seats,
      description: payload.description,
    });
    if (!validation.valid) {
      throw new ApiError('Validation failed', {
        code: 'validation_failed',
        status: 400,
        details: validation.errors,
      });
    }

    const depCoords =
      payload.departureLat != null && payload.departureLng != null
        ? { lat: payload.departureLat, lng: payload.departureLng }
        : findMatchingSpotCoords(payload.departure);
    const destCoords =
      payload.destinationLat != null && payload.destinationLng != null
        ? { lat: payload.destinationLat, lng: payload.destinationLng }
        : findMatchingSpotCoords(payload.destination);

    const prefs = sanitizeRidePreferences(payload.ridePreferences)
      .split(',')
      .filter(Boolean);
    const createdRows: StoredMockOffer[] = [];
    const seriesId =
      payload.recurrenceDays && payload.recurrenceDays.length > 0
        ? `series-${Date.now()}`
        : null;
    const nowIso = new Date().toISOString();

    const pushOffer = (
      dep: string,
      dest: string,
      dLat: number | null,
      dLng: number | null,
      aLat: number | null,
      aLng: number | null,
      depIso: string,
      recurrence?: WeekdayCode[]
    ): StoredMockOffer => {
      const id = ++store.nextIds.offers;
      const row: StoredMockOffer = {
        id,
        authorId: user.id,
        departure: dep.trim(),
        destination: dest.trim(),
        departureLat: dLat,
        departureLng: dLng,
        destinationLat: aLat,
        destinationLng: aLng,
        departureTime: depIso,
        seats: payload.seats,
        description: (payload.description ?? '').trim(),
        vehicleModel:
          payload.vehicleModel?.trim() || user.vehicleModel || 'Véhicule personnel',
        vehicleColor: payload.vehicleColor?.trim() || user.vehicleColor || '',
        photoUrl: photoCheck.sanitized,
        ridePreferences: prefs,
        status: 'open',
        createdAt: nowIso,
        recurrenceDays: recurrence,
        seriesId,
        estimatedKm: estimateOfferDistanceKm({
          departure: dep,
          destination: dest,
          departureLat: dLat,
          departureLng: dLng,
          destinationLat: aLat,
          destinationLng: aLng,
        }),
      };
      store.offers.unshift(row);
      createdRows.push(row);
      return row;
    };

    const primaryOffer = pushOffer(
      payload.departure,
      payload.destination,
      depCoords?.lat ?? null,
      depCoords?.lng ?? null,
      destCoords?.lat ?? null,
      destCoords?.lng ?? null,
      new Date(payload.departureTime).toISOString(),
      payload.recurrenceDays
    );

    // Optional linked Return Trip (B -> A on same date)
    if (payload.createReturnTrip && payload.returnTime) {
      const baseDt = new Date(payload.departureTime);
      const [retH, retM] = payload.returnTime.split(':').map((n) => Number(n));
      const retDt = new Date(
        baseDt.getFullYear(),
        baseDt.getMonth(),
        baseDt.getDate(),
        Number.isFinite(retH) ? retH : 17,
        Number.isFinite(retM) ? retM : 0
      );
      if (retDt.getTime() <= baseDt.getTime()) {
        retDt.setHours(baseDt.getHours() + 4);
      }
      const returnOffer = pushOffer(
        payload.destination,
        payload.departure,
        destCoords?.lat ?? null,
        destCoords?.lng ?? null,
        depCoords?.lat ?? null,
        depCoords?.lng ?? null,
        retDt.toISOString()
      );
      primaryOffer.returnOfferId = returnOffer.id;
      returnOffer.returnOfferId = primaryOffer.id;
    }

    // Optional weekly recurring siblings
    if (payload.recurrenceDays && payload.recurrenceDays.length > 0) {
      const baseDt = new Date(payload.departureTime);
      const baseDay = baseDt.getDay();
      for (const dayCode of payload.recurrenceDays) {
        if (WEEKDAY_INDEX[dayCode] === baseDay) continue;
        const nextDt = computeNextDateForWeekday(baseDt, dayCode);
        pushOffer(
          payload.departure,
          payload.destination,
          depCoords?.lat ?? null,
          depCoords?.lng ?? null,
          destCoords?.lat ?? null,
          destCoords?.lng ?? null,
          nextDt.toISOString(),
          payload.recurrenceDays
        );
      }
    }

    appendMockEvent(
      store,
      'offer',
      'offer_created',
      `${user.firstName} published ${createdRows.length} ride(s): ${primaryOffer.departure} → ${primaryOffer.destination}`
    );
    saveMockStore(store);

    return {
      offers: createdRows.map((r) => hydrateOffer(store, r)),
    };
  }

  async updateOffer(payload: UpdateOfferPayload): Promise<{ offer: RideOffer }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === payload.id && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    if (offer.authorId !== user.id && user.role !== 'admin') {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }

    if (payload.status !== undefined && payload.departure === undefined) {
      offer.status = payload.status;
      if (payload.status === 'full') {
        offer.seats = 0;
      } else if (payload.status === 'open' && offer.seats === 0) {
        offer.seats = 1;
      }
    } else {
      const nextDep = payload.departure ?? offer.departure;
      const nextDest = payload.destination ?? offer.destination;
      const nextTime = payload.departureTime ?? offer.departureTime;
      const nextSeats = payload.seats ?? offer.seats;
      const nextDesc = payload.description ?? offer.description;

      const validation = validateOfferInput({
        departure: nextDep,
        destination: nextDest,
        departureTime: nextTime,
        seats: nextSeats,
        description: nextDesc,
      });
      if (!validation.valid) {
        throw new ApiError('Validation failed', {
          code: 'validation_failed',
          status: 400,
          details: validation.errors,
        });
      }

      if (payload.photoUrl !== undefined) {
        const photoCheck = validatePhotoDataUrl(payload.photoUrl);
        if (!photoCheck.valid) {
          throw new ApiError('Invalid photo format or size', {
            code: 'photo_invalid',
            status: 400,
          });
        }
        offer.photoUrl = photoCheck.sanitized;
      }

      offer.departure = nextDep.trim();
      offer.destination = nextDest.trim();
      offer.departureTime = new Date(nextTime).toISOString();
      offer.seats = nextSeats;
      offer.description = nextDesc.trim();
      if (payload.vehicleModel !== undefined)
        offer.vehicleModel = payload.vehicleModel.trim() || offer.vehicleModel;
      if (payload.vehicleColor !== undefined)
        offer.vehicleColor = payload.vehicleColor.trim();
      if (payload.ridePreferences !== undefined) {
        offer.ridePreferences = sanitizeRidePreferences(payload.ridePreferences)
          .split(',')
          .filter(Boolean);
      }
      const depCoords =
        payload.departureLat != null && payload.departureLng != null
          ? { lat: payload.departureLat, lng: payload.departureLng }
          : findMatchingSpotCoords(offer.departure);
      const destCoords =
        payload.destinationLat != null && payload.destinationLng != null
          ? { lat: payload.destinationLat, lng: payload.destinationLng }
          : findMatchingSpotCoords(offer.destination);
      if (depCoords) {
        offer.departureLat = depCoords.lat;
        offer.departureLng = depCoords.lng;
      }
      if (destCoords) {
        offer.destinationLat = destCoords.lat;
        offer.destinationLng = destCoords.lng;
      }
      offer.estimatedKm = estimateOfferDistanceKm(offer);
      if (offer.seats > 0 && offer.status === 'full') offer.status = 'open';
    }

    appendMockEvent(store, 'offer', 'offer_updated', `Updated offer #${offer.id}`);
    saveMockStore(store);
    return { offer: hydrateOffer(store, offer) };
  }

  async adjustOfferSeats(offerId: number, delta: -1 | 1): Promise<{ offer: RideOffer }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === offerId && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    if (offer.authorId !== user.id && user.role !== 'admin') {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    const nextSeats = Math.max(0, Math.min(MAX_SEATS, offer.seats + delta));
    offer.seats = nextSeats;
    offer.status = nextSeats === 0 ? 'full' : 'open';
    appendMockEvent(
      store,
      'offer',
      'offer_seats_adjusted',
      `Offer #${offer.id} seats → ${nextSeats}`
    );
    saveMockStore(store);
    return { offer: hydrateOffer(store, offer) };
  }

  async markOfferCompleted(offerId: number): Promise<{ offer: RideOffer }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === offerId && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    if (offer.authorId !== user.id && user.role !== 'admin') {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    const nowIso = new Date().toISOString();
    offer.completedAt = nowIso;
    offer.status = 'expired';
    // Move all accepted bookings on this offer to completed + expire remaining pending requests
    for (const booking of store.bookings) {
      if (booking.offerId === offer.id && booking.status === 'accepted') {
        booking.status = 'completed';
        booking.updatedAt = nowIso;
        store.messages.push({
          id: ++store.nextIds.messages,
          conversationId: booking.conversationId,
          senderId: user.id,
          senderFirstName: user.firstName,
          body: 'Trajet marqué comme terminé. Un avis vérifié peut maintenant être publié.',
          emailNotified: true,
          sentAt: nowIso,
          messageType: 'system_booking',
          systemMeta: {
            event: 'ride_completed',
            bookingId: booking.id,
            seatsRequested: booking.seatsRequested,
            actorName: user.firstName,
          },
        });
      } else if (booking.offerId === offer.id && booking.status === 'pending') {
        booking.status = 'expired';
        booking.updatedAt = nowIso;
      }
    }
    appendMockEvent(store, 'booking', 'ride_completed', `Offer #${offer.id} marked completed`);
    saveMockStore(store);
    return { offer: hydrateOffer(store, offer) };
  }

  async deleteOffer(offerId: number): Promise<{ deleted: true }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === offerId && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    if (offer.authorId !== user.id && user.role !== 'admin') {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    offer.status = 'deleted';
    const now = new Date();
    const nowIso = now.toISOString();
    const cancellationKind = classifyCancellationTiming(offer.departureTime, now);
    for (const booking of store.bookings) {
      if (
        booking.offerId === offer.id &&
        (booking.status === 'pending' || booking.status === 'accepted')
      ) {
        booking.status = 'cancelled';
        booking.cancellationKind = cancellationKind;
        booking.updatedAt = nowIso;
        store.messages.push({
          id: ++store.nextIds.messages,
          conversationId: booking.conversationId,
          senderId: user.id,
          senderFirstName: user.firstName,
          body: `Trajet annulé par ${user.firstName}.`,
          emailNotified: true,
          sentAt: nowIso,
          messageType: 'system_booking',
          systemMeta: {
            event: 'booking_cancelled',
            bookingId: booking.id,
            seatsRequested: booking.seatsRequested,
            cancellationKind,
            actorName: user.firstName,
          },
        });
      }
    }
    appendMockEvent(store, 'offer', 'offer_deleted', `Deleted offer #${offer.id}`);
    saveMockStore(store);
    return { deleted: true };
  }

  async republishOffer(offerId: number): Promise<{ offer: RideOffer }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const source = store.offers.find((o) => o.id === offerId);
    if (!source) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    if (source.authorId !== user.id && user.role !== 'admin') {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    const prevDate = new Date(source.departureTime);
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + 1);
    nextDate.setHours(prevDate.getHours() || 8, prevDate.getMinutes() || 0, 0, 0);

    const id = ++store.nextIds.offers;
    const cloned: StoredMockOffer = {
      ...structuredClone(source),
      id,
      authorId: user.id,
      departureTime: nextDate.toISOString(),
      seats: Math.max(1, source.seats || user.defaultSeats || 3),
      status: 'open',
      completedAt: null,
      returnOfferId: null,
      seriesId: null,
      createdAt: new Date().toISOString(),
    };
    store.offers.unshift(cloned);
    appendMockEvent(
      store,
      'offer',
      'offer_republished',
      `Republished offer #${offerId} as #${id}`
    );
    saveMockStore(store);
    return { offer: hydrateOffer(store, cloned) };
  }

  async listBookings(): Promise<SeatBooking[]> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    if (!store.activeUserId) return [];
    const uid = store.activeUserId;
    return store.bookings
      .filter((b) => b.passengerId === uid || b.driverId === uid)
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }

  async createBookingRequest(
    payload: CreateBookingPayload
  ): Promise<{ booking: SeatBooking; conversationId: number }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === payload.offerId && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }

    const blocked = isBlockedEitherWay(store, user.id, offer.authorId);
    const hasActive = store.bookings.some(
      (b) =>
        b.offerId === offer.id &&
        b.passengerId === user.id &&
        (b.status === 'pending' || b.status === 'accepted')
    );

    const check = validateBookingRequest({
      offerAuthorId: offer.authorId,
      passengerId: user.id,
      offerStatus: offer.status,
      offerSeats: offer.seats,
      departureTime: offer.departureTime,
      seatsRequested: payload.seatsRequested,
      hasActiveBookingForOffer: hasActive,
      isBlockedEitherWay: blocked,
    });
    if (!check.valid) {
      throw new ApiError(check.reason ?? 'Booking invalid', {
        code: check.reason ?? 'booking_invalid',
        status: check.reason === 'user_blocked' ? 403 : 400,
      });
    }

    // Create or reuse conversation (enforcing hourly anti-spam rule)
    let conv = store.conversations.find(
      (c) => c.offerId === offer.id && c.initiatorId === user.id
    );
    const oneHourAgo = Date.now() - 3_600_000;
    const recentConvs = store.conversations.filter(
      (c) =>
        c.initiatorId === user.id &&
        new Date(c.createdAt).getTime() >= oneHourAgo
    ).length;

    const convCheck = canStartConversation({
      offerAuthorId: offer.authorId,
      currentUserId: user.id,
      offerStatus: offer.status,
      departureTime: offer.departureTime,
      isBlockedEitherWay: blocked,
      recentConversationsInLastHour: recentConvs,
      alreadyHasConversation: Boolean(conv),
    });
    if (!convCheck.allowed) {
      throw new ApiError(convCheck.reason ?? 'Cannot start conversation', {
        code: convCheck.reason ?? 'cannot_start_conversation',
        status: convCheck.reason === 'rate_limit_exceeded' ? 429 : 403,
      });
    }

    const nowIso = new Date().toISOString();
    if (!conv) {
      conv = {
        id: ++store.nextIds.conversations,
        offerId: offer.id,
        initiatorId: user.id,
        createdAt: nowIso,
        unreadByUserIds: [offer.authorId],
      };
      store.conversations.unshift(conv);
    } else if (!conv.unreadByUserIds.includes(offer.authorId)) {
      conv.unreadByUserIds.push(offer.authorId);
    }

    const booking: SeatBooking = {
      id: ++store.nextIds.bookings,
      offerId: offer.id,
      conversationId: conv.id,
      passengerId: user.id,
      passenger: computeAuthorStats(store, user),
      driverId: offer.authorId,
      seatsRequested: payload.seatsRequested,
      meetingSpotId: payload.meetingSpotId,
      meetingSpotLabel: payload.meetingSpotLabel.trim(),
      note: payload.note.trim().slice(0, 1000),
      status: 'pending',
      cancellationKind: null,
      reviewedByPassenger: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.bookings.unshift(booking);

    // System message + passenger message
    store.messages.push({
      id: ++store.nextIds.messages,
      conversationId: conv.id,
      senderId: user.id,
      senderFirstName: user.firstName,
      body: `Demande de réservation envoyée (${booking.seatsRequested} place${booking.seatsRequested > 1 ? 's' : ''} · ${booking.meetingSpotLabel}).`,
      emailNotified: true,
      sentAt: nowIso,
      messageType: 'system_booking',
      systemMeta: {
        event: 'booking_requested',
        bookingId: booking.id,
        seatsRequested: booking.seatsRequested,
        meetingSpotLabel: booking.meetingSpotLabel,
      },
    });

    if (booking.note) {
      store.messages.push({
        id: ++store.nextIds.messages,
        conversationId: conv.id,
        senderId: user.id,
        senderFirstName: user.firstName,
        body: booking.note,
        emailNotified: true,
        sentAt: new Date(Date.now() + 500).toISOString(),
        messageType: 'text',
      });
    }

    appendMockEvent(
      store,
      'booking',
      'booking_requested',
      `${user.firstName} requested ${booking.seatsRequested} seat(s) on offer #${offer.id}`
    );
    saveMockStore(store);

    return { booking: structuredClone(booking), conversationId: conv.id };
  }

  async transitionBooking(
    bookingId: number,
    action: BookingTransitionAction
  ): Promise<{ booking: SeatBooking; offer: RideOffer }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const actor = requireActiveUser(store);
    const booking = store.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new ApiError('Booking not found', { code: 'not_found', status: 404 });
    }
    const offer = store.offers.find((o) => o.id === booking.offerId);
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }

    const res = applyBookingTransition({
      action,
      actorId: actor.id,
      driverId: booking.driverId,
      passengerId: booking.passengerId,
      currentBookingStatus: booking.status,
      seatsRequested: booking.seatsRequested,
      currentOfferSeats: offer.seats,
      currentOfferStatus: offer.status,
      departureTime: offer.departureTime,
    });

    if (!res.ok) {
      throw new ApiError(res.error ?? 'Transition denied', {
        code: res.error ?? 'invalid_transition',
        status: res.error?.startsWith('forbidden') ? 403 : 400,
      });
    }

    const nowIso = new Date().toISOString();
    booking.status = res.nextBookingStatus;
    booking.updatedAt = nowIso;
    if (res.cancellationKind !== undefined) {
      booking.cancellationKind = res.cancellationKind;
    }

    offer.seats = res.nextOfferSeats;
    offer.status = res.nextOfferStatus;
    if (action === 'complete') {
      offer.completedAt = nowIso;
    }

    const eventMap: Record<
      Exclude<BookingTransitionAction, 'expire'>,
      ChatMessage['systemMeta']
    > = {
      accept: {
        event: 'booking_accepted',
        bookingId: booking.id,
        seatsRequested: booking.seatsRequested,
      },
      decline: {
        event: 'booking_declined',
        bookingId: booking.id,
        seatsRequested: booking.seatsRequested,
      },
      cancel: {
        event: 'booking_cancelled',
        bookingId: booking.id,
        seatsRequested: booking.seatsRequested,
        cancellationKind: res.cancellationKind ?? null,
      },
      complete: {
        event: 'ride_completed',
        bookingId: booking.id,
        seatsRequested: booking.seatsRequested,
      },
    };

    if (action !== 'expire') {
      const bodyMap: Record<Exclude<BookingTransitionAction, 'expire'>, string> = {
        accept: `Réservation acceptée par ${actor.firstName} (${booking.seatsRequested} place${booking.seatsRequested > 1 ? 's' : ''} confirmée${booking.seatsRequested > 1 ? 's' : ''}).`,
        decline: `Demande de place refusée par ${actor.firstName}.`,
        cancel:
          res.cancellationKind === 'late'
            ? `Réservation annulée tardivement par ${actor.firstName} (< 2 h). La place a été libérée.`
            : `Réservation annulée par ${actor.firstName}. La place a été restituée.`,
        complete: `Trajet marqué comme terminé par ${actor.firstName}. Un avis vérifié est maintenant ouvert.`,
      };

      store.messages.push({
        id: ++store.nextIds.messages,
        conversationId: booking.conversationId,
        senderId: actor.id,
        senderFirstName: actor.firstName,
        body: bodyMap[action],
        emailNotified: true,
        sentAt: nowIso,
        messageType: 'system_booking',
        systemMeta: eventMap[action],
      });

      const conv = store.conversations.find((c) => c.id === booking.conversationId);
      const recipientId =
        actor.id === booking.driverId ? booking.passengerId : booking.driverId;
      if (conv && !conv.unreadByUserIds.includes(recipientId)) {
        conv.unreadByUserIds.push(recipientId);
      }
    }

    appendMockEvent(
      store,
      'booking',
      `booking_${action}`,
      `Booking #${booking.id} → ${booking.status} (offer #${offer.id} seats=${offer.seats})`
    );
    saveMockStore(store);

    return {
      booking: structuredClone(booking),
      offer: hydrateOffer(store, offer),
    };
  }

  async listFavorites(): Promise<{ favoriteIds: number[]; offers: RideOffer[] }> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    if (!store.activeUserId) return { favoriteIds: [], offers: [] };
    const uid = store.activeUserId;
    const blocked = getBlockedSetFor(store, uid);
    const favOfferIds = store.favorites
      .filter((f) => f.userId === uid)
      .map((f) => f.offerId);
    const offers = store.offers
      .filter(
        (o) =>
          favOfferIds.includes(o.id) &&
          o.status !== 'deleted' &&
          !blocked.has(o.authorId)
      )
      .map((o) => hydrateOffer(store, o));
    const sorted = sortFavoriteOffers(offers);
    return {
      favoriteIds: sorted.map((o) => o.id),
      offers: sorted,
    };
  }

  async addFavorite(offerId: number): Promise<{ saved: true; offerId: number }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === offerId && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    if (isBlockedEitherWay(store, user.id, offer.authorId)) {
      throw new ApiError('User blocked', { code: 'user_blocked', status: 403 });
    }
    const exists = store.favorites.some(
      (f) => f.userId === user.id && f.offerId === offerId
    );
    if (!exists) {
      store.favorites.push({
        id: ++store.nextIds.favorites,
        userId: user.id,
        offerId,
        createdAt: new Date().toISOString(),
      });
      saveMockStore(store);
    }
    return { saved: true, offerId };
  }

  async removeFavorite(offerId: number): Promise<{ saved: false; offerId: number }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    store.favorites = store.favorites.filter(
      (f) => !(f.userId === user.id && f.offerId === offerId)
    );
    saveMockStore(store);
    return { saved: false, offerId };
  }

  async listConversations(): Promise<ConversationSummary[]> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    if (!store.activeUserId) return [];
    const uid = store.activeUserId;

    const summaries: ConversationSummary[] = [];
    for (const conv of store.conversations) {
      const offer = store.offers.find((o) => o.id === conv.offerId);
      if (!offer) continue;
      if (conv.initiatorId !== uid && offer.authorId !== uid) continue;

      const peerId = conv.initiatorId === uid ? offer.authorId : conv.initiatorId;
      const peerRow = store.users.find((u) => u.id === peerId);
      const peer: PublicAuthor = peerRow
        ? computeAuthorStats(store, peerRow)
        : { id: peerId, firstName: 'Étudiant', schoolName: 'Campus' };

      const convMsgs = store.messages
        .filter((m) => m.conversationId === conv.id)
        .sort((a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime());
      const lastMsg = convMsgs[convMsgs.length - 1] ?? null;
      const relatedBooking =
        store.bookings
          .filter((b) => b.conversationId === conv.id)
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )[0] ?? null;

      summaries.push({
        id: conv.id,
        offerId: offer.id,
        createdAt: conv.createdAt,
        isBlocked: isBlockedEitherWay(store, uid, peerId),
        unreadCount: conv.unreadByUserIds.includes(uid) ? 1 : 0,
        booking: relatedBooking ? structuredClone(relatedBooking) : null,
        offer: {
          id: offer.id,
          departure: offer.departure,
          destination: offer.destination,
          departureTime: offer.departureTime,
          seats: offer.seats,
          status: computeEffectiveOfferStatus(offer.status, offer.departureTime),
          authorId: offer.authorId,
          departureLat: offer.departureLat,
          departureLng: offer.departureLng,
          destinationLat: offer.destinationLat,
          destinationLng: offer.destinationLng,
        },
        peer,
        lastMessage: lastMsg
          ? {
              id: lastMsg.id,
              body: lastMsg.body,
              senderId: lastMsg.senderId,
              sentAt: lastMsg.sentAt,
            }
          : null,
      });
    }

    return summaries.sort((a, b) => {
      const ta = new Date(a.lastMessage?.sentAt ?? a.createdAt).getTime();
      const tb = new Date(b.lastMessage?.sentAt ?? b.createdAt).getTime();
      return tb - ta;
    });
  }

  async getMessages(
    conversationId: number
  ): Promise<{ isBlocked: boolean; messages: ChatMessage[] }> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const conv = store.conversations.find((c) => c.id === conversationId);
    if (!conv) {
      throw new ApiError('Conversation not found', {
        code: 'not_found',
        status: 404,
      });
    }
    const offer = store.offers.find((o) => o.id === conv.offerId);
    if (!offer || (conv.initiatorId !== user.id && offer.authorId !== user.id)) {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    const peerId = conv.initiatorId === user.id ? offer.authorId : conv.initiatorId;
    const messages = store.messages
      .filter((m) => m.conversationId === conv.id)
      .sort((a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime());

    return {
      isBlocked: isBlockedEitherWay(store, user.id, peerId),
      messages: structuredClone(messages),
    };
  }

  async startConversation(params: {
    offerId: number;
    initialMessage?: string;
  }): Promise<{ conversationId: number }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === params.offerId && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    let conv = store.conversations.find(
      (c) => c.offerId === offer.id && c.initiatorId === user.id
    );
    const oneHourAgo = Date.now() - 3_600_000;
    const recentConvs = store.conversations.filter(
      (c) =>
        c.initiatorId === user.id &&
        new Date(c.createdAt).getTime() >= oneHourAgo
    ).length;

    const check = canStartConversation({
      offerAuthorId: offer.authorId,
      currentUserId: user.id,
      offerStatus: offer.status,
      departureTime: offer.departureTime,
      isBlockedEitherWay: isBlockedEitherWay(store, user.id, offer.authorId),
      recentConversationsInLastHour: recentConvs,
      alreadyHasConversation: Boolean(conv),
    });
    if (!check.allowed) {
      throw new ApiError(check.reason ?? 'Conversation blocked', {
        code: check.reason ?? 'conversation_denied',
        status: check.reason === 'rate_limit_exceeded' ? 429 : 403,
      });
    }

    const nowIso = new Date().toISOString();
    if (!conv) {
      conv = {
        id: ++store.nextIds.conversations,
        offerId: offer.id,
        initiatorId: user.id,
        createdAt: nowIso,
        unreadByUserIds: [offer.authorId],
      };
      store.conversations.unshift(conv);
    }

    const trimmed = (params.initialMessage ?? '').trim();
    if (trimmed.length >= 1 && trimmed.length <= 1000) {
      store.messages.push({
        id: ++store.nextIds.messages,
        conversationId: conv.id,
        senderId: user.id,
        senderFirstName: user.firstName,
        body: trimmed,
        emailNotified: true,
        sentAt: nowIso,
        messageType: 'text',
      });
    }
    saveMockStore(store);
    return { conversationId: conv.id };
  }

  async sendMessage(
    conversationId: number,
    body: string
  ): Promise<{ message: ChatMessage }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const conv = store.conversations.find((c) => c.id === conversationId);
    if (!conv) {
      throw new ApiError('Conversation not found', {
        code: 'not_found',
        status: 404,
      });
    }
    const offer = store.offers.find((o) => o.id === conv.offerId);
    if (!offer || (conv.initiatorId !== user.id && offer.authorId !== user.id)) {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    const peerId = conv.initiatorId === user.id ? offer.authorId : conv.initiatorId;
    if (isBlockedEitherWay(store, user.id, peerId)) {
      throw new ApiError('Conversation blocked', {
        code: 'user_blocked',
        status: 403,
      });
    }
    const trimmed = body.trim();
    if (trimmed.length < 1 || trimmed.length > 1000) {
      throw new ApiError('Message must be 1 to 1000 characters', {
        code: 'invalid_message',
        status: 400,
      });
    }

    const msg: ChatMessage = {
      id: ++store.nextIds.messages,
      conversationId: conv.id,
      senderId: user.id,
      senderFirstName: user.firstName,
      body: trimmed,
      emailNotified: true,
      sentAt: new Date().toISOString(),
      messageType: 'text',
    };
    store.messages.push(msg);
    if (!conv.unreadByUserIds.includes(peerId)) {
      conv.unreadByUserIds.push(peerId);
    }
    appendMockEvent(store, 'message', 'message_sent', `Thread #${conv.id}`);
    saveMockStore(store);
    return { message: structuredClone(msg) };
  }

  async markConversationRead(conversationId: number): Promise<void> {
    const store = loadMockStore();
    if (!store.activeUserId) return;
    const conv = store.conversations.find((c) => c.id === conversationId);
    if (conv) {
      conv.unreadByUserIds = conv.unreadByUserIds.filter(
        (id) => id !== store.activeUserId
      );
      saveMockStore(store);
    }
  }

  async getDriverProfile(
    driverId: number,
    locale: Locale = 'fr'
  ): Promise<DriverTrackRecord | null> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const user = store.users.find((u) => u.id === driverId && !u.deletedAt);
    if (!user) return null;

    const reviews = store.reviews
      .filter((r) => r.driverId === user.id)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    const authorStats = computeAuthorStats(store, user);
    const pastOffers = store.offers
      .filter(
        (o) =>
          o.authorId === user.id &&
          (o.completedAt != null ||
            computeEffectiveOfferStatus(o.status, o.departureTime) === 'expired')
      )
      .slice(0, 6);

    const pastRides: DriverPastRide[] = pastOffers.map((o) => ({
      id: `past-${o.id}`,
      departure: o.departure,
      destination: o.destination,
      dateLabel: formatRideDate(o.departureTime, locale),
      seatsShared: Math.max(1, o.seats || 2),
      vehicleModel: o.vehicleModel || user.vehicleModel || 'Véhicule personnel',
    }));

    const isNewDriver = reviews.length === 0 && (authorStats.completedRides ?? 0) === 0;
    const driverBookings = store.bookings.filter((b) => b.driverId === user.id);
    const decided = driverBookings.filter(
      (b) => b.status === 'accepted' || b.status === 'completed' || b.status === 'declined'
    );
    const accepted = decided.filter(
      (b) => b.status === 'accepted' || b.status === 'completed'
    );
    const acceptanceRatePercent =
      decided.length > 0
        ? Math.round((accepted.length / decided.length) * 100)
        : isNewDriver
          ? null
          : 95;

    return {
      driverId: user.id,
      firstName: user.firstName,
      schoolName: user.schoolName ?? 'Campus',
      emailVerified: user.emailVerified,
      rating: authorStats.rating ?? null,
      reviewCount: reviews.length,
      completedRides: authorStats.completedRides ?? 0,
      punctualityPercent: isNewDriver ? null : 98,
      avgResponseMinutes: isNewDriver ? null : 7,
      acceptanceRatePercent,
      memberSince: user.memberSince ?? '2026',
      vehicleSummary: [user.vehicleModel, user.vehicleColor]
        .filter(Boolean)
        .join(' · '),
      bio: user.bio ?? '',
      isNewDriver,
      pastRides,
      reviews: structuredClone(reviews),
    };
  }

  async submitDriverReview(params: {
    driverId: number;
    bookingId: number;
    rating: number;
    comment: string;
  }): Promise<{ review: DriverReview }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const reviewer = requireActiveUser(store);
    const booking = store.bookings.find(
      (b) =>
        b.id === params.bookingId &&
        b.driverId === params.driverId &&
        b.passengerId === reviewer.id
    );
    const hasCompleted = Boolean(booking && booking.status === 'completed');
    const alreadyReviewed = Boolean(
      booking?.reviewedByPassenger ||
        store.reviews.some(
          (r) => r.bookingId === params.bookingId && r.reviewerId === reviewer.id
        )
    );

    const check = canLeaveVerifiedReview({
      reviewerId: reviewer.id,
      driverId: params.driverId,
      hasCompletedBookingWithDriver: hasCompleted,
      alreadyReviewedBooking: alreadyReviewed,
    });
    if (!check.allowed) {
      throw new ApiError(check.reason ?? 'Review not eligible', {
        code: check.reason ?? 'review_denied',
        status: 403,
      });
    }

    const offer = booking
      ? store.offers.find((o) => o.id === booking.offerId)
      : null;

    const review: DriverReview = {
      id: `rev-${Date.now()}`,
      driverId: params.driverId,
      bookingId: params.bookingId,
      reviewerId: reviewer.id,
      reviewerName: `${reviewer.firstName}`,
      reviewerSchool: reviewer.schoolName ?? 'Campus',
      rating: Math.max(1, Math.min(5, Math.round(params.rating))),
      comment: params.comment.trim().slice(0, 500),
      corridor: offer
        ? `${offer.departure} → ${offer.destination}`
        : 'Corridor campus',
      createdAt: new Date().toISOString(),
    };
    store.reviews.unshift(review);
    if (booking) {
      booking.reviewedByPassenger = true;
      booking.updatedAt = new Date().toISOString();
    }
    appendMockEvent(
      store,
      'booking',
      'verified_review_published',
      `${reviewer.firstName} rated driver #${params.driverId} (${review.rating}/5)`
    );
    saveMockStore(store);
    return { review: structuredClone(review) };
  }

  async blockUser(blockedId: number): Promise<{ blocked: true; blockedId: number }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    if (blockedId === user.id) {
      throw new ApiError('Cannot block yourself', {
        code: 'cannot_block_self',
        status: 400,
      });
    }
    const exists = store.blocks.some(
      (b) => b.authorId === user.id && b.blockedId === blockedId
    );
    if (!exists) {
      store.blocks.push({
        id: ++store.nextIds.blocks,
        authorId: user.id,
        blockedId,
        createdAt: new Date().toISOString(),
      });
      appendMockEvent(store, 'system', 'user_blocked', `User #${user.id} blocked #${blockedId}`);
      saveMockStore(store);
    }
    return { blocked: true, blockedId };
  }

  async unblockUser(
    blockedId: number
  ): Promise<{ unblocked: true; blockedId: number }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    store.blocks = store.blocks.filter(
      (b) => !(b.authorId === user.id && b.blockedId === blockedId)
    );
    appendMockEvent(store, 'system', 'user_unblocked', `User #${user.id} unblocked #${blockedId}`);
    saveMockStore(store);
    return { unblocked: true, blockedId };
  }

  async createReport(params: {
    targetType: ReportTargetType;
    targetId: number;
    reason: ReportReason;
    details?: string;
  }): Promise<{ report: AdminReportItem; caseRef: string }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const id = ++store.nextIds.reports;
    const report: AdminReportItem = {
      id,
      targetType: params.targetType,
      targetId: params.targetId,
      reason: params.reason,
      details: (params.details ?? '').trim().slice(0, 500),
      status: 'open',
      createdAt: new Date().toISOString(),
      reporterFirstName: user.firstName,
    };
    store.reports.unshift(report);
    const caseRef = formatSafetyCaseReference(params.targetType, id);
    appendMockEvent(store, 'system', 'report_created', `${caseRef} (${params.reason})`);
    saveMockStore(store);
    return { report: structuredClone(report), caseRef };
  }

  async listAdminReports(): Promise<AdminReportItem[]> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const user = requireActiveUser(store);
    if (user.role !== 'admin') {
      throw new ApiError('Admin access required', {
        code: 'forbidden',
        status: 403,
      });
    }
    return structuredClone(store.reports);
  }

  async updateReportStatus(
    id: number,
    status: 'reviewed' | 'resolved'
  ): Promise<{ report: AdminReportItem }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    if (user.role !== 'admin') {
      throw new ApiError('Admin access required', {
        code: 'forbidden',
        status: 403,
      });
    }
    const report = store.reports.find((r) => r.id === id);
    if (!report) {
      throw new ApiError('Report not found', { code: 'not_found', status: 404 });
    }
    report.status = status;
    appendMockEvent(store, 'system', 'report_status_updated', `Report #${id} → ${status}`);
    saveMockStore(store);
    return { report: structuredClone(report) };
  }

  async planRoute(payload: PlanRoutePayload): Promise<PlannedRouteSummary> {
    await applyResilienceGate({ allowOffline: true });
    const originResolved =
      payload.originLat != null && payload.originLng != null
        ? { lat: payload.originLat, lng: payload.originLng }
        : findMatchingSpotCoords(payload.originLabel ?? '') ?? {
            lat: 45.5252,
            lng: -73.5219,
          };
    const destResolved =
      payload.destinationLat != null && payload.destinationLng != null
        ? { lat: payload.destinationLat, lng: payload.destinationLng }
        : findMatchingSpotCoords(payload.destinationLabel ?? '') ?? {
            lat: 45.5017,
            lng: -73.6157,
          };

    return buildOfflinePlannedRoute({
      originLabel: payload.originLabel?.trim() || 'Métro Longueuil',
      destinationLabel:
        payload.destinationLabel?.trim() || 'Université de Montréal',
      origin: originResolved,
      destination: destResolved,
    });
  }

  async listNurturing(
    locale: Locale
  ): Promise<{ enrolled: boolean; sequence: NurturingStep[] }> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const user = store.activeUserId
      ? store.users.find((u) => u.id === store.activeUserId)
      : null;
    const enrolled = Boolean(
      user?.nurturingOptIn ||
        (user && store.nurturingLeads.some((l) => l.email === user.schoolEmail))
    );
    return {
      enrolled,
      sequence: buildNurturingSequence(locale, enrolled),
    };
  }

  async subscribeNurturing(params: {
    email: string;
    firstName?: string;
    schoolName?: string;
    commuteRole?: 'driver' | 'passenger' | 'both';
    locale?: Locale;
  }): Promise<{ enrolled: boolean; sequence: NurturingStep[] }> {
    await applyResilienceGate();
    const email = normalizeEmail(params.email);
    if (!isValidEmailAddress(email)) {
      throw new ApiError('Invalid email address', {
        code: 'invalid_email',
        status: 400,
      });
    }
    const store = loadMockStore();
    const existing = store.nurturingLeads.find((l) => l.email === email);
    if (!existing) {
      store.nurturingLeads.push({
        email,
        firstName: params.firstName?.trim() || 'Étudiant',
        schoolName: params.schoolName?.trim() || 'Campus Québec',
        commuteRole: params.commuteRole ?? 'both',
        locale: params.locale ?? 'fr',
        createdAt: new Date().toISOString(),
      });
      saveMockStore(store);
    }
    return {
      enrolled: true,
      sequence: buildNurturingSequence(params.locale ?? 'fr', true),
    };
  }

  async listCorridorAlerts(): Promise<CorridorAlertItem[]> {
    await applyResilienceGate({ allowOffline: true });
    return structuredClone(loadMockStore().corridorAlerts);
  }

  async createCorridorAlert(params: {
    origin: string;
    destination: string;
    campus?: string;
  }): Promise<CorridorAlertItem> {
    await applyResilienceGate();
    const store = loadMockStore();
    const alert: CorridorAlertItem = {
      id: `alert-${Date.now()}`,
      origin: params.origin.trim() || 'Grand Montréal',
      destination: params.destination.trim() || 'Campus',
      campus: params.campus,
      createdAt: new Date().toISOString(),
    };
    store.corridorAlerts.unshift(alert);
    appendMockEvent(
      store,
      'offer',
      'corridor_alert_created',
      `${alert.origin} → ${alert.destination}`
    );
    saveMockStore(store);
    return alert;
  }

  async getMeetingSpots(params: {
    location: string;
    destination?: string;
    lat?: number;
    lng?: number;
    locale?: Locale;
  }): Promise<GroundingMeetingSpotsResult> {
    await applyResilienceGate();
    const loc = params.location.trim();
    const enc = (q: string) =>
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

    if (params.locale === 'en') {
      return {
        text: [
          `### Recommended public meeting points near **${loc}**`,
          '',
          `- **Main transit drop-off zone** (${loc}) — well-lit curb, cameras, and easy turnaround for drivers.`,
          `- **Closest STM / REM station main entrance** — sheltered waiting area with steady student foot traffic.`,
          `- **Campus main pavilion forecourt**${params.destination ? ` (${params.destination})` : ''} — clear landmark for return pickups.`,
        ].join('\n'),
        places: [
          { title: `${loc} — Main drop-off`, uri: enc(`${loc} Québec`) },
          {
            title: `${params.destination || 'Campus'} — Main entrance`,
            uri: enc(`${params.destination || loc} campus Québec`),
          },
        ],
      };
    }

    return {
      text: [
        `### Points de rencontre publics recommandés près de **${loc}**`,
        '',
        `- **Dépose-minute principal** (${loc}) — zone éclairée, achalandée et facile d’arrêt pour la voiture.`,
        `- **Entrée principale de la station STM / REM** — abri visible en hiver et flux étudiant constant.`,
        `- **Parvis du pavillon principal**${params.destination ? ` (${params.destination})` : ''} — repère simple et sécuritaire pour le retour.`,
      ].join('\n'),
      places: [
        { title: `${loc} — Dépose-minute`, uri: enc(`${loc} Québec`) },
        {
          title: `${params.destination || 'Campus'} — Entrée principale`,
          uri: enc(`${params.destination || loc} campus Québec`),
        },
      ],
    };
  }

  async getCampusInfo(params: {
    mode: 'transit' | 'rules';
    departure?: string;
    destination?: string;
    locale?: Locale;
  }): Promise<GroundingCampusInfoResult> {
    await applyResilienceGate();
    const corridor = `${params.departure || 'Rive-Sud'} → ${params.destination || 'Campus'}`;

    if (params.mode === 'rules') {
      if (params.locale === 'en') {
        return {
          text: [
            '### Quebec Non-Profit Carpooling Rules (SAAQ)',
            '',
            '- **Cost sharing only:** Drivers may share actual fuel and operating expenses, never charge commercial fares or generate profit.',
            '- **Personal auto insurance:** Standard Quebec passenger-vehicle insurance covers non-profit carpooling when no commercial profit is made.',
            '- **Zero in-app billing:** RideMate Campus does not process payments or take commissions.',
          ].join('\n'),
          sources: [
            {
              title: 'SAAQ — Carpooling guidelines (Quebec)',
              uri: 'https://saaq.gouv.qc.ca/',
            },
            {
              title: 'Commission d’accès à l’information — Law 25',
              uri: 'https://www.cai.gouv.qc.ca/',
            },
          ],
        };
      }
      return {
        text: [
          '### Cadre légal du covoiturage non lucratif au Québec (SAAQ)',
          '',
          '- **Partage de frais uniquement :** Le conducteur peut partager les dépenses réelles (carburant, usure) sans réaliser de profit commercial.',
          '- **Assurance auto personnelle :** Le covoiturage non lucratif occasionnel ou régulier vers le campus est couvert sans permis de transport rémunéré.',
          '- **Zéro commission :** RideMate Campus ne traite aucun paiement dans l’application.',
        ].join('\n'),
        sources: [
          { title: 'SAAQ — Sécurité routière et covoiturage', uri: 'https://saaq.gouv.qc.ca/' },
          { title: 'CAI — Loi 25 sur la protection des renseignements', uri: 'https://www.cai.gouv.qc.ca/' },
        ],
      };
    }

    if (params.locale === 'en') {
      return {
        text: [
          `### Commute advisory for **${corridor}**`,
          '',
          '- **Peak window (07:30–08:45):** Allow 8–12 extra minutes across bridges (Jacques-Cartier, Samuel-De Champlain, A-15) and reserve HOV/carpool lanes where signed.',
          '- **Winter readiness:** Confirm pickup spot visibility 10 minutes ahead in snow or freezing rain.',
          '- **Transit backup:** Most listed hubs connect directly to STM metro, REM, or Exo commuter lines.',
        ].join('\n'),
        sources: [
          { title: 'Québec 511 — Live road conditions', uri: 'https://www.quebec511.info/' },
          { title: 'STM — Metro & bus status', uri: 'https://www.stm.info/' },
        ],
      };
    }

    return {
      text: [
        `### Info circulation pour **${corridor}**`,
        '',
        '- **Pointe matinale (7 h 30 – 8 h 45) :** Prévoyez 8 à 12 minutes de marge sur les ponts (Jacques-Cartier, Samuel-De Champlain, A-15) et utilisez les voies réservées covoiturage (2+ occupants).',
        '- **Météo & hiver :** Confirmez le repère exact 10 minutes avant l’arrivée par messagerie.',
        '- **Correspondances :** Les pôles proposés sont reliés au métro STM, au REM ou aux trains Exo.',
      ].join('\n'),
      sources: [
        { title: 'Québec 511 — État du réseau routier', uri: 'https://www.quebec511.info/' },
        { title: 'STM — État du service métro et bus', uri: 'https://www.stm.info/' },
      ],
    };
  }

  async switchDemoPersona(persona: DemoPersonaId): Promise<SessionPayload> {
    const store = loadMockStore();
    store.activeUserId = PERSONA_USER_IDS[persona];
    appendMockEvent(store, 'auth', 'demo_persona_switched', `Active persona → ${persona}`);
    saveMockStore(store);
    return buildSessionPayload(store);
  }

  getResilienceConfig() {
    return getResilienceSettings();
  }

  setResilienceConfig(patch: Partial<import('@/components/types').ResilienceConfig>) {
    return updateResilienceSettings(patch);
  }

  getEventLog() {
    return structuredClone(loadMockStore().eventLog);
  }

  async resetDemoData(): Promise<SessionPayload> {
    const fresh = resetMockStore();
    return buildSessionPayload(fresh);
  }
}
