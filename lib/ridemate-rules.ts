import type {
  ApprovedMeetingSpot,
  BookingStatus,
  CostShareMode,
  DriverFuelLedgerEntry,
  DriverLedgerSummary,
  DriverReadinessReport,
  FuelShareEstimate,
  OfferSearchFilters,
  PassengerBoardingStatus,
  RideOffer,
  TripPhase,
  UserProfile,
  VehiclePowertrain,
} from '@/components/types';

export type Locale = 'fr' | 'en';

export type OfferStatus = 'open' | 'full' | 'expired' | 'deleted';

export type CancellationKind = 'early' | 'late';

export type WeekdayCode = 'mon' | 'tue' | 'wed' | 'thu' | 'fri';

export type OnboardingStepId = 'role' | 'school' | 'vehicle' | 'profile';

export type ReportTargetType = 'offer' | 'message' | 'user';

export type ReportReason =
  | 'unsafe_behavior'
  | 'commercial_profit'
  | 'spam_or_fake'
  | 'harassment'
  | 'inaccurate_info'
  | 'other';

export interface SchoolDefinition {
  id: number;
  name: string;
  emailDomains: string[];
  campusLocation: string;
  lat: number;
  lng: number;
}

export interface CampusSpot {
  id: string;
  label: string;
  shortLabel: string;
  city: string;
  lat: number;
  lng: number;
  isCampus?: boolean;
  transitNote?: string;
}

export const ADMIN_EMAILS = ['admin@cssda.gouv.qc.ca'];

export const CSSDA_ALLOWED_DOMAINS = [
  'cssda.gouv.qc.ca',
  'ele.cssda.gouv.qc.ca',
  'cssda.ca',
  'ele.cssda.ca',
];

export const DEFAULT_CSSDA_TEAMS_SIGNUP_URL =
  process.env.NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL?.trim() ||
  'https://teams.microsoft.com';

export const MAX_NEW_CONVERSATIONS_PER_HOUR = 5;
export const MAX_DESCRIPTION_LENGTH = 500;
export const MIN_SEATS = 1;
export const MAX_SEATS = 6;
export const LATE_CANCELLATION_THRESHOLD_MINUTES = 120;

export const QUEBEC_CAMPUS_SPOTS: CampusSpot[] = [
  // Centres de formation professionnelle (CFP) & Services aux entreprises
  {
    id: 'cfp-riverains',
    label: 'Centre de formation professionnelle des Riverains (CFPR)',
    shortLabel: 'CFP des Riverains',
    city: 'Repentigny',
    lat: 45.7635,
    lng: -73.4338,
    isCampus: true,
    transitNote: '120, rue Valmont · Entrée principale éclairée',
  },
  {
    id: 'cfp-moulins-tb',
    label: 'Centre de formation professionnelle des Moulins — Terrebonne',
    shortLabel: 'CFP des Moulins (Terrebonne)',
    city: 'Terrebonne',
    lat: 45.7226,
    lng: -73.704,
    isCampus: true,
    transitNote: '2525, boul. des Entreprises · Stationnement principal',
  },
  {
    id: 'cfp-moulins-ma',
    label: 'Centre de formation professionnelle des Moulins — Édifice des Industries',
    shortLabel: 'CFP des Moulins (Mascouche)',
    city: 'Mascouche',
    lat: 45.7199,
    lng: -73.5859,
    isCampus: true,
    transitNote: '3275, av. de la Gare · Près de la gare Exo Mascouche',
  },
  {
    id: 'sae-affluents',
    label: 'Service aux entreprises des Affluents (SAE)',
    shortLabel: 'SAE des Affluents',
    city: 'Mascouche',
    lat: 45.7199,
    lng: -73.5859,
    isCampus: true,
    transitNote: '3235, av. de la Gare · Secteur gare Mascouche',
  },
  // Centres d'éducation des adultes (FGA)
  {
    id: 'centre-avenir',
    label: "Centre L'Avenir — Éducation des adultes",
    shortLabel: "Centre L'Avenir",
    city: 'Terrebonne',
    lat: 45.6963,
    lng: -73.6357,
    isCampus: true,
    transitNote: '508, montée Masson · Secteur Vieux-Terrebonne',
  },
  {
    id: 'centre-croisee',
    label: 'Centre La Croisée — Éducation des adultes',
    shortLabel: 'Centre La Croisée',
    city: 'Repentigny',
    lat: 45.7615,
    lng: -73.4343,
    isCampus: true,
    transitNote: '77, rue Valmont · Repentigny',
  },
  // Écoles secondaires du CSSDA (14 établissements)
  {
    id: 'es-felix-leclerc',
    label: 'École secondaire Félix-Leclerc',
    shortLabel: 'É.S. Félix-Leclerc',
    city: 'Repentigny',
    lat: 45.7912,
    lng: -73.412,
    isCampus: true,
    transitNote: '250, boul. Louis-Philippe-Picard · Dépose-minute avant',
  },
  {
    id: 'es-jbm',
    label: 'École secondaire Jean-Baptiste-Meilleur',
    shortLabel: 'É.S. Jean-Baptiste-Meilleur',
    city: 'Repentigny',
    lat: 45.7623,
    lng: -73.4349,
    isCampus: true,
    transitNote: '777, boul. Iberville · Siège administratif CSSDA',
  },
  {
    id: 'es-jcc',
    label: 'École secondaire Jean-Claude-Crevier',
    shortLabel: 'É.S. Jean-Claude-Crevier',
    city: 'Repentigny',
    lat: 45.7523,
    lng: -73.4712,
    isCampus: true,
    transitNote: '391, rue du Village (Le Gardeur)',
  },
  {
    id: 'es-horizon',
    label: "École secondaire de l'Horizon",
    shortLabel: "É.S. de l'Horizon",
    city: 'Repentigny',
    lat: 45.7637,
    lng: -73.4778,
    isCampus: true,
    transitNote: '239, boul. J.-A.-Paré · Secteur Le Gardeur',
  },
  {
    id: 'es-armand-corbeil',
    label: 'École secondaire Armand-Corbeil',
    shortLabel: 'É.S. Armand-Corbeil',
    city: 'Terrebonne',
    lat: 45.7078,
    lng: -73.6417,
    isCampus: true,
    transitNote: '795, rue John-F.-Kennedy · Près du Terminus Terrebonne',
  },
  {
    id: 'es-rives',
    label: 'École secondaire des Rives',
    shortLabel: 'É.S. des Rives',
    city: 'Terrebonne',
    lat: 45.7078,
    lng: -73.5784,
    isCampus: true,
    transitNote: 'Montée Dumais · Secteur Lachenaie',
  },
  {
    id: 'es-trois-saisons',
    label: 'École secondaire des Trois-Saisons',
    shortLabel: 'É.S. des Trois-Saisons',
    city: 'Terrebonne',
    lat: 45.7142,
    lng: -73.6715,
    isCampus: true,
    transitNote: '1658, boul. des Seigneurs',
  },
  {
    id: 'es-havre',
    label: 'École secondaire du Havre',
    shortLabel: 'É.S. du Havre',
    city: 'Terrebonne',
    lat: 45.7103,
    lng: -73.7,
    isCampus: true,
    transitNote: '1101, av. Gabrielle-Roy (Urbanova)',
  },
  {
    id: 'es-odyssee',
    label: "École secondaire de l'Odyssée",
    shortLabel: "É.S. de l'Odyssée",
    city: 'Terrebonne',
    lat: 45.7682,
    lng: -73.726,
    isCampus: true,
    transitNote: '2201, rue de la Jonquille (La Plaine)',
  },
  {
    id: 'es-impact',
    label: "École secondaire l'Impact",
    shortLabel: "É.S. l'Impact",
    city: 'Terrebonne',
    lat: 45.7078,
    lng: -73.6417,
    isCampus: true,
    transitNote: '795, rue John-F.-Kennedy · Terrebonne',
  },
  {
    id: 'es-prelude',
    label: 'École secondaire Le Prélude',
    shortLabel: 'É.S. Le Prélude',
    city: 'Mascouche',
    lat: 45.7457,
    lng: -73.603,
    isCampus: true,
    transitNote: '2995, av. des Ancêtres · Près de la gare Mascouche',
  },
  {
    id: 'es-coteau',
    label: 'École secondaire du Coteau',
    shortLabel: 'É.S. du Coteau',
    city: 'Mascouche',
    lat: 45.7484,
    lng: -73.6342,
    isCampus: true,
    transitNote: "2121, rue de l'Alizé · Secteur nord Mascouche",
  },
  {
    id: 'es-amitie',
    label: "École secondaire de l'Amitié",
    shortLabel: "É.S. de l'Amitié",
    city: "L'Assomption",
    lat: 45.8559,
    lng: -73.4352,
    isCampus: true,
    transitNote: "1600, boul. de l'Ange-Gardien Nord",
  },
  {
    id: 'es-paul-arseneau',
    label: 'École secondaire Paul-Arseneau',
    shortLabel: 'É.S. Paul-Arseneau',
    city: "L'Assomption",
    lat: 45.8192,
    lng: -73.4315,
    isCampus: true,
    transitNote: '170, boul. Hector-Papin',
  },
  // Points de rencontre publics — Secteurs & villes (CSSDA)
  {
    id: 'repentigny-legardeur',
    label: 'Repentigny — Secteur Le Gardeur',
    shortLabel: 'Repentigny (Le Gardeur)',
    city: 'Repentigny',
    lat: 45.7511,
    lng: -73.4702,
    transitNote: 'Stationnement public · Accès A-40',
  },
  {
    id: 'terrebonne-lachenaie',
    label: 'Terrebonne — Secteur Lachenaie',
    shortLabel: 'Terrebonne (Lachenaie)',
    city: 'Terrebonne',
    lat: 45.7023,
    lng: -73.5535,
    transitNote: 'Stationnement public · Accès A-640',
  },
  {
    id: 'mascouche-centre',
    label: 'Mascouche — Centre-ville',
    shortLabel: 'Mascouche (Centre)',
    city: 'Mascouche',
    lat: 45.7454,
    lng: -73.6006,
    transitNote: 'Chemin Sainte-Marie · Accès A-25 / A-640',
  },
  {
    id: 'terrebonne-seigneurs',
    label: 'Terrebonne — Boul. des Seigneurs',
    shortLabel: 'Terrebonne (Des Seigneurs)',
    city: 'Terrebonne',
    lat: 45.7152,
    lng: -73.6975,
    transitNote: 'Point de rencontre central · Terrebonne',
  },
  {
    id: 'galeries-rive-nord',
    label: 'Repentigny — Boul. Brien (Centre)',
    shortLabel: 'Repentigny (Boul. Brien)',
    city: 'Repentigny',
    lat: 45.7426,
    lng: -73.4588,
    transitNote: '100, boul. Brien · Stationnement public',
  },
  {
    id: 'vieux-terrebonne',
    label: 'Vieux-Terrebonne — Stationnement public',
    shortLabel: 'Vieux-Terrebonne',
    city: 'Terrebonne',
    lat: 45.6921,
    lng: -73.6355,
    transitNote: 'Rue Saint-Pierre · Point de rencontre central',
  },
  {
    id: 'charlemagne-centre',
    label: 'Charlemagne — Rue Notre-Dame',
    shortLabel: 'Charlemagne (Centre)',
    city: 'Charlemagne',
    lat: 45.7185,
    lng: -73.4846,
    transitNote: 'Accès Pont Le Gardeur · A-40 / A-640',
  },
  {
    id: 'epiphanie-centre',
    label: "L'Épiphanie — Centre-ville",
    shortLabel: "L'Épiphanie (Centre)",
    city: "L'Épiphanie",
    lat: 45.8497,
    lng: -73.4821,
    transitNote: 'Route 339 · Stationnement municipal',
  },
];

