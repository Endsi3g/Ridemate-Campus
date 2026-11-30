export type Locale = 'fr' | 'en';

export type OfferStatus = 'open' | 'full' | 'expired' | 'deleted';

export type ReportTargetType = 'offer' | 'message';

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
  label: string;
  shortLabel: string;
  lat: number;
  lng: number;
  isCampus?: boolean;
}

export const ADMIN_EMAILS = ['kbelceus776@gmail.com'];

export const MAX_NEW_CONVERSATIONS_PER_HOUR = 5;
export const MAX_DESCRIPTION_LENGTH = 500;
export const MIN_SEATS = 1;
export const MAX_SEATS = 6;

export const QUEBEC_CAMPUS_SPOTS: CampusSpot[] = [
  {
    label: 'Pavillon Roger-Gaudry — Université de Montréal',
    shortLabel: 'UdeM — Roger-Gaudry',
    lat: 45.5017,
    lng: -73.6157,
    isCampus: true,
  },
  {
    label: 'Pavillon Principal — Polytechnique Montréal',
    shortLabel: 'Polytechnique Montréal',
    lat: 45.5048,
    lng: -73.6132,
    isCampus: true,
  },
  {
    label: 'Édifice Côte-Sainte-Catherine — HEC Montréal',
    shortLabel: 'HEC Montréal',
    lat: 45.5032,
    lng: -73.6203,
    isCampus: true,
  },
  {
    label: 'Campus MIL — Université de Montréal',
    shortLabel: 'Campus MIL (Outremont)',
    lat: 45.5227,
    lng: -73.6194,
    isCampus: true,
  },
  {
    label: 'Métro Longueuil–Université-de-Sherbrooke',
    shortLabel: 'Métro Longueuil',
    lat: 45.5252,
    lng: -73.5219,
  },
  {
    label: 'Station Montmorency — Laval',
    shortLabel: 'Métro Montmorency (Laval)',
    lat: 45.5586,
    lng: -73.7219,
  },
  {
    label: 'Gare de banlieue Saint-Bruno / Promenades',
    shortLabel: 'Saint-Bruno / Rive-Sud',
    lat: 45.5313,
    lng: -73.3526,
  },
  {
    label: 'Station REM Brossard — Quartier DIX30',
    shortLabel: 'REM Brossard (DIX30)',
    lat: 45.4422,
    lng: -73.4437,
  },
  {
    label: 'Métro Henri-Bourassa — Montréal-Nord',
    shortLabel: 'Métro Henri-Bourassa',
    lat: 45.5554,
    lng: -73.6681,
  },
  {
    label: 'Métro Angrignon — LaSalle / Sud-Ouest',
    shortLabel: 'Métro Angrignon',
    lat: 45.4461,
    lng: -73.6035,
  },
  {
    label: 'Gare Sainte-Thérèse — Rive-Nord',
    shortLabel: 'Gare Sainte-Thérèse',
    lat: 45.6401,
    lng: -73.8355,
  },
  {
    label: 'Cégep de Saint-Laurent — Entrée principale',
    shortLabel: 'Cégep Saint-Laurent',
    lat: 45.5142,
    lng: -73.6754,
    isCampus: true,
  },
];

export const DEFAULT_ALLOWED_DOMAINS = [
  'umontreal.ca',
  'polymtl.ca',
  'hec.ca',
  'concordia.ca',
  'mcgill.ca',
  'mail.mcgill.ca',
  'uqam.ca',
  'courrier.uqam.ca',
  'ulaval.ca',
  'usherbrooke.ca',
  'etsmtl.net',
  'cegepsl.qc.ca',
  'ridemate.campus',
];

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

export function isAuthorizedSchoolEmail(
  email: string,
  allowedDomains: string[] = DEFAULT_ALLOWED_DOMAINS
): { valid: boolean; domain: string | null; isAdminOverride: boolean } {
  const normalized = normalizeEmail(email);
  const domain = extractEmailDomain(normalized);
  if (!domain) {
    return { valid: false, domain: null, isAdminOverride: false };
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
  if (dep.length >= 2 && dest.length >= 2 && dep.toLowerCase() === dest.toLowerCase()) {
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

export function filterAndSortPublicOffers<T extends FilterableOffer>(
  offersList: T[],
  filters: OfferFilters,
  blockedUserIds: Set<number> = new Set(),
  now: Date = new Date()
): T[] {
  const depQuery = (filters.departure ?? '').trim().toLowerCase();
  const destQuery = (filters.destination ?? '').trim().toLowerCase();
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

      if (depQuery && !offer.departure.toLowerCase().includes(depQuery)) {
        return false;
      }
      if (destQuery && !offer.destination.toLowerCase().includes(destQuery)) {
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
        if (localDateStr !== dateQuery) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const ta = new Date(a.departureTime).getTime();
      const tb = new Date(b.departureTime).getTime();
      return ta - tb;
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
    return `Hi ${params.driverFirstName}, I saw your ride from ${params.departure} to ${params.destination}${timeEn ? ` at ${timeEn}` : ''}. Do you still have a seat available? We can agree on the meeting point and cost sharing.`;
  }
  return `Bonjour ${params.driverFirstName}, j'ai vu ton trajet de ${params.departure} vers ${params.destination}${timeStr ? ` à ${timeStr}` : ''}. As-tu encore une place disponible ? On peut s'entendre sur le lieu de rencontre et le partage des frais.`;
}

export function sanitizePublicUser(user: {
  id: number;
  firstName: string;
  schoolName?: string | null;
  schoolEmail?: string;
  uid?: string;
  emailVerified?: boolean;
}) {
  return {
    id: user.id,
    firstName: user.firstName,
    schoolName: user.schoolName ?? 'Campus',
    emailVerified: Boolean(user.emailVerified),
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
  // Realistic Greater Montreal / Quebec urban & bridge campus commute average (~24.5 km/h)
  return Math.max(6, Math.round((distanceKm / 24.5) * 60));
}

/**
 * Calibrates raw free-flow OSRM driving duration (which ignores bridge bottlenecks,
 * traffic lights, and peak campus corridors) to realistic Greater Montreal commute ETA.
 * Example: Métro Longueuil -> UdeM Roger-Gaudry (~14.7 km, ~1545s OSRM) => 36 min.
 */
export function calibrateCampusDrivingMinutes(
  osrmDurationSeconds: number,
  distanceKm: number
): number {
  const safeDist = Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : 0;
  const rawMinutes =
    Number.isFinite(osrmDurationSeconds) && osrmDurationSeconds > 0
      ? osrmDurationSeconds / 60
      : 0;

  if (rawMinutes <= 0) {
    return estimateDrivingMinutes(safeDist);
  }

  // Real weekday Montreal/Quebec urban + bridge traffic averages ~1.40x free-flow OSRM
  const trafficAdjusted = Math.round(rawMinutes * 1.4);
  const urbanFloor = safeDist > 0 ? Math.round((safeDist / 26.5) * 60) : 6;
  return Math.max(6, trafficAdjusted, urbanFloor);
}

export function findMatchingSpotCoords(
  locationName: string
): { lat: number; lng: number } | null {
  const q = locationName.trim().toLowerCase();
  if (!q) return null;
  const match = QUEBEC_CAMPUS_SPOTS.find(
    (s) =>
      s.label.toLowerCase().includes(q) ||
      s.shortLabel.toLowerCase().includes(q) ||
      q.includes(s.shortLabel.toLowerCase())
  );
  return match ? { lat: match.lat, lng: match.lng } : null;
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
