import type {
  AccountApprovalStatus,
  AdminMemberItem,
  AdminReportItem,
  BlockedUserItem,
  ChatMessage,
  ConversationSummary,
  CorridorAlertItem,
  DemoPersonaId,
  DriverApprovalStatus,
  DriverDemandSignal,
  DriverFuelLedgerEntry,
  DriverLedgerSummary,
  DriverPastRide,
  DriverReadinessReport,
  DriverReview,
  DriverTrackRecord,
  GroundingCampusInfoResult,
  GroundingMeetingSpotsResult,
  NurturingStep,
  OfferSearchFilters,
  PassengerReview,
  PlannedRouteSummary,
  PublicAuthor,
  RegularRider,
  RideOffer,
  RideTemplate,
  RouteOption,
  SchoolItem,
  SeatBooking,
  UserProfile,
  VerifiedSchoolCandidate,
  WaitlistEntry,
} from '@/components/types';
import {
  ApiError,
  type BoardingMutationPayload,
  type BroadcastToOfferPayload,
  type CreateBookingPayload,
  type CreateOfferPayload,
  type PlanRoutePayload,
  type RideMateApiClient,
  type SaveRideTemplatePayload,
  type SeriesMutationPayload,
  type SessionPayload,
  type TransitionBookingOptions,
  type TripPhaseMutationPayload,
  type UpdateOfferPayload,
  type UpdateProfilePayload,
} from '@/lib/api/types';
import {
  ADMIN_EMAILS,
  applyBookingTransition,
  buildMontrealIso,
  canDriverReviewPassenger,
  canLeaveVerifiedReview,
  canStartConversation,
  canTransitionTripPhase,
  classifyCancellationTiming,
  computeCo2SavedKg,
  computeDriverReadiness,
  computeDynamicSaaqShare,
  computeEffectiveOfferStatus,
  computeRealDriverMetrics,
  computeSeatOccupancyGuard,
  computeWaypointDetourMinutes,
  DEFAULT_ALLOWED_DOMAINS,
  estimateOfferDistanceKm,
  evaluateNonProfitGuardrails,
  expandRecurringSeriesDates,
  filterAndSortOffersAdvanced,
  findFallbackCityCoords,
  findMatchingSpotCoords,
  formatSafetyCaseReference,
  generateVerificationCode,
  getMontrealDateString,
  getMontrealTimeString,
  getSchoolCategoryLabel,
  groupSchoolsByCategory,
  isAcceptedMemberEmail,
  isAuthorizedSchoolEmail,
  isValidEmailAddress,
  localizeSchoolName,
  MAX_SEATS,
  normalizeEmail,
  normalizeSchoolCategory,
  resolveVisibleLicensePlate,
  sanitizePublicUser,
  sanitizeRidePreferences,
  sortFavoriteOffers,
  stripDiacritics,
  summarizeDriverLedger,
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
  consumeFailNextFlag,
  getResilienceConfig,
  loadMockStore,
  resetMockStore,
  saveMockStore,
  updateResilienceConfig,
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

const geocodeCache = new Map<string, { lat: number; lng: number } | null>();

async function geocodePlaceOnline(
  query: string
): Promise<{ lat: number; lng: number } | null> {
  const clean = query.trim();
  if (typeof window === 'undefined' || clean.length < 2) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  if (getResilienceConfig().offlineMode) return null;

  const key = clean.toLowerCase();
  if (geocodeCache.has(key)) return geocodeCache.get(key) ?? null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const hasRegion = /,?\s*(qu[eé]bec|qc|canada)\b/i.test(clean);
    const qualified = hasRegion ? clean : `${clean}, Québec, Canada`;
    const url =
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ca` +
      `&viewbox=-74.8,46.4,-72.5,45.0&q=${encodeURIComponent(qualified)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'Accept-Language': 'fr,en' },
    });
    if (!res.ok) return findFallbackCityCoords(clean);
    const items = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = items[0];
    const lat = first?.lat ? Number(first.lat) : Number.NaN;
    const lng = first?.lon ? Number(first.lon) : Number.NaN;
    const resolved =
      Number.isFinite(lat) && Number.isFinite(lng)
        ? { lat, lng }
        : findFallbackCityCoords(clean);
    geocodeCache.set(key, resolved);
    return resolved;
  } catch {
    return findFallbackCityCoords(clean);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tracé routier réel via OSRM (réseau routier OpenStreetMap), navigateur seulement.
 * Retourne null hors ligne, en test ou en cas d'échec : l'appelant se replie alors
 * sur le tracé local.
 */
async function fetchOsrmRoutes(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): Promise<RouteOption[] | null> {
  if (typeof window === 'undefined') return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  if (getResilienceConfig().offlineMode) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${origin.lng},${origin.lat};${destination.lng},${destination.lat}` +
      `?overview=full&geometries=geojson&alternatives=true&steps=false`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
      }>;
    };
    if (json.code !== 'Ok' || !json.routes?.length) return null;
    return json.routes.slice(0, 3).map((r) => ({
      coordinates: r.geometry.coordinates,
      distanceKm: Math.round((r.distance / 1000) * 10) / 10,
      durationMinutes: Math.max(1, Math.round(r.duration / 60)),
    }));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function applyResilienceGate(options?: { allowOffline?: boolean }): Promise<void> {
  const cfg = getResilienceConfig();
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
  if (consumeFailNextFlag()) {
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
    schoolName:
      user.showSchoolOnProfile === false
        ? 'CSSDA Vérifié'
        : user.schoolName,
    emailVerified: user.emailVerified,
    avatarUrl: user.hideAvatarPublicly ? null : user.avatarUrl,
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
  const acceptedSeatsCount = store.bookings
    .filter((b) => b.offerId === raw.id && b.status === 'accepted')
    .reduce((sum, b) => sum + b.seatsRequested, 0);
  const viewerId = store.activeUserId;
  const isAcceptedViewer = Boolean(
    viewerId &&
      (viewerId === raw.authorId ||
        store.bookings.some(
          (b) =>
            b.offerId === raw.id &&
            b.passengerId === viewerId &&
            b.status === 'accepted'
        ))
  );
  const revealedPlate =
    authorRow && isAcceptedViewer
      ? resolveVisibleLicensePlate({
          plate: authorRow.licensePlate,
          revealFullPlateAtPickup:
            viewerId === raw.authorId || Boolean(authorRow.revealFullPlateAtPickup),
          isAcceptedPassenger: true,
          departureTime: raw.departureTime,
          tripPhase: raw.tripPhase ?? 'scheduled',
        })
      : null;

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
    initialSeats: raw.initialSeats ?? Math.max(1, raw.seats + acceptedSeatsCount),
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
    approvalMode: raw.approvalMode ?? 'manual',
    costShareMode: 'free',
    waitWindowMinutes: raw.waitWindowMinutes ?? 5,
    maxDetourMinutes: raw.maxDetourMinutes ?? 5,
    campusOnly: Boolean(raw.campusOnly),
    maxBackSeatTwo: Boolean(raw.maxBackSeatTwo),
    approvedMeetingSpots: raw.approvedMeetingSpots
      ? structuredClone(raw.approvedMeetingSpots)
      : undefined,
    tripPhase: raw.tripPhase ?? (raw.completedAt ? 'completed' : 'scheduled'),
    delayMinutes: raw.delayMinutes ?? 0,
    driverArrivedAt: raw.driverArrivedAt ?? null,
    startedAt: raw.startedAt ?? null,
    pausedAt: raw.pausedAt ?? null,
    revealedPlate,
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
        bannerUrl: user.bannerUrl ?? null,
        commuteRole: user.commuteRole ?? 'both',
        nurturingOptIn: user.nurturingOptIn ?? true,
        showSchoolOnProfile: user.showSchoolOnProfile ?? true,
        allowDirectMessages: user.allowDirectMessages ?? true,
        sameSchoolOnly: user.sameSchoolOnly ?? false,
        hideAvatarPublicly: user.hideAvatarPublicly ?? false,
        emailVerified: user.emailVerified,
        vehicleModel: user.vehicleModel ?? '',
        vehicleColor: user.vehicleColor ?? '',
        vehicleBodyType: user.vehicleBodyType ?? 'sedan',
        vehiclePowertrain: user.vehiclePowertrain ?? 'gas',
        fuelLPer100Km: user.fuelLPer100Km,
        winterTiresEquipped: Boolean(user.winterTiresEquipped),
        trunkCapacity: user.trunkCapacity ?? 'medium',
        licensePlate: user.licensePlate ?? '',
        revealFullPlateAtPickup: Boolean(user.revealFullPlateAtPickup),
        driverAttestationAcceptedAt: user.driverAttestationAcceptedAt ?? null,
        favoriteCorridors: structuredClone(user.favoriteCorridors ?? []),
        defaultSeats: user.defaultSeats ?? 3,
        preferredAmenities: user.preferredAmenities ?? [],
        bio: user.bio ?? '',
        memberSince: user.memberSince ?? '2026',
        accountApprovalStatus:
          user.role === 'admin'
            ? 'approved'
            : (user.accountApprovalStatus ?? 'approved'),
        driverApprovalStatus:
          user.role === 'admin'
            ? 'approved'
            : (user.driverApprovalStatus ??
              (user.commuteRole === 'passenger' ? 'none' : 'approved')),
        approvalReviewedAt: user.approvalReviewedAt ?? null,
        approvalNote: user.approvalNote ?? '',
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
        title: 'Welcome to RideMate CSSDA',
        summary: 'Quick overview of verified CSSDA corridors, 100% free carpooling, and safe pickup spots.',
        status: enrolled ? 'sent' : 'scheduled',
      },
      {
        step: 2,
        dayOffset: 2,
        title: 'Most active commutes across the CSSDA',
        summary: 'Morning and afternoon rides serving CFP des Riverains, CFP des Moulins, and CSSDA high schools.',
        status: 'scheduled',
      },
      {
        step: 3,
        dayOffset: 5,
        title: 'Tips for smooth seat confirmations',
        summary: 'How to share a recurring schedule or save regular riders for the term.',
        status: 'scheduled',
      },
      {
        step: 4,
        dayOffset: 10,
        title: 'Weekly CSSDA digest',
        summary: 'One concise weekly recap of open free seats along your preferred corridor.',
        status: 'scheduled',
      },
    ];
  }
  return [
    {
      step: 1,
      dayOffset: 0,
      title: 'Bienvenue sur RideMate CSSDA',
      summary: 'Aperçu rapide des corridors CSSDA, du covoiturage 100 % gratuit et des points de rencontre.',
      status: enrolled ? 'sent' : 'scheduled',
    },
    {
      step: 2,
      dayOffset: 2,
      title: 'Corridors les plus actifs du CSSDA',
      summary: 'Départs du matin et retours vers le CFP des Riverains, le CFP des Moulins et les écoles secondaires.',
      status: 'scheduled',
    },
    {
      step: 3,
      dayOffset: 5,
      title: 'Astuces pour des réservations rapides',
      summary: 'Publier une série hebdomadaire ou accepter en 1 clic vos passagers réguliers.',
      status: 'scheduled',
    },
    {
      step: 4,
      dayOffset: 10,
      title: 'Résumé hebdomadaire CSSDA',
      summary: 'Un seul courriel concis par semaine avec les places gratuites libres sur votre axe.',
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

  async signInPilot(
    role?: 'student' | 'admin'
  ): Promise<{ token: string; user: UserProfile }> {
    await applyResilienceGate();
    const store = loadMockStore();
    if (role === 'admin') {
      store.activeUserId = 109;
      appendMockEvent(
        store,
        'auth',
        'pilot_admin_signin',
        'Signed in as Équipe CSSDA (Admin)'
      );
    } else {
      store.activeUserId = 101;
      appendMockEvent(
        store,
        'auth',
        'pilot_signin',
        'Signed in as Alex Roy (CFP des Riverains — CSSDA)'
      );
    }
    saveMockStore(store);
    const session = buildSessionPayload(store);
    return { token: session.token!, user: session.user! };
  }

  async inspectPasswordReset(params: {
    email?: string;
    token?: string;
  }): Promise<{
    valid: boolean;
    mode: 'token' | 'admin_reset' | 'code';
    reason?: string;
    email?: string;
    setupRequired: boolean;
    emailProviderConfigured: boolean;
  }> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    if (params.token) {
      const tokenRaw = params.token.trim();
      const matched = store.users.find(
        (u) =>
          !u.deletedAt &&
          (tokenRaw === `mock_reset_${u.id}` ||
            (params.email && normalizeEmail(u.schoolEmail) === normalizeEmail(params.email)))
      );
      if (!matched || !tokenRaw.startsWith('mock_reset_')) {
        return {
          valid: false,
          mode: 'token',
          reason: 'invalid_reset_token',
          setupRequired: false,
          emailProviderConfigured: true,
        };
      }
      return {
        valid: true,
        mode: 'token',
        email: matched.schoolEmail,
        setupRequired: !matched.passwordSecret,
        emailProviderConfigured: true,
      };
    }

    const email = params.email ? normalizeEmail(params.email) : '';
    const user = store.users.find(
      (u) => !u.deletedAt && normalizeEmail(u.schoolEmail) === email
    );
    const setupRequired = Boolean(user && !user.passwordSecret);
    return {
      valid: true,
      mode: setupRequired ? 'admin_reset' : 'code',
      email: user?.schoolEmail ?? email,
      setupRequired,
      emailProviderConfigured: true,
    };
  }

  async requestPasswordReset(params: {
    email: string;
    locale?: Locale;
  }): Promise<{
    ok: boolean;
    setupReady: boolean;
    codeSent: boolean;
    delivered?: boolean;
    previewCode?: string;
    previewResetLink?: string;
  }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const email = normalizeEmail(params.email);
    if (!isValidEmailAddress(email)) {
      throw new ApiError('Invalid email.', { code: 'invalid_email', status: 400 });
    }
    if (!isAcceptedMemberEmail(email)) {
      throw new ApiError('CSSDA email required.', {
        code: 'cssda_domain_required',
        status: 403,
      });
    }
    const user = store.users.find(
      (u) => !u.deletedAt && normalizeEmail(u.schoolEmail) === email
    );
    if (user && !user.passwordSecret) {
      return { ok: true, setupReady: true, codeSent: false, delivered: false };
    }
    const code = generateVerificationCode();
    if (user) {
      user.verificationCode = code;
      user.verificationExpiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
      saveMockStore(store);
    }
    return {
      ok: true,
      setupReady: false,
      codeSent: true,
      delivered: false,
      previewCode: code,
    };
  }

  async confirmPasswordReset(params: {
    email: string;
    password: string;
    code?: string;
    token?: string;
  }): Promise<{ ok: true; token: string; user: UserProfile }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const email = normalizeEmail(params.email);
    if (!isValidEmailAddress(email)) {
      throw new ApiError('Invalid email.', { code: 'invalid_email', status: 400 });
    }
    if (params.password.length < 8 || params.password.length > 128) {
      throw new ApiError('Invalid password.', {
        code: 'invalid_password_format',
        status: 400,
      });
    }
    const user = store.users.find(
      (u) => !u.deletedAt && normalizeEmail(u.schoolEmail) === email
    );
    if (!user) {
      throw new ApiError('Invalid reset verification', {
        code: params.token ? 'invalid_reset_token' : 'invalid_code',
        status: 400,
      });
    }
    if (params.token) {
      if (params.token.trim() !== `mock_reset_${user.id}`) {
        throw new ApiError('Invalid reset token', {
          code: 'invalid_reset_token',
          status: 400,
        });
      }
    } else if (params.code) {
      if (
        !user.verificationCode ||
        user.verificationCode !== params.code.trim() ||
        (user.verificationExpiresAt &&
          new Date(user.verificationExpiresAt).getTime() < Date.now())
      ) {
        throw new ApiError('Invalid verification code', {
          code: 'invalid_code',
          status: 400,
        });
      }
    } else if (user.passwordSecret) {
      throw new ApiError('Verification required', {
        code: 'reset_verification_required',
        status: 403,
      });
    }

    user.passwordSecret = params.password;
    user.emailVerified = true;
    user.verificationCode = null;
    user.verificationExpiresAt = null;
    store.activeUserId = user.id;
    appendMockEvent(store, 'auth', 'password_reset', `Password reset for ${email}`);
    saveMockStore(store);
    const session = buildSessionPayload(store);
    return { ok: true, token: session.token!, user: session.user! };
  }

  async requestEmailVerification(params: {
    email: string;
    firstName?: string;
    lastName?: string;
    schoolId?: number | null;
    commuteRole?: 'driver' | 'passenger' | 'both';
    nurturingOptIn?: boolean;
    registrationMode?: 'signin' | 'signup';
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
    if (!isAcceptedMemberEmail(email)) {
      throw new ApiError(
        'Accès réservé au CSSDA (@ele.cssda.gouv.qc.ca ou @cssda.gouv.qc.ca).',
        {
          code: 'cssda_domain_required',
          status: 403,
        }
      );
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

    let user = store.users.find(
      (u) => (u.uid === uid || normalizeEmail(u.schoolEmail) === email) && !u.deletedAt
    );
    if (!user) {
      const id = ++store.nextIds.users;
      const inferredFirst =
        params.firstName?.trim() ||
        email.split('@')[0].split('.')[0].replace(/^\w/, (c) => c.toUpperCase());
      const isAdmin = ADMIN_EMAILS.includes(email);
      const reqRole = params.commuteRole ?? 'both';
      user = {
        id,
        uid,
        schoolEmail: email,
        firstName: inferredFirst,
        lastName: params.lastName?.trim() || '',
        schoolId: chosenSchool?.id ?? 1,
        schoolName:
          chosenSchool?.name ??
          'Centre de formation professionnelle des Riverains (CFPR)',
        role: isAdmin ? 'admin' : 'student',
        authProvider: 'email',
        commuteRole: reqRole,
        nurturingOptIn: params.nurturingOptIn ?? true,
        emailVerified: domainCheck.valid,
        accountApprovalStatus: isAdmin ? 'approved' : 'pending',
        driverApprovalStatus: isAdmin
          ? 'approved'
          : reqRole === 'passenger'
            ? 'none'
            : 'pending',
        approvalReviewedAt: null,
        approvalNote: '',
        defaultSeats: 3,
        preferredAmenities: ['non_fumeur'],
        verificationCode: code,
        verificationExpiresAt: expiresAt,
        memberSince: 'Nov 2026',
      };
      store.users.push(user);
    } else {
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

  async authenticateWithPassword(params: {
    email: string;
    password: string;
    registrationMode: 'signin' | 'signup' | 'setup_password';
    firstName?: string;
    lastName?: string;
    schoolId?: number | null;
    commuteRole?: 'driver' | 'passenger' | 'both';
    nurturingOptIn?: boolean;
    locale?: Locale;
  }): Promise<{ token: string; user: UserProfile }> {
    await applyResilienceGate();
    const email = normalizeEmail(params.email);
    if (!isValidEmailAddress(email)) {
      throw new ApiError('Invalid email.', { code: 'invalid_email', status: 400 });
    }
    if (!isAcceptedMemberEmail(email)) {
      throw new ApiError('CSSDA email required.', {
        code: 'cssda_domain_required',
        status: 403,
      });
    }
    if (params.password.length < 8 || params.password.length > 128) {
      throw new ApiError('Invalid password.', {
        code: 'invalid_password_format',
        status: 400,
      });
    }
    const store = loadMockStore();
    const uid = `school_${email}`;
    let user = store.users.find(
      (u) => (u.uid === uid || normalizeEmail(u.schoolEmail) === email) && !u.deletedAt
    );

    if (params.registrationMode === 'signup') {
      const providedFirst = (params.firstName ?? '').trim();
      const emailToken = email
        .split('@')[0]
        .split(/[._-]+/)[0]
        .replace(/[^a-zA-ZÀ-ÿ-]/g, '');
      const firstNameClean =
        providedFirst.length >= 2
          ? providedFirst.slice(0, 60)
          : emailToken.length >= 2
            ? emailToken.charAt(0).toUpperCase() + emailToken.slice(1, 60)
            : 'Membre';
      if (user) {
        if (user.passwordSecret) {
          throw new ApiError('Already registered.', {
            code: 'email_already_registered',
            status: 409,
          });
        }
        user.passwordSecret = params.password;
      } else {
        const id = ++store.nextIds.users;
        const chosenSchool =
          store.schools.find((s) => s.id === params.schoolId) ?? store.schools[0];
        const isAdmin = ADMIN_EMAILS.includes(email);
        const reqRole = params.commuteRole ?? 'both';
        user = {
          id,
          uid,
          schoolEmail: email,
          firstName: firstNameClean,
          lastName: params.lastName?.trim() || '',
          schoolId: chosenSchool?.id ?? 1,
          schoolName:
            chosenSchool?.name ??
            'Centre de formation professionnelle des Riverains (CFPR)',
          role: isAdmin ? 'admin' : 'student',
          authProvider: 'email',
          commuteRole: reqRole,
          nurturingOptIn: params.nurturingOptIn ?? true,
          emailVerified: true,
          accountApprovalStatus: isAdmin ? 'approved' : 'pending',
          driverApprovalStatus: isAdmin
            ? 'approved'
            : reqRole === 'passenger'
              ? 'none'
              : 'pending',
          approvalReviewedAt: null,
          approvalNote: '',
          defaultSeats: 3,
          preferredAmenities: ['non_fumeur'],
          passwordSecret: params.password,
          memberSince: 'Nov 2026',
        };
        store.users.push(user);
      }
    } else {
      if (!user) {
        throw new ApiError('Invalid credentials.', {
          code: 'invalid_credentials',
          status: 401,
        });
      }
      if (!user.passwordSecret) {
        if (params.registrationMode === 'setup_password') {
          user.passwordSecret = params.password;
        } else {
          throw new ApiError('Setup required.', {
            code: 'password_setup_required',
            status: 409,
          });
        }
      } else if (user.passwordSecret !== params.password) {
        throw new ApiError('Invalid credentials.', {
          code: 'invalid_credentials',
          status: 401,
        });
      }
    }

    store.activeUserId = user.id;
    appendMockEvent(store, 'auth', 'password_auth', `Signed in ${email}`);
    saveMockStore(store);
    const session = buildSessionPayload(store);
    return { token: session.token!, user: session.user! };
  }

  async verifyEmailCode(params: {
    email: string;
    code: string;
  }): Promise<{ token: string; user: UserProfile }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const email = normalizeEmail(params.email);
    if (!isAcceptedMemberEmail(email)) {
      throw new ApiError(
        'Accès réservé au CSSDA (@ele.cssda.gouv.qc.ca ou @cssda.gouv.qc.ca).',
        { code: 'cssda_domain_required', status: 403 }
      );
    }
    const uid = `school_${email}`;
    const user = store.users.find(
      (u) => (u.uid === uid || normalizeEmail(u.schoolEmail) === email) && !u.deletedAt
    );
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

    if (payload.lastName !== undefined) {
      user.lastName = payload.lastName.trim().slice(0, 60);
    }

    if (payload.schoolId !== undefined && payload.schoolId !== null) {
      const school = store.schools.find((s) => s.id === payload.schoolId);
      if (school) {
        user.schoolId = school.id;
        user.schoolName = school.name;
      }
    }

    if (payload.commuteRole !== undefined) {
      user.commuteRole = payload.commuteRole;
      if (
        user.role !== 'admin' &&
        (payload.commuteRole === 'driver' || payload.commuteRole === 'both') &&
        (user.driverApprovalStatus === undefined ||
          user.driverApprovalStatus === 'none')
      ) {
        user.driverApprovalStatus = 'pending';
      }
    }
    if (payload.nurturingOptIn !== undefined)
      user.nurturingOptIn = payload.nurturingOptIn;
    if (payload.showSchoolOnProfile !== undefined)
      user.showSchoolOnProfile = payload.showSchoolOnProfile;
    if (payload.allowDirectMessages !== undefined)
      user.allowDirectMessages = payload.allowDirectMessages;
    if (payload.sameSchoolOnly !== undefined)
      user.sameSchoolOnly = payload.sameSchoolOnly;
    if (payload.hideAvatarPublicly !== undefined)
      user.hideAvatarPublicly = payload.hideAvatarPublicly;
    if (payload.vehicleModel !== undefined)
      user.vehicleModel = payload.vehicleModel.trim().slice(0, 80);
    if (payload.vehicleColor !== undefined)
      user.vehicleColor = payload.vehicleColor.trim().slice(0, 40);
    if (payload.vehicleBodyType !== undefined)
      user.vehicleBodyType = payload.vehicleBodyType;
    if (payload.vehiclePowertrain !== undefined)
      user.vehiclePowertrain = payload.vehiclePowertrain;
    if (payload.fuelLPer100Km !== undefined) {
      user.fuelLPer100Km = Math.max(
        0,
        Math.min(25, Math.round(payload.fuelLPer100Km * 10) / 10)
      );
    }
    if (payload.winterTiresEquipped !== undefined)
      user.winterTiresEquipped = payload.winterTiresEquipped;
    if (payload.trunkCapacity !== undefined)
      user.trunkCapacity = payload.trunkCapacity;
    if (payload.licensePlate !== undefined)
      user.licensePlate = payload.licensePlate.trim().toUpperCase().slice(0, 12);
    if (payload.revealFullPlateAtPickup !== undefined)
      user.revealFullPlateAtPickup = payload.revealFullPlateAtPickup;
    if (payload.driverAttestationAccepted !== undefined) {
      user.driverAttestationAcceptedAt = payload.driverAttestationAccepted
        ? user.driverAttestationAcceptedAt ?? new Date().toISOString()
        : null;
    }
    if (payload.favoriteCorridors !== undefined) {
      user.favoriteCorridors = payload.favoriteCorridors.slice(0, 8);
    }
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
    if (payload.bannerUrl !== undefined) {
      const check = validatePhotoDataUrl(payload.bannerUrl);
      if (!check.valid) {
        throw new ApiError('Invalid banner photo format or size', {
          code: 'photo_invalid',
          status: 400,
        });
      }
      user.bannerUrl = check.sanitized;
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
      schemaVersion: 'ridemate-law25-export-v2',
      lawCompliance: 'Loi 25 du Québec (RLRQ, c. P-39.1)',
      exportedAt: new Date().toISOString(),
      legalBasis: 'Quebec Law 25 — Right to Data Portability',
      profile: buildSessionPayload(store).user,
      privacySettings: {
        showSchoolOnProfile: user.showSchoolOnProfile ?? true,
        allowDirectMessages: user.allowDirectMessages ?? true,
        sameSchoolOnly: user.sameSchoolOnly ?? false,
        hideAvatarPublicly: user.hideAvatarPublicly ?? false,
      },
      offers: myOffers,
      bookings: myBookings,
      favorites: myFavorites,
      conversations: myConversations,
      messages: myMessages,
      corridorAlerts: store.corridorAlerts,
      rideTemplates: store.rideTemplates.filter((t) => t.ownerId === user.id),
      driverLedger: store.driverLedger.filter((l) => l.driverId === user.id),
      passengerReviews: store.passengerReviews.filter(
        (r) => r.driverId === user.id || r.passengerId === user.id
      ),
      regularRiders: store.regularRiders.filter(
        (r) => r.driverId === user.id || r.passengerId === user.id
      ),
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

    store.rideTemplates = store.rideTemplates.filter((t) => t.ownerId !== user.id);
    store.driverLedger = store.driverLedger.filter((l) => l.driverId !== user.id);
    store.regularRiders = store.regularRiders.filter(
      (r) => r.driverId !== user.id && r.passengerId !== user.id
    );
    store.waitlist = store.waitlist.filter((w) => w.passengerId !== user.id);

    user.firstName = 'Compte supprimé';
    user.schoolEmail = `deleted-${user.id}@deleted.invalid`;
    user.emailVerified = false;
    user.bio = '';
    user.avatarUrl = null;
    user.bannerUrl = null;
    user.licensePlate = '';
    user.favoriteCorridors = [];
    user.deletedAt = nowIso;
    store.activeUserId = null;

    appendMockEvent(store, 'auth', 'law25_account_deleted', `Anonymized user #${user.id}`);
    saveMockStore(store);
    return { deleted: true };
  }

  async listSchools(): Promise<SchoolItem[]> {
    await applyResilienceGate({ allowOffline: true });
    const raw = structuredClone(loadMockStore().schools);
    const enriched = raw.map((s) => {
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

  async registerSchool(_params: {
    name: string;
    formattedAddress?: string;
    placeId?: string;
    lat?: number;
    lng?: number;
    institutionType?: string;
    verifiedByGoogle?: boolean;
  }): Promise<{ school: SchoolItem; created: boolean }> {
    await applyResilienceGate();
    throw new ApiError(
      'Le répertoire est restreint aux 20 établissements officiels du CSSDA.',
      {
        code: 'school_creation_disabled',
        status: 403,
      }
    );
  }

  async listPublicOffers(filters: OfferSearchFilters = {}): Promise<RideOffer[]> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const viewer = store.activeUserId
      ? store.users.find((u) => u.id === store.activeUserId && !u.deletedAt) ?? null
      : null;
    const blockedSet = getBlockedSetFor(store, store.activeUserId);
    const activeAuthors = new Map(
      store.users.filter((u) => !u.deletedAt).map((u) => [u.id, u])
    );
    const hydrated = store.offers
      .filter((o) => {
        const author = activeAuthors.get(o.authorId);
        if (!author) return false;
        if (
          author.sameSchoolOnly &&
          viewer &&
          viewer.id !== author.id &&
          viewer.schoolId &&
          author.schoolId &&
          author.schoolId !== viewer.schoolId
        ) {
          return false;
        }
        if (
          filters.sameSchoolOnly &&
          viewer?.schoolId &&
          author.schoolId !== viewer.schoolId
        ) {
          return false;
        }
        if (
          filters.nonSmoking &&
          !o.ridePreferences?.includes('non_fumeur') &&
          o.nonSmoking !== true
        ) {
          return false;
        }
        return true;
      })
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

    if (
      user.role !== 'admin' &&
      (user.accountApprovalStatus ?? 'approved') !== 'approved'
    ) {
      throw new ApiError(
        'Votre compte CSSDA est en attente de validation par un administrateur.',
        { code: 'account_approval_required', status: 403 }
      );
    }
    const effectiveDriverStatus =
      user.driverApprovalStatus ??
      (user.commuteRole === 'passenger' ? 'none' : 'approved');
    if (user.role !== 'admin' && effectiveDriverStatus !== 'approved') {
      throw new ApiError(
        'Votre statut conducteur doit être accepté par un administrateur CSSDA avant de publier un trajet.',
        { code: 'driver_approval_required', status: 403 }
      );
    }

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
        : (findMatchingSpotCoords(payload.departure) ??
          (await geocodePlaceOnline(payload.departure)));
    const destCoords =
      payload.destinationLat != null && payload.destinationLng != null
        ? { lat: payload.destinationLat, lng: payload.destinationLng }
        : (findMatchingSpotCoords(payload.destination) ??
          (await geocodePlaceOnline(payload.destination)));

    const guardrail = evaluateNonProfitGuardrails({
      description: payload.description ?? '',
    });
    if (!guardrail.allowed) {
      throw new ApiError(
        guardrail.reason === 'commercial_language'
          ? 'Commercial pricing terms are not allowed under Quebec SAAQ non-profit carpooling rules.'
          : 'Daily or weekly non-profit ride limit reached.',
        {
          code: guardrail.reason ?? 'non_profit_guardrail',
          status: guardrail.reason === 'non_profit_frequency_cap' ? 429 : 400,
        }
      );
    }

    const prefs = sanitizeRidePreferences(payload.ridePreferences)
      .split(',')
      .filter(Boolean);
    const createdRows: StoredMockOffer[] = [];
    const hasSeries =
      (payload.recurrenceDays && payload.recurrenceDays.length > 0) ||
      Boolean(payload.createReturnTrip);
    const seriesId = hasSeries ? `series-${Date.now()}` : null;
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
        initialSeats: payload.seats,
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
        approvalMode: payload.approvalMode ?? 'manual',
        costShareMode: 'free',
        waitWindowMinutes: payload.waitWindowMinutes ?? 5,
        maxDetourMinutes: payload.maxDetourMinutes ?? 5,
        campusOnly: Boolean(payload.campusOnly),
        maxBackSeatTwo: Boolean(payload.maxBackSeatTwo),
        approvedMeetingSpots: payload.approvedMeetingSpots
          ? structuredClone(payload.approvedMeetingSpots)
          : undefined,
        tripPhase: 'scheduled',
        delayMinutes: 0,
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

    const baseDateStr = getMontrealDateString(payload.departureTime);
    const baseTimeStr = getMontrealTimeString(payload.departureTime);
    const occurrences = expandRecurringSeriesDates({
      baseDateStr,
      timeStr: baseTimeStr,
      weekdays: payload.recurrenceDays,
      weeksCount: payload.weeksCount ?? 1,
      createReturnTrip: Boolean(payload.createReturnTrip),
      returnTime: payload.returnTime,
    });

    for (let i = 0; i < occurrences.length; i++) {
      const occ = occurrences[i];
      const outbound = pushOffer(
        payload.departure,
        payload.destination,
        depCoords?.lat ?? null,
        depCoords?.lng ?? null,
        destCoords?.lat ?? null,
        destCoords?.lng ?? null,
        i === 0 ? new Date(payload.departureTime).toISOString() : occ.outboundIso,
        payload.recurrenceDays
      );

      if (occ.returnIso) {
        const retOffer = pushOffer(
          payload.destination,
          payload.departure,
          destCoords?.lat ?? null,
          destCoords?.lng ?? null,
          depCoords?.lat ?? null,
          depCoords?.lng ?? null,
          occ.returnIso,
          payload.recurrenceDays
        );
        outbound.returnOfferId = retOffer.id;
        retOffer.returnOfferId = outbound.id;
      }
    }

    const primaryOffer = createdRows[0];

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

    if (payload.pausedAt !== undefined) {
      offer.pausedAt = payload.pausedAt;
    }

    if (payload.status !== undefined && payload.departure === undefined) {
      offer.status = payload.status;
      if (payload.status === 'full') {
        offer.seats = 0;
      } else if (payload.status === 'open' && offer.seats === 0) {
        const acceptedSeats = store.bookings
          .filter((b) => b.offerId === offer.id && b.status === 'accepted')
          .reduce((sum, b) => sum + b.seatsRequested, 0);
        const restored = Math.max(1, (offer.initialSeats ?? 1) - acceptedSeats);
        offer.seats = Math.min(MAX_SEATS, restored);
      }
    } else if (
      payload.departure !== undefined ||
      payload.destination !== undefined ||
      payload.departureTime !== undefined ||
      payload.seats !== undefined ||
      payload.description !== undefined
    ) {
      const nextDep = payload.departure ?? offer.departure;
      const nextDest = payload.destination ?? offer.destination;
      const nextTime = payload.departureTime ?? offer.departureTime;
      const nextSeats = payload.seats ?? offer.seats;
      const nextDesc = payload.description ?? offer.description;

      const guardrail = evaluateNonProfitGuardrails({ description: nextDesc });
      if (!guardrail.allowed) {
        throw new ApiError('Commercial pricing terms are not allowed.', {
          code: guardrail.reason ?? 'commercial_language',
          status: 400,
        });
      }

      const validation = validateOfferInput({
        departure: nextDep,
        destination: nextDest,
        departureTime: nextTime,
        seats: Math.max(1, nextSeats),
        description: nextDesc,
      });
      if (!validation.valid) {
        throw new ApiError('Validation failed', {
          code: 'validation_failed',
          status: 400,
          details: validation.errors,
        });
      }

      const timeOrRouteChanged =
        nextDep.trim() !== offer.departure ||
        nextDest.trim() !== offer.destination ||
        new Date(nextTime).getTime() !== new Date(offer.departureTime).getTime();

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
      if (payload.approvalMode !== undefined)
        offer.approvalMode = payload.approvalMode;
      if (payload.costShareMode !== undefined)
        offer.costShareMode = payload.costShareMode;
      if (payload.waitWindowMinutes !== undefined)
        offer.waitWindowMinutes = payload.waitWindowMinutes;
      if (payload.maxDetourMinutes !== undefined)
        offer.maxDetourMinutes = payload.maxDetourMinutes;
      if (payload.campusOnly !== undefined) offer.campusOnly = payload.campusOnly;
      if (payload.maxBackSeatTwo !== undefined)
        offer.maxBackSeatTwo = payload.maxBackSeatTwo;
      if (payload.approvedMeetingSpots !== undefined)
        offer.approvedMeetingSpots = structuredClone(payload.approvedMeetingSpots);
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

      // Notify all confirmed passengers automatically if departure time/route changed
      if (timeOrRouteChanged) {
        const nowIso = new Date().toISOString();
        const confirmed = store.bookings.filter(
          (b) => b.offerId === offer.id && b.status === 'accepted'
        );
        for (const b of confirmed) {
          store.messages.push({
            id: ++store.nextIds.messages,
            conversationId: b.conversationId,
            senderId: user.id,
            senderFirstName: user.firstName,
            body: `${user.firstName} a modifié l’horaire ou le trajet. Vous pouvez annuler sans pénalité si cela ne convient plus.`,
            emailNotified: true,
            sentAt: nowIso,
            messageType: 'system_booking',
            systemMeta: {
              event: 'offer_modified',
              bookingId: b.id,
              seatsRequested: b.seatsRequested,
              actorName: user.firstName,
            },
          });
          const conv = store.conversations.find((c) => c.id === b.conversationId);
          if (conv && !conv.unreadByUserIds.includes(b.passengerId)) {
            conv.unreadByUserIds.push(b.passengerId);
          }
        }
      }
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
    const acceptedSeatsCount = store.bookings
      .filter((b) => b.offerId === offer.id && b.status === 'accepted')
      .reduce((sum, b) => sum + b.seatsRequested, 0);

    const guard = computeSeatOccupancyGuard({
      currentFreeSeats: offer.seats,
      initialSeats: offer.initialSeats,
      acceptedSeatsCount,
      delta,
    });
    if (!guard.allowed) {
      throw new ApiError(
        guard.reason === 'seat_capacity_conflict'
          ? 'Cannot reduce seats below confirmed bookings.'
          : 'Maximum seat capacity reached.',
        { code: guard.reason ?? 'seat_capacity_conflict', status: 409 }
      );
    }

    offer.seats = guard.nextFreeSeats;
    offer.initialSeats = guard.nextTotalCapacity;
    offer.status = guard.nextFreeSeats === 0 ? 'full' : 'open';
    appendMockEvent(
      store,
      'offer',
      'offer_seats_adjusted',
      `Offer #${offer.id} seats → ${guard.nextFreeSeats}`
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
    if (
      user.role !== 'admin' &&
      (user.accountApprovalStatus ?? 'approved') !== 'approved'
    ) {
      throw new ApiError(
        'Votre compte CSSDA doit être approuvé par un administrateur avant de réserver une place.',
        { code: 'account_approval_required', status: 403 }
      );
    }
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

    const spotCoords =
      payload.meetingSpotLat != null && payload.meetingSpotLng != null
        ? { lat: payload.meetingSpotLat, lng: payload.meetingSpotLng }
        : findMatchingSpotCoords(payload.meetingSpotLabel);
    const estimatedDetourMinutes =
      spotCoords &&
      offer.departureLat != null &&
      offer.departureLng != null &&
      offer.destinationLat != null &&
      offer.destinationLng != null
        ? computeWaypointDetourMinutes(
            { lat: offer.departureLat, lng: offer.departureLng },
            { lat: offer.destinationLat, lng: offer.destinationLng },
            spotCoords
          )
        : 0;

    // Check instant approval rules (verified student or regular rider with autoAccept)
    const isRegularAuto = store.regularRiders.some(
      (r) =>
        r.driverId === offer.authorId &&
        r.passengerId === user.id &&
        r.autoAccept
    );
    const shouldInstantAccept =
      (offer.approvalMode === 'instant_verified' && user.emailVerified) ||
      (offer.approvalMode === 'instant_regulars' && isRegularAuto);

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
      status: shouldInstantAccept ? 'accepted' : 'pending',
      boardingStatus: shouldInstantAccept ? 'waiting' : undefined,
      estimatedDetourMinutes,
      cancellationKind: null,
      reviewedByPassenger: false,
      reviewedByDriver: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.bookings.unshift(booking);

    if (shouldInstantAccept) {
      offer.seats = Math.max(0, offer.seats - booking.seatsRequested);
      if (offer.seats === 0) offer.status = 'full';
    }

    // System message + passenger message
    store.messages.push({
      id: ++store.nextIds.messages,
      conversationId: conv.id,
      senderId: user.id,
      senderFirstName: user.firstName,
      body: shouldInstantAccept
        ? `Réservation confirmée instantanément (${booking.seatsRequested} place${booking.seatsRequested > 1 ? 's' : ''} · ${booking.meetingSpotLabel}).`
        : `Demande de réservation envoyée (${booking.seatsRequested} place${booking.seatsRequested > 1 ? 's' : ''} · ${booking.meetingSpotLabel}).`,
      emailNotified: true,
      sentAt: nowIso,
      messageType: 'system_booking',
      systemMeta: {
        event: shouldInstantAccept ? 'booking_accepted' : 'booking_requested',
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
    action: BookingTransitionAction,
    options?: TransitionBookingOptions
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
    if (action === 'accept') {
      booking.boardingStatus = 'waiting';
    }
    if (action === 'decline') {
      booking.declineReason = options?.declineReason ?? null;
      booking.counterProposedSpot = options?.counterProposedSpot ?? null;
    }

    offer.seats = res.nextOfferSeats;
    offer.status = res.nextOfferStatus;
    if (action === 'complete') {
      offer.completedAt = nowIso;
      offer.tripPhase = 'completed';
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
      if (isBlockedEitherWay(store, uid, peerId)) continue;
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
    if (isBlockedEitherWay(store, user.id, peerId)) {
      return {
        isBlocked: true,
        messages: [],
      };
    }
    const messages = store.messages
      .filter((m) => m.conversationId === conv.id)
      .sort((a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime());

    return {
      isBlocked: false,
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
    if (
      user.role !== 'admin' &&
      (user.accountApprovalStatus ?? 'approved') !== 'approved'
    ) {
      throw new ApiError(
        'Votre compte CSSDA doit être approuvé par un administrateur avant de démarrer une conversation.',
        { code: 'account_approval_required', status: 403 }
      );
    }
    const offer = store.offers.find(
      (o) => o.id === params.offerId && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    const offerAuthor = store.users.find((u) => u.id === offer.authorId);
    if (
      offerAuthor?.allowDirectMessages === false &&
      offer.authorId !== user.id
    ) {
      throw new ApiError('This member has disabled direct messages.', {
        code: 'messages_disabled_by_user',
        status: 403,
      });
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

  async editMessage(
    conversationId: number,
    messageId: number,
    body: string
  ): Promise<{ message: ChatMessage }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const trimmed = body.trim();
    if (!trimmed || trimmed.length > 1000) {
      throw new ApiError('Invalid message body', {
        code: 'validation_error',
        status: 400,
      });
    }
    const msg = store.messages.find(
      (m) => m.id === messageId && m.conversationId === conversationId
    );
    if (!msg) {
      throw new ApiError('Message not found', {
        code: 'not_found',
        status: 404,
      });
    }
    if (msg.senderId !== user.id || msg.messageType === 'system_booking') {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    if (msg.deletedAt) {
      throw new ApiError('Message deleted', {
        code: 'message_deleted',
        status: 409,
      });
    }
    msg.body = trimmed;
    msg.editedAt = new Date().toISOString();
    saveMockStore(store);
    return { message: structuredClone(msg) };
  }

  async deleteMessage(
    conversationId: number,
    messageId: number
  ): Promise<{ deleted: true; message: ChatMessage }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const msg = store.messages.find(
      (m) => m.id === messageId && m.conversationId === conversationId
    );
    if (!msg) {
      throw new ApiError('Message not found', {
        code: 'not_found',
        status: 404,
      });
    }
    if (msg.senderId !== user.id || msg.messageType === 'system_booking') {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    msg.body = '';
    msg.deletedAt = new Date().toISOString();
    saveMockStore(store);
    return { deleted: true, message: structuredClone(msg) };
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

  async getRealtimeConversationSubscription(): Promise<null> {
    return null;
  }

  async getDriverProfile(
    driverId: number,
    locale: Locale = 'fr'
  ): Promise<DriverTrackRecord | null> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    if (
      store.activeUserId &&
      store.activeUserId !== driverId &&
      isBlockedEitherWay(store, store.activeUserId, driverId)
    ) {
      return null;
    }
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

    const realMetrics = computeRealDriverMetrics({
      driverId: user.id,
      offers: store.offers,
      bookings: store.bookings,
      reviews: store.reviews,
    });
    const completedRides = Math.max(
      realMetrics.completedRides,
      authorStats.completedRides ?? 0
    );
    const isNewDriver = reviews.length === 0 && completedRides === 0;
    const badges: DriverTrackRecord['badges'] = [];
    if (user.emailVerified) badges.push('verified_campus');
    if (user.winterTiresEquipped) badges.push('winter_ready');
    if (completedRides >= 10) badges.push('experienced_10');
    if (
      realMetrics.avgResponseMinutes !== null &&
      realMetrics.avgResponseMinutes <= 15
    ) {
      badges.push('fast_responder');
    }

    return {
      driverId: user.id,
      firstName: user.firstName,
      schoolName: user.schoolName ?? 'Campus',
      avatarUrl: user.hideAvatarPublicly ? null : (user.avatarUrl ?? null),
      bannerUrl: user.bannerUrl ?? null,
      emailVerified: user.emailVerified,
      rating: realMetrics.rating ?? authorStats.rating ?? null,
      reviewCount: reviews.length,
      completedRides,
      punctualityPercent: realMetrics.punctualityPercent,
      avgResponseMinutes: realMetrics.avgResponseMinutes,
      acceptanceRatePercent: realMetrics.acceptanceRatePercent,
      memberSince: user.memberSince ?? '2026',
      vehicleSummary: [user.vehicleModel, user.vehicleColor]
        .filter(Boolean)
        .join(' · '),
      bio: user.bio ?? '',
      isNewDriver,
      winterTiresEquipped: Boolean(user.winterTiresEquipped),
      vehiclePowertrain: user.vehiclePowertrain ?? 'gas',
      badges,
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

  private toAdminMemberItem(u: StoredMockUser): AdminMemberItem {
    const isAdmin = u.role === 'admin' || ADMIN_EMAILS.includes(normalizeEmail(u.schoolEmail));
    return {
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName ?? '',
      schoolEmail: u.schoolEmail,
      schoolId: u.schoolId,
      schoolName: u.schoolName,
      role: isAdmin ? 'admin' : 'student',
      commuteRole: u.commuteRole ?? 'both',
      emailVerified: u.emailVerified,
      accountApprovalStatus: isAdmin
        ? 'approved'
        : (u.accountApprovalStatus ?? 'approved'),
      driverApprovalStatus: isAdmin
        ? 'approved'
        : (u.driverApprovalStatus ??
          (u.commuteRole === 'passenger' ? 'none' : 'approved')),
      approvalReviewedAt: u.approvalReviewedAt ?? null,
      approvalNote: u.approvalNote ?? '',
      vehicleModel: u.vehicleModel ?? '',
      vehicleColor: u.vehicleColor ?? '',
      createdAt: new Date().toISOString(),
    };
  }

  async listAdminMembers(): Promise<AdminMemberItem[]> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const user = requireActiveUser(store);
    if (user.role !== 'admin') {
      throw new ApiError('Admin access required', {
        code: 'forbidden',
        status: 403,
      });
    }
    const items = store.users
      .filter((u) => !u.deletedAt)
      .map((u) => this.toAdminMemberItem(u));
    items.sort((a, b) => {
      const aPending =
        a.accountApprovalStatus === 'pending' ||
        a.driverApprovalStatus === 'pending';
      const bPending =
        b.accountApprovalStatus === 'pending' ||
        b.driverApprovalStatus === 'pending';
      if (aPending !== bPending) return aPending ? -1 : 1;
      return b.id - a.id;
    });
    return items;
  }

  async preauthorizeAdminMember(params: {
    email: string;
    firstName: string;
    lastName?: string;
    schoolId?: number | null;
    commuteRole: 'passenger' | 'driver' | 'both';
    approvalNote?: string;
  }): Promise<{ member: AdminMemberItem; created: boolean }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const adminUser = requireActiveUser(store);
    if (adminUser.role !== 'admin') {
      throw new ApiError('Admin access required', {
        code: 'forbidden',
        status: 403,
      });
    }
    const email = normalizeEmail(params.email);
    if (!isValidEmailAddress(email)) {
      throw new ApiError('Invalid email address', {
        code: 'invalid_email',
        status: 400,
      });
    }
    if (!isAcceptedMemberEmail(email)) {
      throw new ApiError(
        'Accès réservé au CSSDA (@ele.cssda.ca, @cssda.ca, @ele.cssda.gouv.qc.ca ou @cssda.gouv.qc.ca).',
        { code: 'cssda_domain_required', status: 403 }
      );
    }
    const chosenSchool =
      store.schools.find((s) => s.id === params.schoolId) ?? store.schools[0];
    const uid = `school_${email}`;
    const existing = store.users.find(
      (u) => (u.uid === uid || normalizeEmail(u.schoolEmail) === email) && !u.deletedAt
    );
    const nowIso = new Date().toISOString();

    if (existing) {
      existing.firstName = params.firstName.trim() || existing.firstName;
      if (params.lastName !== undefined) existing.lastName = params.lastName.trim();
      if (params.schoolId && chosenSchool) {
        existing.schoolId = chosenSchool.id;
        existing.schoolName = chosenSchool.name;
      }
      existing.commuteRole = params.commuteRole;
      existing.accountApprovalStatus = 'approved';
      existing.driverApprovalStatus =
        params.commuteRole === 'passenger'
          ? (existing.driverApprovalStatus ?? 'none')
          : 'approved';
      existing.approvalReviewedAt = nowIso;
      if (params.approvalNote !== undefined) {
        existing.approvalNote = params.approvalNote.trim();
      }
      appendMockEvent(store, 'system', 'admin_member_approved', `${email} authorized`);
      saveMockStore(store);
      return { member: this.toAdminMemberItem(existing), created: false };
    }

    const id = ++store.nextIds.users;
    const isAdmin = ADMIN_EMAILS.includes(email);
    const created: StoredMockUser = {
      id,
      uid,
      schoolEmail: email,
      firstName: params.firstName.trim(),
      lastName: params.lastName?.trim() ?? '',
      schoolId: chosenSchool?.id ?? 1,
      schoolName: chosenSchool?.name ?? 'Campus',
      role: isAdmin ? 'admin' : 'student',
      authProvider: 'email',
      commuteRole: params.commuteRole,
      nurturingOptIn: true,
      emailVerified: false,
      accountApprovalStatus: 'approved',
      driverApprovalStatus: isAdmin
        ? 'approved'
        : params.commuteRole === 'passenger'
          ? 'none'
          : 'approved',
      approvalReviewedAt: nowIso,
      approvalNote: params.approvalNote?.trim() ?? '',
      defaultSeats: 3,
      preferredAmenities: ['non_fumeur'],
      memberSince: 'Dec 2026',
    };
    store.users.push(created);
    appendMockEvent(store, 'system', 'admin_member_preauthorized', `${email} pre-authorized`);
    saveMockStore(store);
    return { member: this.toAdminMemberItem(created), created: true };
  }

  async updateAdminMemberApproval(
    id: number,
    params: {
      accountApprovalStatus?: AccountApprovalStatus;
      driverApprovalStatus?: DriverApprovalStatus;
      role?: 'student' | 'admin';
      resetPassword?: boolean;
      approvalNote?: string;
    }
  ): Promise<{
    member: AdminMemberItem;
    resetLink?: string;
    emailDelivered?: boolean;
  }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const adminUser = requireActiveUser(store);
    if (adminUser.role !== 'admin') {
      throw new ApiError('Admin access required', {
        code: 'forbidden',
        status: 403,
      });
    }
    const target = store.users.find((u) => u.id === id && !u.deletedAt);
    if (!target) {
      throw new ApiError('Member not found', { code: 'not_found', status: 404 });
    }
    if (
      target.id === adminUser.id &&
      (params.accountApprovalStatus === 'rejected' ||
        params.driverApprovalStatus === 'rejected' ||
        params.role === 'student')
    ) {
      throw new ApiError('Cannot reject or demote own admin account', {
        code: 'cannot_modify_self',
        status: 400,
      });
    }

    if (params.role !== undefined) {
      target.role = params.role;
      if (params.role === 'admin') {
        target.accountApprovalStatus = 'approved';
        target.driverApprovalStatus = 'approved';
        target.commuteRole = 'both';
      }
    }
    let resetLink: string | undefined;
    if (params.resetPassword) {
      target.passwordSecret = null;
      resetLink = `http://localhost:3000/auth/reset-password?email=${encodeURIComponent(target.schoolEmail)}&token=${encodeURIComponent(`mock_reset_${target.id}`)}`;
      appendMockEvent(
        store,
        'system',
        'admin_password_reset',
        `${target.schoolEmail} password reset`
      );
    }

    if (params.accountApprovalStatus !== undefined) {
      target.accountApprovalStatus = params.accountApprovalStatus;
    }
    if (params.driverApprovalStatus !== undefined) {
      target.driverApprovalStatus = params.driverApprovalStatus;
      if (
        params.driverApprovalStatus === 'approved' &&
        params.accountApprovalStatus !== 'rejected'
      ) {
        target.accountApprovalStatus = 'approved';
        if (target.commuteRole === 'passenger') {
          target.commuteRole = 'both';
        }
      }
    }
    if (params.approvalNote !== undefined) {
      target.approvalNote = params.approvalNote.trim();
    }
    target.approvalReviewedAt = new Date().toISOString();
    appendMockEvent(
      store,
      'system',
      'admin_member_updated',
      `${target.schoolEmail} → account:${target.accountApprovalStatus}, driver:${target.driverApprovalStatus}`
    );
    saveMockStore(store);
    return {
      member: this.toAdminMemberItem(target),
      ...(resetLink ? { resetLink, emailDelivered: false } : {}),
    };
  }

  async deleteAdminMember(
    id: number
  ): Promise<{ deleted: boolean; id: number }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const adminUser = requireActiveUser(store);
    if (adminUser.role !== 'admin') {
      throw new ApiError('Admin access required', {
        code: 'forbidden',
        status: 403,
      });
    }
    const target = store.users.find((u) => u.id === id && !u.deletedAt);
    if (!target) {
      throw new ApiError('Member not found', { code: 'not_found', status: 404 });
    }
    if (target.id === adminUser.id) {
      throw new ApiError('Cannot remove own admin account', {
        code: 'cannot_modify_self',
        status: 400,
      });
    }
    const nowIso = new Date().toISOString();
    target.deletedAt = nowIso;
    for (const offer of store.offers) {
      if (offer.authorId === target.id && offer.status === 'open') {
        offer.status = 'deleted';
      }
    }
    appendMockEvent(
      store,
      'system',
      'admin_member_removed',
      `${target.schoolEmail} removed`
    );
    saveMockStore(store);
    return { deleted: true, id };
  }

  async planRoute(payload: PlanRoutePayload): Promise<PlannedRouteSummary> {
    await applyResilienceGate({ allowOffline: true });
    const originResolved =
      (payload.originLat != null && payload.originLng != null
        ? { lat: payload.originLat, lng: payload.originLng }
        : findMatchingSpotCoords(payload.originLabel ?? '') ??
          (await geocodePlaceOnline(payload.originLabel ?? ''))) ?? {
        lat: 45.7511,
        lng: -73.4702,
      };
    const destResolved =
      (payload.destinationLat != null && payload.destinationLng != null
        ? { lat: payload.destinationLat, lng: payload.destinationLng }
        : findMatchingSpotCoords(payload.destinationLabel ?? '') ??
          (await geocodePlaceOnline(payload.destinationLabel ?? ''))) ?? {
        lat: 45.7635,
        lng: -73.4338,
      };

    const originLabel =
      payload.originLabel?.trim() || 'Repentigny — Secteur Le Gardeur';
    const destinationLabel =
      payload.destinationLabel?.trim() ||
      'Centre de formation professionnelle des Riverains (CFPR)';

    // Vrai tracé routier (OSRM) dans le navigateur ; repli sur le tracé local hors ligne.
    const live = await fetchOsrmRoutes(originResolved, destResolved);
    if (live && live.length > 0) {
      return {
        originLabel,
        destinationLabel,
        origin: originResolved,
        destination: destResolved,
        distanceKm: live[0].distanceKm,
        durationMinutes: live[0].durationMinutes,
        encodedPolyline: null,
        coordinates: live[0].coordinates,
        alternatives: live,
        source: 'osrm',
      };
    }

    return buildOfflinePlannedRoute({
      originLabel,
      destinationLabel,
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
          `- **Main drop-off zone** (${loc}) — well-lit curb, cameras, and easy turnaround for drivers.`,
          `- **Municipal public parking lot** (${loc}) — sheltered, well-lit waiting area with easy vehicle access.`,
          `- **CSSDA school / centre main entrance**${params.destination ? ` (${params.destination})` : ''} — clear landmark for return pickups.`,
        ].join('\n'),
        places: [
          { title: `${loc} — Main drop-off`, uri: enc(`${loc} Québec`) },
          {
            title: `${params.destination || 'CSSDA'} — Main entrance`,
            uri: enc(`${params.destination || loc} CSSDA Québec`),
          },
        ],
      };
    }

    return {
      text: [
        `### Points de rencontre publics recommandés près de **${loc}**`,
        '',
        `- **Dépose-minute principal** (${loc}) — zone éclairée, achalandée et facile d'arrêt pour la voiture.`,
        `- **Stationnement public municipal** (${loc}) — repère visible, éclairé et accessible en hiver.`,
        `- **Entrée principale de l'établissement CSSDA**${params.destination ? ` (${params.destination})` : ''} — repère simple et sécuritaire pour le retour.`,
      ].join('\n'),
      places: [
        { title: `${loc} — Dépose-minute`, uri: enc(`${loc} Québec`) },
        {
          title: `${params.destination || 'CSSDA'} — Entrée principale`,
          uri: enc(`${params.destination || loc} CSSDA Québec`),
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
    const corridor = `${params.departure || 'Repentigny'} → ${params.destination || 'CFP des Riverains'}`;

    if (params.mode === 'rules') {
      if (params.locale === 'en') {
        return {
          text: [
            '### 100% Free Carpooling Rules (CSSDA)',
            '',
            '- **Completely free ($0):** RideMate CSSDA is strictly for free mutual aid between CSSDA students and staff. No fares, no fuel charges, no commercial trips.',
            '- **Personal auto insurance:** Standard Quebec passenger-vehicle insurance covers free carpooling.',
            '- **Verified CSSDA community:** Access is restricted to @ele.cssda.gouv.qc.ca and @cssda.gouv.qc.ca accounts.',
          ].join('\n'),
          sources: [
            {
              title: 'CSSDA — Centre de services scolaire des Affluents',
              uri: 'https://cssda.gouv.qc.ca/',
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
          '### Cadre du covoiturage 100 % gratuit (CSSDA)',
          '',
          '- **Entièrement gratuit (0 $) :** RideMate CSSDA est réservé à l’entraide gratuite entre élèves et membres du personnel du CSSDA. Aucun prix ni paiement.',
          '- **Assurance auto personnelle :** Le covoiturage gratuit entre collègues ou élèves est couvert par votre assurance personnelle.',
          '- **Réseau fermé CSSDA :** Accès strictement réservé aux comptes @ele.cssda.gouv.qc.ca et @cssda.gouv.qc.ca.',
        ].join('\n'),
        sources: [
          { title: 'CSSDA — Centre de services scolaire des Affluents', uri: 'https://cssda.gouv.qc.ca/' },
          { title: 'CAI — Loi 25 sur la protection des renseignements', uri: 'https://www.cai.gouv.qc.ca/' },
        ],
      };
    }

    if (params.locale === 'en') {
      return {
        text: [
          `### Commute advisory for **${corridor}**`,
          '',
          '- **Peak window (07:20–08:30):** Allow 5–10 extra minutes along A-640, A-40, and boul. des Seigneurs / Notre-Dame.',
          '- **Winter readiness:** Confirm pickup spot visibility 10 minutes ahead in snow or freezing rain.',
          '- **Carpool coordination:** Confirm your exact public meeting spot with the driver via RideMate messages before leaving.',
        ].join('\n'),
        sources: [
          { title: 'Québec 511 — Live road conditions', uri: 'https://www.quebec511.info/' },
          { title: 'CSSDA — Establishments directory', uri: 'https://cssda.gouv.qc.ca/' },
        ],
      };
    }

    return {
      text: [
        `### Info circulation pour **${corridor}**`,
        '',
        '- **Pointe matinale (7 h 20 – 8 h 30) :** Prévoyez 5 à 10 minutes de marge sur les autoroutes 640 et 40 ainsi que sur les axes Notre-Dame et des Seigneurs.',
        '- **Météo & hiver :** Confirmez le repère exact 10 minutes avant le départ par messagerie.',
        '- **Coordination covoiturage :** Confirmez le point de rencontre public exact avec le conducteur dans la messagerie avant de partir.',
      ].join('\n'),
      sources: [
        { title: 'Québec 511 — État du réseau routier', uri: 'https://www.quebec511.info/' },
        { title: 'CSSDA — Répertoire des établissements', uri: 'https://cssda.gouv.qc.ca/' },
      ],
    };
  }

  // =========================================================================
  // Driver Suite v4 Operations (Readiness, Templates, Series, Broadcast, Live, Waitlist, Ledger, Regulars, Mutual Reviews)
  // =========================================================================

  async updateDriverReadiness(
    payload: UpdateProfilePayload
  ): Promise<{ user: UserProfile; readiness: DriverReadinessReport }> {
    const { user } = await this.updateProfile(payload);
    const readiness = computeDriverReadiness(user);
    return { user, readiness };
  }

  async listRideTemplates(): Promise<RideTemplate[]> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    if (!store.activeUserId) return [];
    return structuredClone(
      store.rideTemplates.filter((t) => t.ownerId === store.activeUserId)
    );
  }

  async saveRideTemplate(
    payload: SaveRideTemplatePayload
  ): Promise<{ template: RideTemplate }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const mine = store.rideTemplates.filter((t) => t.ownerId === user.id);
    if (mine.length >= 15) {
      throw new ApiError('Maximum 15 ride templates reached', {
        code: 'max_templates_reached',
        status: 409,
      });
    }
    const template: RideTemplate = {
      id: `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ownerId: user.id,
      name: payload.name.trim().slice(0, 80) || `${payload.departure} → ${payload.destination}`,
      departure: payload.departure.trim(),
      destination: payload.destination.trim(),
      departureLat: payload.departureLat ?? null,
      departureLng: payload.departureLng ?? null,
      destinationLat: payload.destinationLat ?? null,
      destinationLng: payload.destinationLng ?? null,
      defaultTime: payload.defaultTime || '08:00',
      seats: Math.max(1, Math.min(MAX_SEATS, payload.seats)),
      createReturnTrip: payload.createReturnTrip,
      returnTime: payload.returnTime,
      approvalMode: payload.approvalMode,
      costShareMode: payload.costShareMode,
      waitWindowMinutes: payload.waitWindowMinutes,
      maxDetourMinutes: payload.maxDetourMinutes,
      campusOnly: payload.campusOnly,
      maxBackSeatTwo: payload.maxBackSeatTwo,
      approvedMeetingSpots: structuredClone(payload.approvedMeetingSpots),
      ridePreferences: [...payload.ridePreferences],
      description: payload.description.trim().slice(0, 500),
      createdAt: new Date().toISOString(),
    };
    store.rideTemplates.unshift(template);
    appendMockEvent(store, 'driver', 'ride_template_saved', template.name);
    saveMockStore(store);
    return { template: structuredClone(template) };
  }

  async deleteRideTemplate(templateId: string): Promise<{ deleted: true }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    store.rideTemplates = store.rideTemplates.filter(
      (t) => !(t.id === templateId && t.ownerId === user.id)
    );
    saveMockStore(store);
    return { deleted: true };
  }

  async getCorridorDemand(params: {
    origin: string;
    destination: string;
  }): Promise<DriverDemandSignal> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    const qOrigin = stripDiacritics(params.origin).toLowerCase().trim();
    const qDest = stripDiacritics(params.destination).toLowerCase().trim();
    if (!qOrigin && !qDest) {
      return { matchingAlertsCount: 0, suggestedSlots: ['07:45', '08:15'] };
    }
    const matching = store.corridorAlerts.filter((a) => {
      const aO = stripDiacritics(a.origin).toLowerCase();
      const aD = stripDiacritics(a.destination).toLowerCase();
      const oHit =
        !qOrigin || aO.includes(qOrigin.slice(0, 6)) || qOrigin.includes(aO.slice(0, 6));
      const dHit =
        !qDest || aD.includes(qDest.slice(0, 6)) || qDest.includes(aD.slice(0, 6));
      return oHit && dHit;
    });
    return {
      matchingAlertsCount: matching.length,
      suggestedSlots: ['07:45', '08:15', '16:45'],
    };
  }

  async mutateOfferSeries(payload: SeriesMutationPayload): Promise<{
    affectedOffers: RideOffer[];
    notifiedPassengersCount: number;
  }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);

    const seriesOffers = store.offers
      .filter(
        (o) =>
          o.seriesId === payload.seriesId &&
          o.authorId === user.id &&
          o.status !== 'deleted' &&
          o.status !== 'expired'
      )
      .sort(
        (a, b) =>
          new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime()
      );

    if (seriesOffers.length === 0) {
      throw new ApiError('Series not found', { code: 'not_found', status: 404 });
    }

    const pivot = payload.pivotOfferId
      ? seriesOffers.find((o) => o.id === payload.pivotOfferId)
      : seriesOffers[0];
    const pivotMs = pivot ? new Date(pivot.departureTime).getTime() : 0;

    let targets = seriesOffers.filter((o) => {
      if (payload.scope === 'single') return o.id === pivot?.id;
      if (payload.scope === 'following')
        return new Date(o.departureTime).getTime() >= pivotMs;
      return true;
    });

    if (payload.preserveOccupied) {
      targets = targets.filter(
        (o) =>
          !store.bookings.some(
            (b) => b.offerId === o.id && b.status === 'accepted'
          )
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    let notifiedPassengersCount = 0;

    for (const offer of targets) {
      if (payload.action === 'pause') {
        offer.pausedAt = nowIso;
        offer.status = 'full';
      } else if (payload.action === 'resume') {
        offer.pausedAt = null;
        if (offer.seats > 0) offer.status = 'open';
      } else if (payload.action === 'cancel') {
        offer.status = 'deleted';
      } else if (
        payload.action === 'update_time' &&
        payload.newTime &&
        /^\d{2}:\d{2}$/.test(payload.newTime)
      ) {
        const dStr = getMontrealDateString(offer.departureTime);
        offer.departureTime = buildMontrealIso(dStr, payload.newTime);
      }

      const confirmed = store.bookings.filter(
        (b) =>
          b.offerId === offer.id &&
          (b.status === 'accepted' || b.status === 'pending')
      );
      for (const b of confirmed) {
        if (payload.action === 'cancel') {
          b.status = 'cancelled';
          b.cancellationKind = classifyCancellationTiming(offer.departureTime, now);
          b.updatedAt = nowIso;
        }
        if (payload.action !== 'resume') {
          notifiedPassengersCount += 1;
          store.messages.push({
            id: ++store.nextIds.messages,
            conversationId: b.conversationId,
            senderId: user.id,
            senderFirstName: user.firstName,
            body:
              payload.action === 'cancel'
                ? `Départ de série annulé par ${user.firstName}.`
                : payload.action === 'pause'
                  ? `Départ mis en pause par ${user.firstName}.`
                  : `Horaire mis à jour par ${user.firstName}.`,
            emailNotified: true,
            sentAt: nowIso,
            messageType: 'system_booking',
            systemMeta: {
              event:
                payload.action === 'cancel'
                  ? 'booking_cancelled'
                  : payload.action === 'pause'
                    ? 'series_paused'
                    : 'offer_modified',
              bookingId: b.id,
              seatsRequested: b.seatsRequested,
              actorName: user.firstName,
            },
          });
          const conv = store.conversations.find((c) => c.id === b.conversationId);
          if (conv && !conv.unreadByUserIds.includes(b.passengerId)) {
            conv.unreadByUserIds.push(b.passengerId);
          }
        }
      }
    }

    appendMockEvent(
      store,
      'driver',
      'series_updated',
      `Series ${payload.seriesId}: ${payload.action} (${targets.length} rides)`
    );
    saveMockStore(store);

    return {
      affectedOffers: targets.map((o) => hydrateOffer(store, o)),
      notifiedPassengersCount,
    };
  }

  async broadcastToOfferPassengers(
    payload: BroadcastToOfferPayload
  ): Promise<{ sentCount: number; conversationIds: number[] }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === payload.offerId && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    if (offer.authorId !== user.id) {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }

    // Rate limit: max 3 broadcasts per 15 min per offer
    const fifteenMinAgo = Date.now() - 15 * 60_000;
    const recentBroadcasts = store.broadcastHistory.filter(
      (b) =>
        b.offerId === offer.id && new Date(b.sentAt).getTime() >= fifteenMinAgo
    );
    if (recentBroadcasts.length >= 3) {
      throw new ApiError('Broadcast rate limit reached (max 3 per 15 minutes).', {
        code: 'broadcast_rate_limited',
        status: 429,
      });
    }

    const confirmed = store.bookings.filter(
      (b) => b.offerId === offer.id && b.status === 'accepted'
    );
    if (confirmed.length === 0) {
      throw new ApiError('No confirmed passengers to notify.', {
        code: 'no_confirmed_passengers',
        status: 400,
      });
    }

    const nowIso = new Date().toISOString();
    const text = payload.body.trim().slice(0, 500);
    if (payload.kind === 'delay' && payload.delayMinutes) {
      offer.delayMinutes = (offer.delayMinutes ?? 0) + payload.delayMinutes;
    }

    const conversationIds: number[] = [];
    for (const b of confirmed) {
      conversationIds.push(b.conversationId);
      store.messages.push({
        id: ++store.nextIds.messages,
        conversationId: b.conversationId,
        senderId: user.id,
        senderFirstName: user.firstName,
        body: text,
        emailNotified: true,
        sentAt: nowIso,
        messageType: 'system_booking',
        systemMeta: {
          event:
            payload.kind === 'delay'
              ? 'trip_delayed'
              : payload.kind === 'arrived'
                ? 'driver_arrived'
                : 'driver_broadcast',
          bookingId: b.id,
          seatsRequested: b.seatsRequested,
          delayMinutes: payload.delayMinutes,
          actorName: user.firstName,
          broadcastText: text,
        },
      });
      const conv = store.conversations.find((c) => c.id === b.conversationId);
      if (conv && !conv.unreadByUserIds.includes(b.passengerId)) {
        conv.unreadByUserIds.push(b.passengerId);
      }
    }

    store.broadcastHistory.push({ offerId: offer.id, sentAt: nowIso });
    appendMockEvent(
      store,
      'driver',
      payload.kind === 'delay' ? 'delay_announced' : 'broadcast_sent',
      `Sent to ${confirmed.length} passenger(s) on offer #${offer.id}`
    );
    saveMockStore(store);

    return { sentCount: confirmed.length, conversationIds };
  }

  async updateTripPhase(payload: TripPhaseMutationPayload): Promise<{
    offer: RideOffer;
    bookings: SeatBooking[];
    ledgerEntry?: DriverFuelLedgerEntry | null;
  }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === payload.offerId && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    if (offer.authorId !== user.id) {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }

    // Idempotent offline replay check
    if (
      payload.clientMutationId &&
      store.appliedMutationIds.includes(payload.clientMutationId)
    ) {
      return {
        offer: hydrateOffer(store, offer),
        bookings: structuredClone(
          store.bookings.filter((b) => b.offerId === offer.id)
        ),
        ledgerEntry:
          store.driverLedger.find((l) => l.offerId === offer.id) ?? null,
      };
    }

    const currentPhase = offer.tripPhase ?? 'scheduled';
    if (
      currentPhase !== payload.nextPhase &&
      !canTransitionTripPhase(currentPhase, payload.nextPhase)
    ) {
      throw new ApiError(`Invalid phase transition ${currentPhase} → ${payload.nextPhase}`, {
        code: 'invalid_phase_transition',
        status: 409,
      });
    }

    const now = new Date();
    const nowIso = now.toISOString();
    offer.tripPhase = payload.nextPhase;
    let ledgerEntry: DriverFuelLedgerEntry | null = null;

    const offerBookings = store.bookings.filter((b) => b.offerId === offer.id);
    const confirmedBookings = offerBookings.filter((b) => b.status === 'accepted');

    if (payload.nextPhase === 'boarding') {
      offer.driverArrivedAt = nowIso;
      const plate = resolveVisibleLicensePlate({
        plate: user.licensePlate,
        revealFullPlateAtPickup: user.revealFullPlateAtPickup,
        isAcceptedPassenger: true,
        departureTime: offer.departureTime,
        tripPhase: 'boarding',
        now,
      });
      for (const b of confirmedBookings) {
        store.messages.push({
          id: ++store.nextIds.messages,
          conversationId: b.conversationId,
          senderId: user.id,
          senderFirstName: user.firstName,
          body: `${user.firstName} est arrivé au point de rencontre (${offer.vehicleModel}${plate ? ` · ${plate}` : ''}).`,
          emailNotified: true,
          sentAt: nowIso,
          messageType: 'system_booking',
          systemMeta: {
            event: 'driver_arrived',
            bookingId: b.id,
            seatsRequested: b.seatsRequested,
            actorName: user.firstName,
            maskedPlate: plate,
          },
        });
        const conv = store.conversations.find((c) => c.id === b.conversationId);
        if (conv && !conv.unreadByUserIds.includes(b.passengerId)) {
          conv.unreadByUserIds.push(b.passengerId);
        }
      }
    } else if (payload.nextPhase === 'in_progress') {
      offer.startedAt = nowIso;
      for (const b of confirmedBookings) {
        store.messages.push({
          id: ++store.nextIds.messages,
          conversationId: b.conversationId,
          senderId: user.id,
          senderFirstName: user.firstName,
          body: `Trajet démarré vers ${offer.destination}.`,
          emailNotified: true,
          sentAt: nowIso,
          messageType: 'system_booking',
          systemMeta: {
            event: 'trip_started',
            bookingId: b.id,
            seatsRequested: b.seatsRequested,
            actorName: user.firstName,
          },
        });
      }
    } else if (payload.nextPhase === 'completed') {
      offer.completedAt = nowIso;
      offer.status = 'expired';

      const explicitBoardedSet = payload.onboardBookingIds
        ? new Set(payload.onboardBookingIds)
        : null;

      let onboardPassengers = 0;
      for (const b of offerBookings) {
        if (b.status === 'accepted') {
          if (explicitBoardedSet) {
            b.boardingStatus = explicitBoardedSet.has(b.id) ? 'onboard' : 'no_show';
          } else if (!b.boardingStatus || b.boardingStatus === 'waiting') {
            b.boardingStatus = 'onboard';
          }
          if (b.boardingStatus === 'onboard') {
            onboardPassengers += b.seatsRequested;
          }
          b.status = 'completed';
          b.updatedAt = nowIso;
          store.messages.push({
            id: ++store.nextIds.messages,
            conversationId: b.conversationId,
            senderId: user.id,
            senderFirstName: user.firstName,
            body: 'Trajet terminé. Vous pouvez maintenant publier un avis vérifié.',
            emailNotified: true,
            sentAt: nowIso,
            messageType: 'system_booking',
            systemMeta: {
              event: 'ride_completed',
              bookingId: b.id,
              seatsRequested: b.seatsRequested,
              actorName: user.firstName,
            },
          });
        } else if (b.status === 'pending') {
          b.status = 'expired';
          b.updatedAt = nowIso;
        }
      }

      // Expire remaining waitlist entries on this offer
      for (const wl of store.waitlist) {
        if (wl.offerId === offer.id && wl.status === 'waiting') {
          wl.status = 'expired';
        }
      }

      const distanceKm = offer.estimatedKm ?? estimateOfferDistanceKm(offer);
      const actualOccupants = Math.max(2, 1 + onboardPassengers);
      const saaq = computeDynamicSaaqShare({
        distanceKm,
        actualOccupants,
        powertrain: user.vehiclePowertrain ?? 'gas',
        costShareMode: 'free',
      });

      const existingLedgerIdx = store.driverLedger.findIndex(
        (l) => l.offerId === offer.id
      );
      ledgerEntry = {
        id:
          existingLedgerIdx >= 0
            ? store.driverLedger[existingLedgerIdx].id
            : `ldg-${Date.now()}`,
        driverId: user.id,
        offerId: offer.id,
        corridor: `${offer.departure} → ${offer.destination}`,
        departureIso: offer.departureTime,
        completedAt: nowIso,
        distanceKm: saaq.distanceKm,
        seatsOffered: offer.initialSeats ?? Math.max(1, offer.seats + onboardPassengers),
        onboardPassengers,
        actualOccupants,
        powertrain: saaq.powertrain,
        costShareMode: 'free',
        estimatedOperatingCostCad: 0,
        suggestedPerPassengerCad: 0,
        saaqCeilingPerPassengerCad: 0,
        co2SavedKg: computeCo2SavedKg(distanceKm, onboardPassengers),
        settledOffApp: true,
      };
      if (existingLedgerIdx >= 0) {
        store.driverLedger[existingLedgerIdx] = ledgerEntry;
      } else {
        store.driverLedger.unshift(ledgerEntry);
      }
    }

    if (payload.clientMutationId) {
      store.appliedMutationIds.push(payload.clientMutationId);
    }

    appendMockEvent(
      store,
      'driver',
      `trip_phase_${payload.nextPhase}`,
      `Offer #${offer.id} → ${payload.nextPhase}`
    );
    saveMockStore(store);

    return {
      offer: hydrateOffer(store, offer),
      bookings: structuredClone(
        store.bookings.filter((b) => b.offerId === offer.id)
      ),
      ledgerEntry,
    };
  }

  async updatePassengerBoarding(
    payload: BoardingMutationPayload
  ): Promise<{ booking: SeatBooking }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find((o) => o.id === payload.offerId);
    const booking = store.bookings.find(
      (b) => b.id === payload.bookingId && b.offerId === payload.offerId
    );
    if (!offer || !booking) {
      throw new ApiError('Booking not found', { code: 'not_found', status: 404 });
    }
    if (offer.authorId !== user.id) {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    if (booking.status === 'cancelled') {
      throw new ApiError('Passenger already cancelled this seat.', {
        code: 'booking_already_cancelled',
        status: 409,
      });
    }
    if (
      payload.boardingStatus === 'no_show' &&
      !payload.overrideWaitWindow
    ) {
      const waitMs = (offer.waitWindowMinutes ?? 5) * 60_000;
      const depMs = new Date(offer.departureTime).getTime();
      if (Date.now() < depMs + waitMs) {
        throw new ApiError('Wait window has not elapsed yet.', {
          code: 'wait_window_active',
          status: 400,
        });
      }
    }

    const nowIso = new Date().toISOString();
    booking.boardingStatus = payload.boardingStatus;
    booking.updatedAt = nowIso;

    if (
      payload.boardingStatus === 'onboard' ||
      payload.boardingStatus === 'no_show'
    ) {
      store.messages.push({
        id: ++store.nextIds.messages,
        conversationId: booking.conversationId,
        senderId: user.id,
        senderFirstName: user.firstName,
        body:
          payload.boardingStatus === 'onboard'
            ? `${booking.passenger.firstName} confirmé à bord.`
            : `${booking.passenger.firstName} marqué absent au point de rencontre.`,
        emailNotified: true,
        sentAt: nowIso,
        messageType: 'system_booking',
        systemMeta: {
          event:
            payload.boardingStatus === 'onboard'
              ? 'passenger_boarded'
              : 'passenger_no_show',
          bookingId: booking.id,
          seatsRequested: booking.seatsRequested,
          actorName: booking.passenger.firstName,
        },
      });
    }

    if (payload.clientMutationId) {
      store.appliedMutationIds.push(payload.clientMutationId);
    }

    appendMockEvent(
      store,
      'driver',
      `boarding_${payload.boardingStatus}`,
      `Booking #${booking.id} → ${payload.boardingStatus}`
    );
    saveMockStore(store);
    return { booking: structuredClone(booking) };
  }

  async listOfferWaitlist(offerId: number): Promise<WaitlistEntry[]> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    return structuredClone(
      store.waitlist.filter((w) => w.offerId === offerId && w.status === 'waiting')
    );
  }

  async joinOfferWaitlist(params: {
    offerId: number;
    seatsRequested: number;
    meetingSpotLabel: string;
  }): Promise<{ entry: WaitlistEntry }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === params.offerId && o.status !== 'deleted'
    );
    if (!offer) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    const offerAuthor = store.users.find((u) => u.id === offer.authorId);
    if (
      offerAuthor?.allowDirectMessages === false &&
      offer.authorId !== user.id
    ) {
      throw new ApiError('This member has disabled direct messages.', {
        code: 'messages_disabled_by_user',
        status: 403,
      });
    }
    if (offer.authorId === user.id) {
      throw new ApiError('Cannot join waitlist on own offer', {
        code: 'cannot_book_own_offer',
        status: 400,
      });
    }
    const existing = store.waitlist.filter(
      (w) => w.offerId === offer.id && w.status === 'waiting'
    );
    if (existing.some((w) => w.passengerId === user.id)) {
      throw new ApiError('Already on waitlist', {
        code: 'already_on_waitlist',
        status: 409,
      });
    }
    if (existing.length >= 5) {
      throw new ApiError('Waitlist full (max 5)', {
        code: 'waitlist_full',
        status: 409,
      });
    }

    const entry: WaitlistEntry = {
      id: `wl-${Date.now()}`,
      offerId: offer.id,
      passengerId: user.id,
      passenger: computeAuthorStats(store, user),
      seatsRequested: Math.max(1, Math.min(2, params.seatsRequested)),
      meetingSpotLabel: params.meetingSpotLabel.trim() || offer.departure,
      status: 'waiting',
      createdAt: new Date().toISOString(),
    };
    store.waitlist.push(entry);
    saveMockStore(store);
    return { entry: structuredClone(entry) };
  }

  async leaveOfferWaitlist(offerId: number): Promise<{ left: true }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    store.waitlist = store.waitlist.filter(
      (w) => !(w.offerId === offerId && w.passengerId === user.id)
    );
    saveMockStore(store);
    return { left: true };
  }

  async promoteWaitlistEntry(
    offerId: number,
    entryId: string
  ): Promise<{ booking: SeatBooking; offer: RideOffer }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const driver = requireActiveUser(store);
    const offer = store.offers.find(
      (o) => o.id === offerId && o.status !== 'deleted'
    );
    const entry = store.waitlist.find(
      (w) => w.id === entryId && w.offerId === offerId && w.status === 'waiting'
    );
    if (!offer || !entry) {
      throw new ApiError('Waitlist entry not found', {
        code: 'not_found',
        status: 404,
      });
    }
    if (offer.authorId !== driver.id) {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    if (offer.seats < entry.seatsRequested) {
      throw new ApiError('Not enough free seats to promote from waitlist', {
        code: 'insufficient_seats',
        status: 409,
      });
    }

    const nowIso = new Date().toISOString();
    let conv = store.conversations.find(
      (c) => c.offerId === offer.id && c.initiatorId === entry.passengerId
    );
    if (!conv) {
      conv = {
        id: ++store.nextIds.conversations,
        offerId: offer.id,
        initiatorId: entry.passengerId,
        createdAt: nowIso,
        unreadByUserIds: [entry.passengerId],
      };
      store.conversations.unshift(conv);
    }

    const booking: SeatBooking = {
      id: ++store.nextIds.bookings,
      offerId: offer.id,
      conversationId: conv.id,
      passengerId: entry.passengerId,
      passenger: structuredClone(entry.passenger),
      driverId: driver.id,
      seatsRequested: entry.seatsRequested,
      meetingSpotId: 'waitlist-promoted',
      meetingSpotLabel: entry.meetingSpotLabel,
      note: '',
      status: 'accepted',
      boardingStatus: 'waiting',
      cancellationKind: null,
      reviewedByPassenger: false,
      reviewedByDriver: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.bookings.unshift(booking);
    offer.seats = Math.max(0, offer.seats - entry.seatsRequested);
    if (offer.seats === 0) offer.status = 'full';
    entry.status = 'promoted';

    store.messages.push({
      id: ++store.nextIds.messages,
      conversationId: conv.id,
      senderId: driver.id,
      senderFirstName: driver.firstName,
      body: `Place libérée ! ${driver.firstName} vous a confirmé depuis la liste d’attente.`,
      emailNotified: true,
      sentAt: nowIso,
      messageType: 'system_booking',
      systemMeta: {
        event: 'waitlist_promoted',
        bookingId: booking.id,
        seatsRequested: booking.seatsRequested,
        actorName: driver.firstName,
      },
    });

    appendMockEvent(
      store,
      'driver',
      'waitlist_promoted',
      `Promoted ${entry.passenger.firstName} on offer #${offer.id}`
    );
    saveMockStore(store);

    return {
      booking: structuredClone(booking),
      offer: hydrateOffer(store, offer),
    };
  }

  async listDriverLedger(
    period: 'month' | 'term' | 'all' = 'all'
  ): Promise<{
    entries: DriverFuelLedgerEntry[];
    summary: DriverLedgerSummary;
  }> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    if (!store.activeUserId) {
      return { entries: [], summary: summarizeDriverLedger([]) };
    }
    const nowMs = Date.now();
    const cutoffMs =
      period === 'month'
        ? nowMs - 30 * 86_400_000
        : period === 'term'
          ? nowMs - 120 * 86_400_000
          : 0;

    const entries = store.driverLedger
      .filter(
        (e) =>
          e.driverId === store.activeUserId &&
          new Date(e.completedAt).getTime() >= cutoffMs
      )
      .sort(
        (a, b) =>
          new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
      );

    return {
      entries: structuredClone(entries),
      summary: summarizeDriverLedger(entries),
    };
  }

  async setLedgerSettled(
    entryId: string,
    settledOffApp: boolean
  ): Promise<{ entry: DriverFuelLedgerEntry }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const user = requireActiveUser(store);
    const entry = store.driverLedger.find(
      (e) => e.id === entryId && e.driverId === user.id
    );
    if (!entry) {
      throw new ApiError('Ledger entry not found', {
        code: 'not_found',
        status: 404,
      });
    }
    entry.settledOffApp = settledOffApp;
    saveMockStore(store);
    return { entry: structuredClone(entry) };
  }

  async listRegularRiders(): Promise<RegularRider[]> {
    await applyResilienceGate({ allowOffline: true });
    const store = loadMockStore();
    if (!store.activeUserId) return [];
    return structuredClone(
      store.regularRiders.filter((r) => r.driverId === store.activeUserId)
    );
  }

  async upsertRegularRider(params: {
    passengerId: number;
    autoAccept?: boolean;
  }): Promise<{ regular: RegularRider }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const driver = requireActiveUser(store);
    const passenger = store.users.find(
      (u) => u.id === params.passengerId && !u.deletedAt
    );
    if (!passenger || passenger.id === driver.id) {
      throw new ApiError('Passenger not found', {
        code: 'not_found',
        status: 404,
      });
    }

    const existing = store.regularRiders.find(
      (r) => r.driverId === driver.id && r.passengerId === passenger.id
    );
    const nowIso = new Date().toISOString();
    if (existing) {
      if (params.autoAccept !== undefined) existing.autoAccept = params.autoAccept;
      existing.lastRideAt = nowIso;
      saveMockStore(store);
      return { regular: structuredClone(existing) };
    }

    const ridesTogether = Math.max(
      1,
      store.bookings.filter(
        (b) =>
          b.driverId === driver.id &&
          b.passengerId === passenger.id &&
          b.status === 'completed'
      ).length
    );

    const regular: RegularRider = {
      id: `reg-${driver.id}-${passenger.id}`,
      driverId: driver.id,
      passengerId: passenger.id,
      passengerName: passenger.firstName,
      passengerSchool: passenger.schoolName ?? 'Campus',
      ridesTogether,
      autoAccept: Boolean(params.autoAccept),
      lastRideAt: nowIso,
      createdAt: nowIso,
    };
    store.regularRiders.unshift(regular);
    appendMockEvent(
      store,
      'driver',
      'regular_rider_added',
      `${passenger.firstName} added to regular riders`
    );
    saveMockStore(store);
    return { regular: structuredClone(regular) };
  }

  async removeRegularRider(passengerId: number): Promise<{ removed: true }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const driver = requireActiveUser(store);
    store.regularRiders = store.regularRiders.filter(
      (r) => !(r.driverId === driver.id && r.passengerId === passengerId)
    );
    saveMockStore(store);
    return { removed: true };
  }

  async submitPassengerReview(params: {
    bookingId: number;
    rating: number;
    tags: Array<'punctual' | 'respectful' | 'clear_comms'>;
    comment: string;
  }): Promise<{ review: PassengerReview }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const driver = requireActiveUser(store);
    const booking = store.bookings.find((b) => b.id === params.bookingId);
    if (!booking) {
      throw new ApiError('Booking not found', { code: 'not_found', status: 404 });
    }
    const check = canDriverReviewPassenger({
      driverId: driver.id,
      bookingDriverId: booking.driverId,
      bookingStatus: booking.status,
      boardingStatus: booking.boardingStatus,
      alreadyReviewedByDriver: Boolean(booking.reviewedByDriver),
    });
    if (!check.allowed) {
      throw new ApiError(check.reason ?? 'Review not allowed', {
        code: check.reason ?? 'review_not_allowed',
        status: 403,
      });
    }

    const offer = store.offers.find((o) => o.id === booking.offerId);
    const review: PassengerReview = {
      id: `prev-${Date.now()}`,
      bookingId: booking.id,
      driverId: driver.id,
      passengerId: booking.passengerId,
      passengerName: booking.passenger.firstName,
      rating: Math.max(1, Math.min(5, Math.round(params.rating))),
      tags: [...params.tags],
      comment: params.comment.trim().slice(0, 300),
      corridor: offer ? `${offer.departure} → ${offer.destination}` : '',
      createdAt: new Date().toISOString(),
    };
    store.passengerReviews.unshift(review);
    booking.reviewedByDriver = true;
    appendMockEvent(
      store,
      'driver',
      'passenger_reviewed',
      `Reviewed ${booking.passenger.firstName} (${review.rating}/5)`
    );
    saveMockStore(store);
    return { review: structuredClone(review) };
  }

  async replyToDriverReview(params: {
    reviewId: string;
    reply: string;
  }): Promise<{ review: DriverReview }> {
    await applyResilienceGate();
    const store = loadMockStore();
    const driver = requireActiveUser(store);
    const review = store.reviews.find((r) => r.id === params.reviewId);
    if (!review) {
      throw new ApiError('Review not found', { code: 'not_found', status: 404 });
    }
    if (review.driverId !== driver.id) {
      throw new ApiError('Forbidden', { code: 'forbidden', status: 403 });
    }
    if (review.driverReply) {
      throw new ApiError('Already replied to this review', {
        code: 'already_replied',
        status: 409,
      });
    }
    const clean = params.reply.trim().slice(0, 300);
    if (clean.length < 2) {
      throw new ApiError('Reply is too short', {
        code: 'invalid_reply',
        status: 400,
      });
    }
    review.driverReply = clean;
    review.driverRepliedAt = new Date().toISOString();
    appendMockEvent(
      store,
      'driver',
      'driver_review_replied',
      `Replied to review ${review.id}`
    );
    saveMockStore(store);
    return { review: structuredClone(review) };
  }

  async switchDemoPersona(persona: DemoPersonaId): Promise<SessionPayload> {
    const store = loadMockStore();
    store.activeUserId = PERSONA_USER_IDS[persona];
    appendMockEvent(store, 'auth', 'demo_persona_switched', `Active persona → ${persona}`);
    saveMockStore(store);
    return buildSessionPayload(store);
  }

  getResilienceConfig() {
    return getResilienceConfig();
  }

  setResilienceConfig(patch: Partial<import('@/components/types').ResilienceConfig>) {
    return updateResilienceConfig(patch);
  }

  getEventLog() {
    return structuredClone(loadMockStore().eventLog);
  }

  async resetDemoData(): Promise<SessionPayload> {
    const fresh = resetMockStore();
    return buildSessionPayload(fresh);
  }
}