export const DEFAULT_ALLOWED_DOMAINS = CSSDA_ALLOWED_DOMAINS;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function extractEmailDomain(email: string): string | null {
  const normalized = normalizeEmail(email);
  const parts = normalized.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1] || !parts[1].includes('.')) {
    return null;
  }
  return parts[1];
}

export function isAllEmailDomainsAllowed(): boolean {
  return (
    process.env.NEXT_PUBLIC_CSSDA_ONLY_EMAILS !== 'true' &&
    process.env.CSSDA_ONLY_EMAILS !== 'true'
  );
}

/**
 * Strictly validates that an email belongs to the Centre de services scolaire des Affluents (CSSDA):
 * - Staff: @cssda.gouv.qc.ca or @cssda.ca
 * - Students: @ele.cssda.gouv.qc.ca or @ele.cssda.ca (or direct subdomains)
 */
export function isCssdaEmail(email: string): boolean {
  const domain = extractEmailDomain(email);
  if (!domain) return false;
  return (
    domain === 'cssda.gouv.qc.ca' ||
    domain.endsWith('.cssda.gouv.qc.ca') ||
    domain === 'cssda.ca' ||
    domain.endsWith('.cssda.ca')
  );
}

/**
 * Checks whether an email address is accepted for account creation/sign-in.
 * Currently accepts all valid emails unless CSSDA_ONLY_EMAILS=true is explicitly set.
 */
export function isAcceptedMemberEmail(email: string): boolean {
  if (!isValidEmailAddress(email)) return false;
  return isAllEmailDomainsAllowed() ? true : isCssdaEmail(email);
}

export function isAuthorizedSchoolEmail(
  email: string,
  allowedDomains: string[] = CSSDA_ALLOWED_DOMAINS
): { valid: boolean; domain: string | null; isAdminOverride: boolean } {
  const normalized = normalizeEmail(email);
  const domain = extractEmailDomain(normalized);
  if (!domain) {
    return { valid: false, domain: null, isAdminOverride: false };
  }
  if (!isCssdaEmail(normalized)) {
    return { valid: false, domain, isAdminOverride: false };
  }
  if (ADMIN_EMAILS.includes(normalized)) {
    return { valid: true, domain, isAdminOverride: true };
  }
  const normalizedAllowed = allowedDomains.map((d) => d.trim().toLowerCase());
  const valid = normalizedAllowed.some(
    (allowed) => domain === allowed || domain.endsWith(`.${allowed}`)
  );
  return { valid, domain, isAdminOverride: false };
}

export interface OfferValidationInput {
  departure: string;
  destination: string;
  departureTime: string | Date;
  seats: number;
  description?: string;
}

export interface OfferValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateOfferInput(
  input: OfferValidationInput,
  now: Date = new Date()
): OfferValidationResult {
  const errors: Record<string, string> = {};

  const dep = (input.departure ?? '').trim();
  const dest = (input.destination ?? '').trim();
  const desc = (input.description ?? '').trim();

  if (dep.length < 2) {
    errors.departure = 'departure_required';
  }
  if (dest.length < 2) {
    errors.destination = 'destination_required';
  }
  if (
    dep.length >= 2 &&
    dest.length >= 2 &&
    dep.toLowerCase() === dest.toLowerCase()
  ) {
    errors.destination = 'same_as_departure';
  }

  const parsedDate =
    input.departureTime instanceof Date
      ? input.departureTime
      : new Date(input.departureTime);

  if (Number.isNaN(parsedDate.getTime())) {
    errors.departureTime = 'invalid_datetime';
  } else if (parsedDate.getTime() <= now.getTime()) {
    errors.departureTime = 'must_be_future';
  }

  if (
    typeof input.seats !== 'number' ||
    !Number.isInteger(input.seats) ||
    input.seats < MIN_SEATS ||
    input.seats > MAX_SEATS
  ) {
    errors.seats = 'invalid_seats';
  }

  if (desc.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = 'description_too_long';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function computeEffectiveOfferStatus(
  status: OfferStatus,
  departureTime: string | Date,
  now: Date = new Date()
): OfferStatus {
  if (status === 'deleted') return 'deleted';
  const dep =
    departureTime instanceof Date ? departureTime : new Date(departureTime);
  if (!Number.isNaN(dep.getTime()) && dep.getTime() <= now.getTime()) {
    return 'expired';
  }
  return status;
}

export interface FilterableOffer {
  id: number;
  authorId: number;
  departure: string;
  destination: string;
  departureTime: string | Date;
  seats: number;
  status: OfferStatus;
}

export interface OfferFilters {
  departure?: string;
  destination?: string;
  date?: string; // YYYY-MM-DD
}

export function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getMontrealDateString(dateInput: string | Date): string {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(dt);
    const y = parts.find((p) => p.type === 'year')?.value ?? '';
    const m = parts.find((p) => p.type === 'month')?.value ?? '';
    const d = parts.find((p) => p.type === 'day')?.value ?? '';
    return `${y}-${m}-${d}`;
  } catch {
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
}

export function getMontrealHour(dateInput: string | Date): number {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return 0;
  try {
    const hourStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto',
      hour: '2-digit',
      hour12: false,
    }).format(dt);
    return Number.parseInt(hourStr, 10) % 24;
  } catch {
    return dt.getHours();
  }
}

export function filterAndSortPublicOffers<T extends FilterableOffer>(
  offersList: T[],
  filters: OfferFilters,
  blockedUserIds: Set<number> = new Set(),
  now: Date = new Date()
): T[] {
  const depQuery = stripDiacritics(filters.departure ?? '');
  const destQuery = stripDiacritics(filters.destination ?? '');
  const dateQuery = (filters.date ?? '').trim();

  return offersList
    .filter((offer) => {
      if (blockedUserIds.has(offer.authorId)) return false;
      const effectiveStatus = computeEffectiveOfferStatus(
        offer.status,
        offer.departureTime,
        now
      );
      if (effectiveStatus !== 'open') return false;

      if (depQuery && !stripDiacritics(offer.departure).includes(depQuery)) {
        return false;
      }
      if (destQuery && !stripDiacritics(offer.destination).includes(destQuery)) {
        return false;
      }
      if (dateQuery) {
        const depDate =
          offer.departureTime instanceof Date
            ? offer.departureTime
            : new Date(offer.departureTime);
        const yyyy = depDate.getFullYear();
        const mm = String(depDate.getMonth() + 1).padStart(2, '0');
        const dd = String(depDate.getDate()).padStart(2, '0');
        const localDateStr = `${yyyy}-${mm}-${dd}`;
        const mtlDateStr = getMontrealDateString(depDate);
        if (localDateStr !== dateQuery && mtlDateStr !== dateQuery) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      const ta = new Date(a.departureTime).getTime();
      const tb = new Date(b.departureTime).getTime();
      return ta - tb;
    });
}

export function filterAndSortOffersAdvanced(
  offersList: RideOffer[],
  filters: OfferSearchFilters,
  blockedUserIds: Set<number> = new Set(),
  now: Date = new Date()
): RideOffer[] {
  const depQuery = stripDiacritics(filters.departure ?? '');
  const destQuery = stripDiacritics(filters.destination ?? '');
  const campusQuery = stripDiacritics(filters.campus ?? '');
  const dateQuery = (filters.date ?? '').trim();
  const minSeats = filters.minSeats ?? 1;
  const prefs = filters.preferences ?? [];
  const timeSlot = filters.timeSlot ?? 'all';
  const sortBy = filters.sortBy ?? 'soonest';

  const filtered = offersList.filter((offer) => {
    if (blockedUserIds.has(offer.authorId)) return false;
    const effectiveStatus = computeEffectiveOfferStatus(
      offer.status,
      offer.departureTime,
      now
    );
    if (effectiveStatus !== 'open') return false;
    if (offer.seats < minSeats) return false;

    if (depQuery && !stripDiacritics(offer.departure).includes(depQuery)) {
      return false;
    }
    if (destQuery && !stripDiacritics(offer.destination).includes(destQuery)) {
      return false;
    }
    if (campusQuery) {
      const combined = stripDiacritics(
        `${offer.departure} ${offer.destination} ${offer.author.schoolName}`
      );
      if (!combined.includes(campusQuery)) return false;
    }
    if (dateQuery) {
      const mtlDateStr = getMontrealDateString(offer.departureTime);
      if (mtlDateStr !== dateQuery) return false;
    }
    if (timeSlot !== 'all') {
      const hour = getMontrealHour(offer.departureTime);
      if (timeSlot === 'morning' && hour >= 11) return false;
      if (timeSlot === 'midday' && (hour < 11 || hour >= 15)) return false;
      if (timeSlot === 'evening' && hour < 15) return false;
    }
    if (prefs.length > 0) {
      const offerPrefSet = new Set(offer.ridePreferences);
      if (!prefs.every((p) => offerPrefSet.has(p))) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'seats') {
      if (b.seats !== a.seats) return b.seats - a.seats;
    } else if (sortBy === 'rating') {
      const ra = a.author.rating ?? 0;
      const rb = b.author.rating ?? 0;
      if (rb !== ra) return rb - ra;
    } else if (sortBy === 'closest') {
      const ka = a.estimatedKm ?? estimateOfferDistanceKm(a);
      const kb = b.estimatedKm ?? estimateOfferDistanceKm(b);
      if (ka !== kb) return ka - kb;
    } else if (sortBy === 'relevance') {
      const scoreA =
        (a.author.emailVerified ? 2 : 0) +
        (a.author.rating ?? 4) * 0.5 +
        (a.seats >= 2 ? 1 : 0);
      const scoreB =
        (b.author.emailVerified ? 2 : 0) +
        (b.author.rating ?? 4) * 0.5 +
        (b.seats >= 2 ? 1 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
    }
    return (
      new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime()
    );
  });
}

export function canStartConversation(params: {
  offerAuthorId: number;
  currentUserId: number;
  offerStatus: OfferStatus;
  departureTime: string | Date;
  isBlockedEitherWay: boolean;
  recentConversationsInLastHour: number;
  alreadyHasConversation: boolean;
  now?: Date;
}): { allowed: boolean; reason?: string } {
  const now = params.now ?? new Date();
  if (params.offerAuthorId === params.currentUserId) {
    return { allowed: false, reason: 'cannot_contact_own_offer' };
  }
  if (params.isBlockedEitherWay) {
    return { allowed: false, reason: 'user_blocked' };
  }
  const effectiveStatus = computeEffectiveOfferStatus(
    params.offerStatus,
    params.departureTime,
    now
  );
  if (effectiveStatus === 'deleted' || effectiveStatus === 'expired') {
    return { allowed: false, reason: 'offer_unavailable' };
  }
  if (
    !params.alreadyHasConversation &&
    params.recentConversationsInLastHour >= MAX_NEW_CONVERSATIONS_PER_HOUR
  ) {
    return { allowed: false, reason: 'rate_limit_exceeded' };
  }
  return { allowed: true };
}

/* =========================================================================
 * Phase 2 — Seat Booking State Machine & Verified Reviews
 * ========================================================================= */

export function validateBookingRequest(params: {
  offerAuthorId: number;
  passengerId: number;
  offerStatus: OfferStatus;
  offerSeats: number;
  departureTime: string | Date;
  seatsRequested: number;
  hasActiveBookingForOffer: boolean;
  isBlockedEitherWay: boolean;
  now?: Date;
}): { valid: boolean; reason?: string } {
  const now = params.now ?? new Date();
  if (params.offerAuthorId === params.passengerId) {
    return { valid: false, reason: 'cannot_book_own_offer' };
  }
  if (params.isBlockedEitherWay) {
    return { valid: false, reason: 'user_blocked' };
  }
  if (params.hasActiveBookingForOffer) {
    return { valid: false, reason: 'duplicate_active_booking' };
  }
  const effective = computeEffectiveOfferStatus(
    params.offerStatus,
    params.departureTime,
    now
  );
  if (effective === 'deleted' || effective === 'expired') {
    return { valid: false, reason: 'offer_unavailable' };
  }
  if (effective === 'full' || params.offerSeats <= 0) {
    return { valid: false, reason: 'offer_full' };
  }
  if (
    !Number.isInteger(params.seatsRequested) ||
    params.seatsRequested < 1 ||
    params.seatsRequested > params.offerSeats
  ) {
    return { valid: false, reason: 'insufficient_seats' };
  }
  return { valid: true };
}

export function classifyCancellationTiming(
  departureTime: string | Date,
  now: Date = new Date()
): CancellationKind {
  const depMs =
    departureTime instanceof Date
      ? departureTime.getTime()
      : new Date(departureTime).getTime();
  const diffMinutes = (depMs - now.getTime()) / 60_000;
  return diffMinutes <= LATE_CANCELLATION_THRESHOLD_MINUTES ? 'late' : 'early';
}

export type BookingTransitionAction =
  | 'accept'
  | 'decline'
  | 'cancel'
  | 'complete'
  | 'expire';

export interface BookingTransitionResult {
  ok: boolean;
  error?: string;
  nextBookingStatus: BookingStatus;
  nextOfferSeats: number;
  nextOfferStatus: OfferStatus;
  cancellationKind?: CancellationKind | null;
}

export function applyBookingTransition(params: {
  action: BookingTransitionAction;
  actorId: number;
  driverId: number;
  passengerId: number;
  currentBookingStatus: BookingStatus;
  seatsRequested: number;
  currentOfferSeats: number;
  currentOfferStatus: OfferStatus;
  departureTime: string | Date;
  now?: Date;
}): BookingTransitionResult {
  const now = params.now ?? new Date();
  const baseFail = (error: string): BookingTransitionResult => ({
    ok: false,
    error,
    nextBookingStatus: params.currentBookingStatus,
    nextOfferSeats: params.currentOfferSeats,
    nextOfferStatus: params.currentOfferStatus,
    cancellationKind: null,
  });

  const isDriver = params.actorId === params.driverId;
  const isPassenger = params.actorId === params.passengerId;
  const effectiveOffer = computeEffectiveOfferStatus(
    params.currentOfferStatus,
    params.departureTime,
    now
  );

  switch (params.action) {
    case 'accept': {
      if (!isDriver) return baseFail('forbidden_driver_only');
      if (params.currentBookingStatus !== 'pending') {
        return baseFail('invalid_transition');
      }
      if (effectiveOffer === 'deleted' || effectiveOffer === 'expired') {
        return baseFail('offer_unavailable');
      }
      if (params.currentOfferSeats < params.seatsRequested) {
        return baseFail('insufficient_seats');
      }
      const nextSeats = params.currentOfferSeats - params.seatsRequested;
      const nextStatus: OfferStatus = nextSeats === 0 ? 'full' : 'open';
      return {
        ok: true,
        nextBookingStatus: 'accepted',
        nextOfferSeats: nextSeats,
        nextOfferStatus: nextStatus,
      };
    }

    case 'decline': {
      if (!isDriver) return baseFail('forbidden_driver_only');
      if (params.currentBookingStatus !== 'pending') {
        return baseFail('invalid_transition');
      }
      return {
        ok: true,
        nextBookingStatus: 'declined',
        nextOfferSeats: params.currentOfferSeats,
        nextOfferStatus: params.currentOfferStatus,
      };
    }

    case 'cancel': {
      if (!isPassenger && !isDriver) return baseFail('forbidden_participant_only');
      if (
        params.currentBookingStatus !== 'pending' &&
        params.currentBookingStatus !== 'accepted'
      ) {
        return baseFail('invalid_transition');
      }
      const kind = classifyCancellationTiming(params.departureTime, now);
      if (params.currentBookingStatus === 'accepted') {
        const restoredSeats = Math.min(
          MAX_SEATS,
          params.currentOfferSeats + params.seatsRequested
        );
        const reopenedStatus: OfferStatus =
          params.currentOfferStatus === 'full' && effectiveOffer !== 'expired'
            ? 'open'
            : params.currentOfferStatus;
        return {
          ok: true,
          nextBookingStatus: 'cancelled',
          nextOfferSeats: restoredSeats,
          nextOfferStatus: reopenedStatus,
          cancellationKind: kind,
        };
      }
      return {
        ok: true,
        nextBookingStatus: 'cancelled',
        nextOfferSeats: params.currentOfferSeats,
        nextOfferStatus: params.currentOfferStatus,
        cancellationKind: kind,
      };
    }

    case 'complete': {
      if (!isDriver) return baseFail('forbidden_driver_only');
      if (params.currentBookingStatus !== 'accepted') {
        return baseFail('invalid_transition');
      }
      return {
        ok: true,
        nextBookingStatus: 'completed',
        nextOfferSeats: params.currentOfferSeats,
        nextOfferStatus: params.currentOfferStatus,
      };
    }

    case 'expire': {
      if (params.currentBookingStatus !== 'pending') {
        return baseFail('invalid_transition');
      }
      return {
        ok: true,
        nextBookingStatus: 'expired',
        nextOfferSeats: params.currentOfferSeats,
        nextOfferStatus: effectiveOffer,
      };
    }
  }
}

export function canLeaveVerifiedReview(params: {
  reviewerId: number;
  driverId: number;
  hasCompletedBookingWithDriver: boolean;
  alreadyReviewedBooking: boolean;
}): { allowed: boolean; reason?: string } {
  if (params.reviewerId === params.driverId) {
    return { allowed: false, reason: 'cannot_review_self' };
  }
  if (!params.hasCompletedBookingWithDriver) {
    return { allowed: false, reason: 'completed_ride_required' };
  }
  if (params.alreadyReviewedBooking) {
    return { allowed: false, reason: 'already_reviewed' };
  }
  return { allowed: true };
}

/* =========================================================================
 * SAAQ Non-Profit Fuel Share Estimator & Calendar (.ics) Export
 * ========================================================================= */

const QUEBEC_AVG_FUEL_CAD_PER_L = 1.65;
const AVG_COMPACT_CAR_L_PER_100KM = 8.2;

export function estimateOfferDistanceKm(offer: {
  departure: string;
  destination: string;
  departureLat: number | null;
  departureLng: number | null;
  destinationLat: number | null;
  destinationLng: number | null;
}): number {
  const origin =
    offer.departureLat !== null && offer.departureLng !== null
      ? { lat: offer.departureLat, lng: offer.departureLng }
      : findMatchingSpotCoords(offer.departure);
  const dest =
    offer.destinationLat !== null && offer.destinationLng !== null
      ? { lat: offer.destinationLat, lng: offer.destinationLng }
      : findMatchingSpotCoords(offer.destination);
  if (!origin || !dest) return 15;
  const straight = computeHaversineKm(origin, dest);
  return Math.max(2.5, Math.round(straight * 1.24 * 10) / 10);
}

/**
 * Transparent, non-binding Quebec SAAQ non-profit fuel-cost-sharing estimate.
 * RideMate Campus handles zero payments; drivers may only share actual operating costs.
 */
export function estimateFuelShareCad(
  distanceKm: number,
  occupants = 3
): FuelShareEstimate {
  const safeKm = Math.max(1, Number.isFinite(distanceKm) ? distanceKm : 12);
  const safeOccupants = Math.max(2, Math.min(5, Math.round(occupants)));
  const liters = (safeKm / 100) * AVG_COMPACT_CAR_L_PER_100KM;
  const fuelCostTotalCad =
    Math.round(liters * QUEBEC_AVG_FUEL_CAD_PER_L * 100) / 100;
  // Add modest wear allowance capped well below non-profit SAAQ guidelines (~$0.14/km total split)
  const operatingPool = Math.max(fuelCostTotalCad, safeKm * 0.16);
  const perPassengerCad = Math.max(
    1,
    Math.round((operatingPool / safeOccupants) * 2) / 2
  );
  return {
    distanceKm: Math.round(safeKm * 10) / 10,
    fuelCostTotalCad,
    perPassengerCad,
    occupants: safeOccupants,
    fuelPricePerLiter: QUEBEC_AVG_FUEL_CAD_PER_L,
    litersPer100Km: AVG_COMPACT_CAR_L_PER_100KM,
  };
}

export function buildRideIcsContent(offer: RideOffer, locale: Locale): string {
  const start = new Date(offer.departureTime);
  const distKm = offer.estimatedKm ?? estimateOfferDistanceKm(offer);
  const durationMin = estimateDrivingMinutes(distKm);
  const end = new Date(start.getTime() + durationMin * 60_000);
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');
  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const summary =
    locale === 'en'
      ? `RideMate: ${offer.departure} to ${offer.destination}`
      : `RideMate : ${offer.departure} → ${offer.destination}`;
  const description =
    locale === 'en'
      ? `Driver: ${offer.author.firstName} (${offer.author.schoolName})\nVehicle: ${offer.vehicleModel}${offer.vehicleColor ? ` (${offer.vehicleColor})` : ''}\nNotes: ${offer.description || 'Coordinate meeting point in RideMate messages.'}`
      : `Conducteur : ${offer.author.firstName} (${offer.author.schoolName})\nVéhicule : ${offer.vehicleModel}${offer.vehicleColor ? ` (${offer.vehicleColor})` : ''}\nPrécisions : ${offer.description || 'Confirmez le point de rencontre dans la messagerie RideMate.'}`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RideMate CSSDA//Quebec Carpool//FR',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:ridemate-offer-${offer.id}@ridemate.cssda`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${esc(summary)}`,
    `LOCATION:${esc(offer.departure)}`,
    `DESCRIPTION:${esc(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function matchOffersToCorridor(
  offers: RideOffer[],
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
  maxOriginKm = 9,
  maxDestKm = 6
): RideOffer[] {
  return offers
    .map((offer) => {
      const oCoords =
        offer.departureLat !== null && offer.departureLng !== null
          ? { lat: offer.departureLat, lng: offer.departureLng }
          : findMatchingSpotCoords(offer.departure);
      const dCoords =
        offer.destinationLat !== null && offer.destinationLng !== null
          ? { lat: offer.destinationLat, lng: offer.destinationLng }
          : findMatchingSpotCoords(offer.destination);
      if (!oCoords || !dCoords) return null;
      const dOrigin = computeHaversineKm(oCoords, origin);
      const dDest = computeHaversineKm(dCoords, destination);
      if (dOrigin <= maxOriginKm && dDest <= maxDestKm) {
        return { offer, score: dOrigin + dDest };
      }
      return null;
    })
    .filter((item): item is { offer: RideOffer; score: number } => item !== null)
    .sort((a, b) => a.score - b.score)
    .map((item) => item.offer);
}

export function buildPrefilledStarterMessage(
  locale: Locale,
  params: {
    driverFirstName: string;
    departure: string;
    destination: string;
    departureTime: string | Date;
  }
): string {
  const dt =
    params.departureTime instanceof Date
      ? params.departureTime
      : new Date(params.departureTime);
  const timeStr = Number.isNaN(dt.getTime())
    ? ''
    : `${String(dt.getHours()).padStart(2, '0')}h${String(dt.getMinutes()).padStart(2, '0')}`;
  const timeEn = Number.isNaN(dt.getTime())
    ? ''
    : `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;

  if (locale === 'en') {
    return `Hi ${params.driverFirstName}, I saw your ride from ${params.departure} to ${params.destination}${timeEn ? ` at ${timeEn}` : ''}. Do you still have a seat available? We can confirm the meeting point together.`;
  }
  return `Bonjour ${params.driverFirstName}, j'ai vu ton trajet de ${params.departure} vers ${params.destination}${timeStr ? ` à ${timeStr}` : ''}. As-tu encore une place disponible ? On peut confirmer le point de rencontre ensemble.`;
}

export function sanitizePublicUser(user: {
  id: number;
  firstName: string;
  schoolName?: string | null;
  schoolEmail?: string;
  uid?: string;
  emailVerified?: boolean;
  avatarUrl?: string | null;
  rating?: number;
  reviewCount?: number;
  completedRides?: number;
}) {
  return {
    id: user.id,
    firstName: user.firstName,
    schoolName: user.schoolName ?? 'Campus',
    emailVerified: Boolean(user.emailVerified),
    ...(user.avatarUrl !== undefined ? { avatarUrl: user.avatarUrl } : {}),
    ...(user.rating !== undefined ? { rating: user.rating } : {}),
    ...(user.reviewCount !== undefined ? { reviewCount: user.reviewCount } : {}),
    ...(user.completedRides !== undefined
      ? { completedRides: user.completedRides }
      : {}),
  };
}

export function isValidEmailAddress(email: string): boolean {
  const normalized = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export const RIDE_PREFERENCE_KEYS = [
  'non_fumeur',
  'bagages',
  'musique_calme',
  'detour_flexible',
  'ponctuel',
] as const;

export type RidePreferenceKey = (typeof RIDE_PREFERENCE_KEYS)[number];

export function sanitizeRidePreferences(input: unknown): string {
  const rawList = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(',')
      : [];
  const validSet = new Set<string>(RIDE_PREFERENCE_KEYS);
  const cleaned = [
    ...new Set(
      rawList
        .map((item) => String(item).trim())
        .filter((item) => validSet.has(item))
    ),
  ];
  return cleaned.join(',');
}

const MAX_PHOTO_DATA_URL_BYTES = 550_000;

const SAFE_STORAGE_URL_PATTERN =
  /^\/api\/storage\/uploads\?key=(avatar|banner|offer)(?:%2F|\/)[a-zA-Z0-9_-]{1,64}(?:%2F|\/)[a-zA-Z0-9_.-]{1,120}(?:&raw=1)?$/;

export function validatePhotoDataUrl(
  photoUrl: unknown
): { valid: boolean; sanitized: string | null } {
  if (photoUrl === null || photoUrl === undefined || photoUrl === '') {
    return { valid: true, sanitized: null };
  }
  if (typeof photoUrl !== 'string') {
    return { valid: false, sanitized: null };
  }
  const trimmed = photoUrl.trim();
  if (!trimmed) return { valid: true, sanitized: null };
  if (trimmed.length > MAX_PHOTO_DATA_URL_BYTES) {
    return { valid: false, sanitized: null };
  }
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  ) {
    return { valid: true, sanitized: trimmed };
  }
  if (
    !trimmed.includes('..') &&
    !trimmed.includes('//') &&
    SAFE_STORAGE_URL_PATTERN.test(trimmed)
  ) {
    return { valid: true, sanitized: trimmed };
  }
  return { valid: false, sanitized: null };
}

export function computeHaversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))) * 10) / 10;
}

export function estimateDrivingMinutes(distanceKm: number): number {
  if (distanceKm <= 0) return 6;
  return Math.max(6, Math.round((distanceKm / 24.5) * 60));
}

export function calibrateCampusDrivingMinutes(
  osrmDurationSeconds: number,
  distanceKm: number
): number {
  const safeDist =
    Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : 0;
  const rawMinutes =
    Number.isFinite(osrmDurationSeconds) && osrmDurationSeconds > 0
      ? osrmDurationSeconds / 60
      : 0;

  if (rawMinutes <= 0) {
    return estimateDrivingMinutes(safeDist);
  }

  const trafficAdjusted = Math.round(rawMinutes * 1.4);
  const urbanFloor = safeDist > 0 ? Math.round((safeDist / 26.5) * 60) : 6;
  return Math.max(6, trafficAdjusted, urbanFloor);
}

const GENERIC_LOCATION_QUERIES = new Set([
  'centre',
  'ecole',
  'ecole secondaire',
  'terrebonne',
  'repentigny',
  'mascouche',
  'lachenaie',
  'charlemagne',
  "l'assomption",
  'assomption',
  "l'epiphanie",
  'epiphanie',
  'ville',
  'secteur',
  'stationnement',
  'centre-ville',
  'de',
  'des',
  'du',
  'rue',
  'boulevard',
  'avenue',
]);

const CITY_FALLBACK_CENTERS: Array<{
  tokens: string[];
  lat: number;
  lng: number;
}> = [
  { tokens: ['repentigny', 'le gardeur'], lat: 45.7426, lng: -73.4588 },
  { tokens: ['terrebonne', 'lachenaie', 'la plaine', 'urbanova'], lat: 45.7024, lng: -73.6355 },
  { tokens: ['mascouche'], lat: 45.7454, lng: -73.6006 },
  { tokens: ["l'assomption", 'assomption'], lat: 45.8295, lng: -73.4285 },
  { tokens: ['charlemagne'], lat: 45.7185, lng: -73.4846 },
  { tokens: ["l'epiphanie", 'epiphanie'], lat: 45.8497, lng: -73.4821 },
  { tokens: ['montreal'], lat: 45.5017, lng: -73.5673 },
  { tokens: ['laval'], lat: 45.5608, lng: -73.7124 },
  { tokens: ['joliette'], lat: 46.0235, lng: -73.4414 },
  { tokens: ['longueuil'], lat: 45.5312, lng: -73.5181 },
  { tokens: ['saint-eustache'], lat: 45.565, lng: -73.905 },
  { tokens: ['blainville'], lat: 45.67, lng: -73.88 },
  { tokens: ['rosemere'], lat: 45.6386, lng: -73.7995 },
  { tokens: ['boisbriand'], lat: 45.612, lng: -73.838 },
  { tokens: ['mirabel'], lat: 45.65, lng: -74.08 },
];

function looksLikeStreetAddress(normalized: string): boolean {
  if (/^\d+\b/.test(normalized)) return true;
  if (normalized.includes(',')) return true;
  return /\b(rue|boul\.?|boulevard|av\.?|avenue|chemin|montee|route|rang|place)\b/.test(
    normalized
  );
}

export function findFallbackCityCoords(
  locationName: string
): { lat: number; lng: number } | null {
  const q = stripDiacritics(locationName);
  if (q.length < 3) return null;
  for (const city of CITY_FALLBACK_CENTERS) {
    if (city.tokens.some((tok) => q.includes(tok))) {
      return { lat: city.lat, lng: city.lng };
    }
  }
  return null;
}

export function findMatchingSpotCoords(
  locationName: string
): { lat: number; lng: number } | null {
  const q = stripDiacritics(locationName);
  if (q.length < 3) return null;

  // 1. Exact label / shortLabel match or sub-location label containing the full spot name
  //    (e.g. "École secondaire Félix-Leclerc — Entrée avant")
  const exact = QUEBEC_CAMPUS_SPOTS.find((s) => {
    const sl = stripDiacritics(s.shortLabel);
    const lb = stripDiacritics(s.label);
    return q === sl || q === lb || q.includes(lb) || q.includes(sl);
  });
  if (exact) return { lat: exact.lat, lng: exact.lng };

  // Never hijack street addresses or generic words/cities with partial substring matches
  if (GENERIC_LOCATION_QUERIES.has(q) || looksLikeStreetAddress(q)) {
    return null;
  }
  if (q.length < 5) return null;

  // 2. Specific partial school/hub name match (e.g. "Félix-Leclerc", "Armand-Corbeil")
  const partial = QUEBEC_CAMPUS_SPOTS.find((s) => {
    const sl = stripDiacritics(s.shortLabel);
    const lb = stripDiacritics(s.label);
    return sl.includes(q) || lb.includes(q);
  });
  return partial ? { lat: partial.lat, lng: partial.lng } : null;
}

export function generateVerificationCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return String(num);
}

export function toggleFavoriteId(
  currentIds: readonly number[],
  offerId: number
): { nextIds: number[]; saved: boolean } {
  if (currentIds.includes(offerId)) {
    return {
      nextIds: currentIds.filter((id) => id !== offerId),
      saved: false,
    };
  }
  return {
    nextIds: [...currentIds, offerId],
    saved: true,
  };
}

export function sortFavoriteOffers<
  T extends { status: OfferStatus; departureTime: string | Date },
>(offersList: T[], now: Date = new Date()): T[] {
  const rank = (offer: T): number => {
    const effective = computeEffectiveOfferStatus(
      offer.status,
      offer.departureTime,
      now
    );
    if (effective === 'open') return 0;
    if (effective === 'full') return 1;
    return 2;
  };

  return [...offersList].sort((a, b) => {
    const rankDiff = rank(a) - rank(b);
    if (rankDiff !== 0) return rankDiff;
    return (
      new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime()
    );
  });
}

export function getAdaptiveOnboardingSteps(
  commuteRole: 'passenger' | 'driver' | 'both'
): OnboardingStepId[] {
  if (commuteRole === 'passenger') {
    return ['role', 'school', 'profile'];
  }
  return ['role', 'school', 'vehicle', 'profile'];
}

export function formatSafetyCaseReference(
  targetType: ReportTargetType,
  targetId: number,
  timestampMs = Date.now()
): string {
  const prefix =
    targetType === 'offer'
      ? 'RM-OFF'
      : targetType === 'user'
        ? 'RM-USR'
        : 'RM-MSG';
  const suffix = String(Math.abs(Math.floor(timestampMs / 1000)) % 10000).padStart(
    4,
    '0'
  );
  return `${prefix}-${targetId}-${suffix}`;
}

/* =========================================================================
 * Driver Suite v4 — Pure Quebec Rules (SAAQ, Winter, DST, Capacity, Privacy)
 * ========================================================================= */

export const MAX_DAILY_DRIVER_OFFERS = 6;
export const MAX_WEEKLY_DRIVER_OFFERS = 24;
export const PLATE_REVEAL_WINDOW_MINUTES = 30;

const POWERTRAIN_DEFAULT_L_PER_100KM: Record<VehiclePowertrain, number> = {
  gas: 8.2,
  hybrid: 5.1,
  ev: 0,
};

const COMMERCIAL_KEYWORD_PATTERNS: RegExp[] = [
  /\btarif\s+fixe\b/i,
  /\bprix\s+fixe\b/i,
  /\bprix\s+par\s+personne\b/i,
  /\bvirement\s+(interac\s+)?obligatoire\b/i,
  /\bcash\s+only\b/i,
  /\btaxi\b/i,
  /\bchauffeur\s+priv[eé]\b/i,
  /\buber\b/i,
  /\bfor\s+profit\b/i,
  /\bcommercial\s+rate\b/i,
];

/**
 * Quebec statutory winter tire period: December 1 through March 15 (America/Toronto).
 */
export function isQuebecWinterTireSeason(now: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
  if (month === 12 || month === 1 || month === 2) return true;
  if (month === 3 && day <= 15) return true;
  return false;
}

export function computeDriverReadiness(
  user: Partial<UserProfile> | null | undefined,
  now: Date = new Date()
): DriverReadinessReport {
  const isWinterSeason = isQuebecWinterTireSeason(now);
  const hasEmail = Boolean(user?.emailVerified);
  const hasVehicle = Boolean(user?.vehicleModel?.trim());
  const hasAttestation = Boolean(user?.driverAttestationAcceptedAt);
  const hasProfileOrCorridor = Boolean(
    user?.avatarUrl ||
      (user?.favoriteCorridors && user.favoriteCorridors.length > 0) ||
      (user?.bio && user.bio.trim().length >= 10)
  );
  const hasWinter = Boolean(user?.winterTiresEquipped) || !isWinterSeason;

  const items: DriverReadinessReport['items'] = [
    { key: 'email', done: hasEmail, weight: 25 },
    { key: 'vehicle', done: hasVehicle, weight: 25 },
    { key: 'attestation', done: hasAttestation, weight: 25 },
    { key: 'profile_or_corridor', done: hasProfileOrCorridor, weight: 15 },
    { key: 'winter_tires', done: hasWinter, weight: 10 },
  ];

  const score = items.reduce((sum, item) => sum + (item.done ? item.weight : 0), 0);
  return {
    score,
    isWinterSeason,
    items,
    readyToPublish: hasEmail && hasVehicle,
  };
}

export interface DynamicSaaqShareResult {
  distanceKm: number;
  actualOccupants: number;
  powertrain: VehiclePowertrain;
  costShareMode: CostShareMode;
  estimatedOperatingCostCad: number;
  suggestedPerPassengerCad: number;
  saaqCeilingTotalCad: number;
  saaqCeilingPerPassengerCad: number;
  saaqCompliant: boolean;
}

export function computeDynamicSaaqShare(params: {
  distanceKm: number;
  actualOccupants: number;
  powertrain?: VehiclePowertrain;
  fuelLPer100Km?: number;
  costShareMode?: CostShareMode;
}): DynamicSaaqShareResult {
  const safeKm = Math.max(
    1,
    Math.round((Number.isFinite(params.distanceKm) ? params.distanceKm : 12) * 10) / 10
  );
  const safeOccupants = Math.max(2, Math.min(7, Math.round(params.actualOccupants)));
  const powertrain: VehiclePowertrain = params.powertrain ?? 'gas';
  const costShareMode: CostShareMode = params.costShareMode ?? 'saaq_split';

  if (costShareMode === 'free') {
    return {
      distanceKm: safeKm,
      actualOccupants: safeOccupants,
      powertrain,
      costShareMode,
      estimatedOperatingCostCad: 0,
      suggestedPerPassengerCad: 0,
      saaqCeilingTotalCad: 0,
      saaqCeilingPerPassengerCad: 0,
      saaqCompliant: true,
    };
  }

  const ceilingPerKm = powertrain === 'ev' ? 0.14 : 0.24;
  const saaqCeilingTotalCad = Math.round(safeKm * ceilingPerKm * 100) / 100;
  const saaqCeilingPerPassengerCad =
    Math.round((saaqCeilingTotalCad / safeOccupants) * 100) / 100;

  let operatingTotal: number;
  if (powertrain === 'ev') {
    operatingTotal = safeKm * 0.025 + safeKm * 0.03;
  } else {
    const lPer100 =
      typeof params.fuelLPer100Km === 'number' &&
      Number.isFinite(params.fuelLPer100Km) &&
      params.fuelLPer100Km > 0
        ? Math.min(25, Math.max(2, params.fuelLPer100Km))
        : POWERTRAIN_DEFAULT_L_PER_100KM[powertrain];
    const fuelCost = (safeKm / 100) * lPer100 * QUEBEC_AVG_FUEL_CAD_PER_L;
    operatingTotal = fuelCost + safeKm * 0.04;
  }

  const estimatedOperatingCostCad = Math.round(operatingTotal * 100) / 100;
  const rawPerPassenger = Math.min(
    estimatedOperatingCostCad / safeOccupants,
    saaqCeilingPerPassengerCad
  );
  // Round to nearest $0.50 without ever exceeding the SAAQ ceiling
  let suggested = Math.round(rawPerPassenger * 2) / 2;
  if (suggested > saaqCeilingPerPassengerCad) {
    suggested = Math.floor(saaqCeilingPerPassengerCad * 2) / 2;
  }
  const suggestedPerPassengerCad = Math.max(
    0.5,
    Math.min(suggested, saaqCeilingPerPassengerCad || 0.5)
  );

  return {
    distanceKm: safeKm,
    actualOccupants: safeOccupants,
    powertrain,
    costShareMode,
    estimatedOperatingCostCad,
    suggestedPerPassengerCad:
      Math.round(suggestedPerPassengerCad * 100) / 100,
    saaqCeilingTotalCad,
    saaqCeilingPerPassengerCad,
    saaqCompliant: suggestedPerPassengerCad <= saaqCeilingPerPassengerCad + 0.01,
  };
}

export function computeCo2SavedKg(
  distanceKm: number,
  onboardPassengers: number
): number {
  const safeKm = Math.max(0, Number.isFinite(distanceKm) ? distanceKm : 0);
  const safePax = Math.max(0, Math.floor(onboardPassengers));
  return Math.round(safeKm * safePax * 0.192 * 10) / 10;
}

export function evaluateNonProfitGuardrails(params: {
  description: string;
  dailyPublishedCount?: number;
  weeklyPublishedCount?: number;
}): { allowed: boolean; reason?: 'commercial_language' | 'non_profit_frequency_cap'; matchedTerm?: string } {
  const desc = (params.description ?? '').trim();
  for (const pattern of COMMERCIAL_KEYWORD_PATTERNS) {
    const match = desc.match(pattern);
    if (match) {
      return {
        allowed: false,
        reason: 'commercial_language',
        matchedTerm: match[0],
      };
    }
  }
  if (
    (params.dailyPublishedCount ?? 0) >= MAX_DAILY_DRIVER_OFFERS ||
    (params.weeklyPublishedCount ?? 0) >= MAX_WEEKLY_DRIVER_OFFERS
  ) {
    return {
      allowed: false,
      reason: 'non_profit_frequency_cap',
    };
  }
  return { allowed: true };
}

export function computeSeatOccupancyGuard(params: {
  currentFreeSeats: number;
  initialSeats?: number;
  acceptedSeatsCount: number;
  delta?: -1 | 1;
  targetFreeSeats?: number;
}): {
  allowed: boolean;
  reason?: 'seat_capacity_conflict' | 'max_seats_reached';
  nextFreeSeats: number;
  nextTotalCapacity: number;
  acceptedSeatsCount: number;
  occupancyPercent: number;
} {
  const accepted = Math.max(0, Math.floor(params.acceptedSeatsCount));
  const currentFree = Math.max(0, Math.floor(params.currentFreeSeats));
  const currentTotal = Math.max(
    accepted + currentFree,
    params.initialSeats ?? accepted + currentFree
  );

  let nextFree = currentFree;
  if (params.targetFreeSeats !== undefined) {
    nextFree = Math.floor(params.targetFreeSeats);
  } else if (params.delta !== undefined) {
    nextFree = currentFree + params.delta;
  }

  if (nextFree < 0) {
    return {
      allowed: false,
      reason: 'seat_capacity_conflict',
      nextFreeSeats: currentFree,
      nextTotalCapacity: currentTotal,
      acceptedSeatsCount: accepted,
      occupancyPercent:
        currentTotal > 0 ? Math.round((accepted / currentTotal) * 100) : 0,
    };
  }

  if (accepted + nextFree > MAX_SEATS) {
    return {
      allowed: false,
      reason: 'max_seats_reached',
      nextFreeSeats: currentFree,
      nextTotalCapacity: currentTotal,
      acceptedSeatsCount: accepted,
      occupancyPercent:
        currentTotal > 0 ? Math.round((accepted / currentTotal) * 100) : 0,
    };
  }

  const nextTotal = Math.max(1, accepted + nextFree);
  return {
    allowed: true,
    nextFreeSeats: nextFree,
    nextTotalCapacity: nextTotal,
    acceptedSeatsCount: accepted,
    occupancyPercent: Math.round((accepted / nextTotal) * 100),
  };
}

export function detectScheduleConflict(
  candidateIso: string | Date,
  existingOffers: Array<{
    id: number;
    departure: string;
    destination: string;
    departureTime: string;
    status: OfferStatus;
  }>,
  thresholdMinutes = 90,
  ignoreOfferId?: number | null
): {
  hasConflict: boolean;
  conflictingOffer?: {
    id: number;
    departure: string;
    destination: string;
    departureTime: string;
    diffMinutes: number;
  };
} {
  const candidateMs =
    candidateIso instanceof Date
      ? candidateIso.getTime()
      : new Date(candidateIso).getTime();
  if (Number.isNaN(candidateMs)) return { hasConflict: false };

  for (const offer of existingOffers) {
    if (ignoreOfferId && offer.id === ignoreOfferId) continue;
    if (offer.status === 'deleted' || offer.status === 'expired') continue;
    const offerMs = new Date(offer.departureTime).getTime();
    if (Number.isNaN(offerMs)) continue;
    const diffMinutes = Math.round(Math.abs(candidateMs - offerMs) / 60_000);
    if (diffMinutes <= thresholdMinutes) {
      return {
        hasConflict: true,
        conflictingOffer: {
          id: offer.id,
          departure: offer.departure,
          destination: offer.destination,
          departureTime: offer.departureTime,
          diffMinutes,
        },
      };
    }
  }
  return { hasConflict: false };
}

/**
 * Converts a local Montreal calendar date (YYYY-MM-DD) + wall-clock time (HH:mm)
 * into an exact UTC ISO string, preserving wall-clock time across DST transitions.
 */
export function buildMontrealIso(dateStr: string, timeStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) {
    return new Date().toISOString();
  }
  // Start with UTC guess and adjust iteratively using America/Toronto offset
  let guess = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  for (let i = 0; i < 3; i++) {
    const parts = formatter.formatToParts(new Date(guess));
    const py = Number(parts.find((p) => p.type === 'year')?.value ?? y);
    const pm = Number(parts.find((p) => p.type === 'month')?.value ?? m);
    const pd = Number(parts.find((p) => p.type === 'day')?.value ?? d);
    const rawH = Number(parts.find((p) => p.type === 'hour')?.value ?? hh);
    const ph = rawH === 24 ? 0 : rawH;
    const pmin = Number(parts.find((p) => p.type === 'minute')?.value ?? mm);
    const renderedAsUtc = Date.UTC(py, pm - 1, pd, ph, pmin, 0, 0);
    const targetAsUtc = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
    const delta = targetAsUtc - renderedAsUtc;
    if (delta === 0) break;
    guess += delta;
  }

  return new Date(guess).toISOString();
}

export function getMontrealTimeString(date: Date | string): string {
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return '08:00';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);
  const hh = (parts.find((p) => p.type === 'hour')?.value ?? '08').replace('24', '00');
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hh}:${mm}`;
}

export interface ExpandedSeriesOccurrence {
  dateStr: string;
  outboundIso: string;
  returnIso: string | null;
}

const WEEKDAY_TO_JS_DAY: Record<WeekdayCode, number> = {
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
};

function addCalendarDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getCalendarJsDay(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

/**
 * Generates DST-safe America/Toronto occurrences across 1..4 weeks,
 * including linked return trips for every recurring day when enabled.
 */
export function expandRecurringSeriesDates(params: {
  baseDateStr: string;
  timeStr: string;
  weekdays?: WeekdayCode[];
  weeksCount?: number;
  createReturnTrip?: boolean;
  returnTime?: string;
}): ExpandedSeriesOccurrence[] {
  const weeks = Math.max(1, Math.min(4, Math.floor(params.weeksCount ?? 1)));
  const selectedDays = new Set<number>(
    (params.weekdays ?? []).map((w) => WEEKDAY_TO_JS_DAY[w]).filter(Boolean)
  );
  const baseDay = getCalendarJsDay(params.baseDateStr);
  const totalDays = selectedDays.size > 0 ? weeks * 7 : 1;

  const occurrences: ExpandedSeriesOccurrence[] = [];
  const seenDates = new Set<string>();

  for (let offset = 0; offset < totalDays; offset++) {
    const dateStr = addCalendarDays(params.baseDateStr, offset);
    const jsDay = getCalendarJsDay(dateStr);
    const include =
      offset === 0 ||
      (selectedDays.size > 0 && selectedDays.has(jsDay)) ||
      (selectedDays.size === 0 && offset === 0 && jsDay === baseDay);
    if (!include || seenDates.has(dateStr)) continue;
    seenDates.add(dateStr);

    const outboundIso = buildMontrealIso(dateStr, params.timeStr);
    let returnIso: string | null = null;
    if (params.createReturnTrip) {
      const retTime =
        params.returnTime && /^\d{2}:\d{2}$/.test(params.returnTime)
          ? params.returnTime
          : '17:00';
      const candidateRet = buildMontrealIso(dateStr, retTime);
      if (new Date(candidateRet).getTime() > new Date(outboundIso).getTime()) {
        returnIso = candidateRet;
      } else {
        returnIso = new Date(
          new Date(outboundIso).getTime() + 4 * 60 * 60 * 1000
        ).toISOString();
      }
    }
    occurrences.push({ dateStr, outboundIso, returnIso });
  }

  return occurrences.slice(0, 20);
}

export function computeWaypointDetourMinutes(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
  spot: { lat: number; lng: number }
): number {
  const directKm = computeHaversineKm(origin, destination);
  const viaSpotKm =
    computeHaversineKm(origin, spot) + computeHaversineKm(spot, destination);
  const extraRoadKm = Math.max(0, (viaSpotKm - directKm) * 1.24);
  if (extraRoadKm < 0.35) return 0;
  // Average urban/suburban Greater Montreal speed ~32 km/h => ~1.875 min/km
  return Math.max(1, Math.round(extraRoadKm * 1.85));
}

export function sortPickupSequence<
  T extends { lat?: number | null; lng?: number | null },
>(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
  stops: T[]
): T[] {
  const vx = destination.lng - origin.lng;
  const vy = destination.lat - origin.lat;
  const denom = vx * vx + vy * vy || 1;

  return [...stops].sort((a, b) => {
    const pa =
      typeof a.lat === 'number' && typeof a.lng === 'number'
        ? ((a.lng - origin.lng) * vx + (a.lat - origin.lat) * vy) / denom
        : 0;
    const pb =
      typeof b.lat === 'number' && typeof b.lng === 'number'
        ? ((b.lng - origin.lng) * vx + (b.lat - origin.lat) * vy) / denom
        : 0;
    return pa - pb;
  });
}

const VALID_TRIP_PHASE_TRANSITIONS: Record<TripPhase, TripPhase[]> = {
  scheduled: ['boarding', 'completed'],
  boarding: ['in_progress', 'completed'],
  in_progress: ['arrived', 'completed'],
  arrived: ['completed'],
  completed: [],
};

export function canTransitionTripPhase(
  current: TripPhase,
  next: TripPhase
): boolean {
  return VALID_TRIP_PHASE_TRANSITIONS[current]?.includes(next) ?? false;
}

export function maskLicensePlate(
  plate: string | null | undefined,
  revealFull = false
): string | null {
  const clean = (plate ?? '').trim().toUpperCase();
  if (!clean) return null;
  if (revealFull) return clean;
  if (clean.length <= 3) return `${clean[0]}••`;
  const first = clean[0];
  const lastTwo = clean.slice(-2);
  return `${first}•••${lastTwo}`;
}

export function resolveVisibleLicensePlate(params: {
  plate: string | null | undefined;
  revealFullPlateAtPickup?: boolean;
  isAcceptedPassenger: boolean;
  departureTime: string | Date;
  tripPhase?: TripPhase;
  now?: Date;
}): string | null {
  if (!params.isAcceptedPassenger) return null;
  const phase = params.tripPhase ?? 'scheduled';
  if (phase === 'completed') return null;

  const now = params.now ?? new Date();
  const depMs =
    params.departureTime instanceof Date
      ? params.departureTime.getTime()
      : new Date(params.departureTime).getTime();
  const minutesUntilDeparture = (depMs - now.getTime()) / 60_000;

  const inRevealWindow =
    phase === 'boarding' ||
    phase === 'in_progress' ||
    minutesUntilDeparture <= PLATE_REVEAL_WINDOW_MINUTES;

  if (!inRevealWindow) return null;
  return maskLicensePlate(params.plate, Boolean(params.revealFullPlateAtPickup));
}

export function canDriverReviewPassenger(params: {
  driverId: number;
  bookingDriverId: number;
  bookingStatus: BookingStatus;
  boardingStatus?: PassengerBoardingStatus;
  alreadyReviewedByDriver?: boolean;
}): { allowed: boolean; reason?: string } {
  if (params.driverId !== params.bookingDriverId) {
    return { allowed: false, reason: 'forbidden_driver_only' };
  }
  if (params.bookingStatus !== 'completed') {
    return { allowed: false, reason: 'completed_ride_required' };
  }
  if (params.boardingStatus === 'no_show') {
    return { allowed: false, reason: 'completed_boarding_required' };
  }
  if (params.alreadyReviewedByDriver) {
    return { allowed: false, reason: 'already_reviewed' };
  }
  return { allowed: true };
}

export function computeRealDriverMetrics(params: {
  driverId: number;
  offers: Array<{
    id: number;
    authorId: number;
    status: OfferStatus;
    completedAt?: string | null;
  }>;
  bookings: Array<{
    driverId: number;
    status: BookingStatus;
    cancellationKind?: CancellationKind | null;
    createdAt: string;
    updatedAt: string;
  }>;
  reviews: Array<{ driverId: number; rating: number }>;
}): {
  rating: number | null;
  reviewCount: number;
  completedRides: number;
  acceptanceRatePercent: number | null;
  punctualityPercent: number | null;
  avgResponseMinutes: number | null;
} {
  const myOffers = params.offers.filter(
    (o) => o.authorId === params.driverId && o.status !== 'deleted'
  );
  const myBookings = params.bookings.filter((b) => b.driverId === params.driverId);
  const myReviews = params.reviews.filter((r) => r.driverId === params.driverId);

  const completedRides = myOffers.filter((o) => Boolean(o.completedAt)).length;
  const reviewCount = myReviews.length;
  const rating =
    reviewCount > 0
      ? Math.round(
          (myReviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount) * 10
        ) / 10
      : null;

  const decided = myBookings.filter(
    (b) =>
      b.status === 'accepted' ||
      b.status === 'completed' ||
      b.status === 'declined'
  );
  const acceptedOrDone = decided.filter(
    (b) => b.status === 'accepted' || b.status === 'completed'
  );
  const acceptanceRatePercent =
    decided.length > 0
      ? Math.round((acceptedOrDone.length / decided.length) * 100)
      : null;

  const lateCancels = myBookings.filter(
    (b) => b.status === 'cancelled' && b.cancellationKind === 'late'
  ).length;
  const punctualityBase = acceptedOrDone.length + lateCancels;
  const punctualityPercent =
    punctualityBase > 0
      ? Math.max(
          50,
          Math.round(((punctualityBase - lateCancels) / punctualityBase) * 100)
        )
      : null;

  const responseDeltas = decided
    .map((b) => {
      const diff =
        (new Date(b.updatedAt).getTime() - new Date(b.createdAt).getTime()) /
        60_000;
      return Number.isFinite(diff) && diff >= 1 && diff <= 1440 ? diff : null;
    })
    .filter((v): v is number => v !== null);

  const avgResponseMinutes =
    responseDeltas.length > 0
      ? Math.max(
          1,
          Math.round(
            responseDeltas.reduce((s, v) => s + v, 0) / responseDeltas.length
          )
        )
      : null;

  return {
    rating,
    reviewCount,
    completedRides,
    acceptanceRatePercent,
    punctualityPercent,
    avgResponseMinutes,
  };
}

export function summarizeDriverLedger(
  entries: DriverFuelLedgerEntry[]
): DriverLedgerSummary {
  const totalRides = entries.length;
  const totalKm =
    Math.round(entries.reduce((s, e) => s + e.distanceKm, 0) * 10) / 10;
  const totalCo2Kg =
    Math.round(entries.reduce((s, e) => s + e.co2SavedKg, 0) * 10) / 10;
  const totalSeatsOffered = entries.reduce(
    (s, e) => s + Math.max(1, e.seatsOffered),
    0
  );
  const totalBoarded = entries.reduce((s, e) => s + e.onboardPassengers, 0);
  const avgOccupancyPct =
    totalSeatsOffered > 0
      ? Math.min(100, Math.round((totalBoarded / totalSeatsOffered) * 100))
      : 0;
  const totalEstimatedCad =
    Math.round(
      entries.reduce(
        (s, e) => s + e.suggestedPerPassengerCad * e.onboardPassengers,
        0
      ) * 100
    ) / 100;
  const totalSaaqCeilingCad =
    Math.round(
      entries.reduce(
        (s, e) => s + e.saaqCeilingPerPassengerCad * e.onboardPassengers,
        0
      ) * 100
    ) / 100;
  const settledCount = entries.filter((e) => e.settledOffApp).length;

  return {
    totalRides,
    totalKm,
    totalCo2Kg,
    avgOccupancyPct,
    totalEstimatedCad,
    totalSaaqCeilingCad,
    settledCount,
  };
}

export function buildDriverLedgerCsv(
  entries: DriverFuelLedgerEntry[],
  locale: Locale
): string {
  const headers =
    locale === 'en'
      ? [
          'Date',
          'Corridor',
          'Distance (km)',
          'Onboard Passengers',
          'Seats Offered',
          'Powertrain',
          'CO2 Saved (kg)',
        ]
      : [
          'Date',
          'Trajet',
          'Distance (km)',
          'Passagers à bord',
          'Places offertes',
          'Motorisation',
          'CO2 évité (kg)',
        ];

  const esc = (v: string | number | boolean) =>
    `"${String(v).replace(/"/g, '""')}"`;

  const rows = entries.map((e) =>
    [
      getMontrealDateString(e.departureIso),
      e.corridor,
      e.distanceKm,
      e.onboardPassengers,
      e.seatsOffered,
      e.powertrain,
      e.co2SavedKg.toFixed(1),
    ]
      .map(esc)
      .join(',')
  );

  // UTF-8 BOM for clean accent rendering in Excel Quebec
  return `\uFEFF${[headers.map(esc).join(','), ...rows].join('\r\n')}`;
}

export type SchoolCategoryKey =
  | 'secondary'
  | 'cfp'
  | 'cea'
  | 'cegep'
  | 'university'
  | 'training_center'
  | 'other';

export interface SchoolCategoryGroup<T> {
  key: SchoolCategoryKey;
  label: string;
  labelFr: string;
  labelEn: string;
  schools: T[];
}

const SCHOOL_CATEGORY_ORDER: SchoolCategoryKey[] = [
  'secondary',
  'cfp',
  'cea',
  'cegep',
  'university',
  'training_center',
  'other',
];

const SCHOOL_CATEGORY_LABELS: Record<
  SchoolCategoryKey,
  { fr: string; en: string }
> = {
  secondary: {
    fr: 'Écoles secondaires',
    en: 'High Schools',
  },
  cfp: {
    fr: 'Centres de formation professionnelle (CFP)',
    en: 'Vocational Training Centers (CFP)',
  },
  cea: {
    fr: 'Centres d’éducation des adultes (CEA)',
    en: 'Adult Education Centers (CEA)',
  },
  cegep: {
    fr: 'Cégeps',
    en: 'Cégeps',
  },
  university: {
    fr: 'Universités',
    en: 'Universities',
  },
  training_center: {
    fr: 'Centres de formation',
    en: 'Training Centers',
  },
  other: {
    fr: 'Autres établissements',
    en: 'Other Institutions',
  },
};

export function normalizeSchoolCategory(
  institutionType?: string | null,
  schoolName?: string | null
): SchoolCategoryKey {
  const raw = (institutionType ?? '').trim().toLowerCase();
  if (
    raw === 'secondary' ||
    raw === 'cfp' ||
    raw === 'cea' ||
    raw === 'cegep' ||
    raw === 'university'
  ) {
    return raw;
  }

  const name = stripDiacritics((schoolName ?? '').toLowerCase());
  if (
    name.includes('cfp') ||
    name.includes('formation professionnelle') ||
    name.includes('service aux entreprises') ||
    /\bsae\b/.test(name)
  ) {
    return 'cfp';
  }
  if (
    name.includes('cea') ||
    name.includes('adultes') ||
    name.includes('fga') ||
    name.includes("l'avenir") ||
    name.includes("l’avenir") ||
    name.includes('l avenir') ||
    name.includes("l'envol") ||
    name.includes("l’envol") ||
    name.includes('croisee')
  ) {
    return 'cea';
  }
  if (raw === 'training_center') {
    return 'training_center';
  }
  if (raw === 'school' || name.includes('secondaire')) {
    return 'secondary';
  }
  return 'other';
}

export function getSchoolCategoryLabel(
  category: SchoolCategoryKey,
  locale: Locale = 'fr'
): string {
  return locale === 'en'
    ? SCHOOL_CATEGORY_LABELS[category].en
    : SCHOOL_CATEGORY_LABELS[category].fr;
}

function capitalizeLeading(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Formats an institution name in French or English (e.g.
 * "École secondaire Armand-Corbeil" -> "Armand-Corbeil Secondary School").
 */
export function localizeSchoolName(
  name: string,
  locale: Locale = 'fr'
): string {
  const trimmed = name.trim();
  if (!trimmed || locale === 'fr') return trimmed;

  // Handle CFP with sub-building suffix, e.g. "CFP des Moulins — Édifice des Industries"
  const cfpBuildingMatch = trimmed.match(
    /^(?:CFP|Centre de formation professionnelle)\s+(.+?)\s+[—-]\s+Édifice\s+(.+)$/i
  );
  if (cfpBuildingMatch) {
    const centerName = capitalizeLeading(cfpBuildingMatch[1].trim());
    const buildingRaw = cfpBuildingMatch[2]
      .trim()
      .replace(/^des\s+/i, '')
      .replace(/^de\s+l['’]/i, '')
      .replace(/^de\s+/i, '');
    const buildingEn = /industr/i.test(buildingRaw)
      ? 'Industries Building'
      : `${capitalizeLeading(buildingRaw)} Building`;
    return `${centerName} Vocational Training Center (CFP) — ${buildingEn}`;
  }

  // École secondaire X -> X Secondary School
  const secondaryMatch = trimmed.match(/^École secondaire\s+(.+)$/i);
  if (secondaryMatch) {
    return `${capitalizeLeading(secondaryMatch[1].trim())} Secondary School`;
  }

  // CFP X / Centre de formation professionnelle X -> X Vocational Training Center (CFP)
  const cfpMatch = trimmed.match(
    /^(?:CFP|Centre de formation professionnelle)\s+(.+)$/i
  );
  if (cfpMatch) {
    return `${capitalizeLeading(cfpMatch[1].trim())} Vocational Training Center (CFP)`;
  }

  // Service aux entreprises des Affluents (SAE)
  if (/^Service aux entreprises/i.test(trimmed)) {
    return 'Affluents Business & Vocational Services (SAE)';
  }

  // Centre X (CEA/FGA) / Centre d'éducation des adultes X -> X Adult Education Center
  const ceaSuffixMatch = trimmed.match(
    /^Centre\s+(.+?)\s+[—-]\s+Éducation des adultes$/i
  );
  if (ceaSuffixMatch) {
    return `${capitalizeLeading(ceaSuffixMatch[1].trim())} Adult Education Center`;
  }
  const ceaParenMatch = trimmed.match(/^Centre\s+(.+?)\s*\(CEA\)$/i);
  if (ceaParenMatch) {
    return `${capitalizeLeading(ceaParenMatch[1].trim())} Adult Education Center (CEA)`;
  }
  const ceaPrefixMatch = trimmed.match(
    /^Centre d['’]éducation des adultes\s+(.+)$/i
  );
  if (ceaPrefixMatch) {
    return `${capitalizeLeading(ceaPrefixMatch[1].trim())} Adult Education Center (CEA)`;
  }

  // Université de X -> University of X ; Université X -> X University
  const uniOfMatch = trimmed.match(/^Université\s+(?:de|d['’])\s*(.+)$/i);
  if (uniOfMatch) {
    return `University of ${capitalizeLeading(uniOfMatch[1].trim())}`;
  }
  const uniMatch = trimmed.match(/^Université\s+(.+)$/i);
  if (uniMatch) {
    return `${capitalizeLeading(uniMatch[1].trim())} University`;
  }

  // Generic École X -> X School
  const genericSchoolMatch = trimmed.match(/^École\s+(.+)$/i);
  if (genericSchoolMatch) {
    return `${capitalizeLeading(genericSchoolMatch[1].trim())} School`;
  }

  return trimmed;
}

export function groupSchoolsByCategory<
  T extends { id: number; name: string; institutionType?: string | null },
>(schoolsList: readonly T[], locale: Locale = 'fr'): SchoolCategoryGroup<T>[] {
  const buckets = new Map<SchoolCategoryKey, T[]>();

  for (const school of schoolsList) {
    const key = normalizeSchoolCategory(school.institutionType, school.name);
    const list = buckets.get(key) ?? [];
    list.push(school);
    buckets.set(key, list);
  }

  const groups: SchoolCategoryGroup<T>[] = [];
  for (const key of SCHOOL_CATEGORY_ORDER) {
    const list = buckets.get(key);
    if (!list || list.length === 0) continue;
    const sorted = [...list].sort((a, b) =>
      a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })
    );
    groups.push({
      key,
      label:
        locale === 'en'
          ? SCHOOL_CATEGORY_LABELS[key].en
          : SCHOOL_CATEGORY_LABELS[key].fr,
      labelFr: SCHOOL_CATEGORY_LABELS[key].fr,
      labelEn: SCHOOL_CATEGORY_LABELS[key].en,
      schools: sorted,
    });
  }

  return groups;
}

export function buildDefaultApprovedSpots(
  departure: string,
  locale: Locale,
  coords?: { lat?: number | null; lng?: number | null }
): ApprovedMeetingSpot[] {
  const cleanDep = departure.trim();
  if (!cleanDep) return [];
  return [
    {
      id: 'main-dropoff',
      label:
        locale === 'en'
          ? `Main public drop-off — ${cleanDep}`
          : `Dépose-minute principal — ${cleanDep}`,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
    },
    {
      id: 'main-entrance',
      label:
        locale === 'en'
          ? `Main public entrance — ${cleanDep}`
          : `Entrée publique principale — ${cleanDep}`,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
    },
  ];
}

export function getSchoolSlug(
  school: { name: string; nameFr?: string | null }
): string {
  const source = (school.nameFr ?? school.name).trim();
  return source
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function findSchoolBySlug<
  T extends { id: number; name: string; nameFr?: string | null },
>(schools: readonly T[], slugOrId: string): T | null {
  const clean = slugOrId.trim().toLowerCase();
  if (!clean) return null;
  const bySlug = schools.find((s) => getSchoolSlug(s) === clean);
  if (bySlug) return bySlug;
  return schools.find((s) => String(s.id) === clean) ?? null;
}
