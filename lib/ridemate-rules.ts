import type {
  BookingStatus,
  FuelShareEstimate,
  OfferSearchFilters,
  RideOffer,
} from '@/components/types';

export type Locale = 'fr' | 'en';

export type OfferStatus = 'open' | 'full' | 'expired' | 'deleted';

export type CancellationKind = 'early' | 'late';

export type WeekdayCode = 'mon' | 'tue' | 'wed' | 'thu' | 'fri';

export type OnboardingStepId = 'role' | 'school' | 'vehicle' | 'profile';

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
  id: string;
  label: string;
  shortLabel: string;
  city: string;
  lat: number;
  lng: number;
  isCampus?: boolean;
  transitNote?: string;
}

export const ADMIN_EMAILS = ['kbelceus776@gmail.com', 'admin@ridemate.campus'];

export const MAX_NEW_CONVERSATIONS_PER_HOUR = 5;
export const MAX_DESCRIPTION_LENGTH = 500;
export const MIN_SEATS = 1;
export const MAX_SEATS = 6;
export const LATE_CANCELLATION_THRESHOLD_MINUTES = 120;

export const QUEBEC_CAMPUS_SPOTS: CampusSpot[] = [
  {
    id: 'udem-rg',
    label: 'Pavillon Roger-Gaudry — Université de Montréal',
    shortLabel: 'UdeM — Roger-Gaudry',
    city: 'Montréal',
    lat: 45.5017,
    lng: -73.6157,
    isCampus: true,
    transitNote: 'Métro Université-de-Montréal · Dépose-minute éclairé',
  },
  {
    id: 'polymtl',
    label: 'Pavillon Principal — Polytechnique Montréal',
    shortLabel: 'Polytechnique Montréal',
    city: 'Montréal',
    lat: 45.5048,
    lng: -73.6132,
    isCampus: true,
    transitNote: 'Entrée principale chemin de Polytechnique',
  },
  {
    id: 'hec',
    label: 'Édifice Côte-Sainte-Catherine — HEC Montréal',
    shortLabel: 'HEC Montréal',
    city: 'Montréal',
    lat: 45.5032,
    lng: -73.6203,
    isCampus: true,
    transitNote: 'Parvis Côte-Sainte-Catherine · Métro Côte-des-Neiges',
  },
  {
    id: 'udem-mil',
    label: 'Campus MIL — Université de Montréal',
    shortLabel: 'Campus MIL (Outremont)',
    city: 'Montréal',
    lat: 45.5227,
    lng: -73.6194,
    isCampus: true,
    transitNote: 'Passerelle Acadie · Métro Acadie',
  },
  {
    id: 'concordia-sgw',
    label: 'Hall Building — Université Concordia',
    shortLabel: 'Concordia (SGW)',
    city: 'Montréal',
    lat: 45.4972,
    lng: -73.5789,
    isCampus: true,
    transitNote: 'Boul. de Maisonneuve O. · Métro Guy-Concordia',
  },
  {
    id: 'mcgill',
    label: 'Portail Roddick — Université McGill',
    shortLabel: 'Université McGill',
    city: 'Montréal',
    lat: 45.5048,
    lng: -73.5772,
    isCampus: true,
    transitNote: 'Rue Sherbrooke O. · Métro McGill',
  },
  {
    id: 'uqam',
    label: 'Pavillon Judith-Jasmin — UQAM',
    shortLabel: 'UQAM (Berri)',
    city: 'Montréal',
    lat: 45.5137,
    lng: -73.5612,
    isCampus: true,
    transitNote: 'Rue Sainte-Catherine E. · Métro Berri-UQAM',
  },
  {
    id: 'ets',
    label: 'Pavillon A — ÉTS Montréal',
    shortLabel: 'ÉTS Montréal',
    city: 'Montréal',
    lat: 45.4946,
    lng: -73.5625,
    isCampus: true,
    transitNote: 'Rue Notre-Dame O. · Griffintown',
  },
  {
    id: 'cegep-sl',
    label: 'Cégep de Saint-Laurent — Entrée principale',
    shortLabel: 'Cégep Saint-Laurent',
    city: 'Montréal',
    lat: 45.5142,
    lng: -73.6754,
    isCampus: true,
    transitNote: 'Métro Du Collège',
  },
  {
    id: 'dawson',
    label: 'Collège Dawson — Atwater',
    shortLabel: 'Collège Dawson',
    city: 'Montréal',
    lat: 45.4896,
    lng: -73.5872,
    isCampus: true,
    transitNote: 'Métro Atwater',
  },
  {
    id: 'ulaval',
    label: 'Pavillon Alphonse-Desjardins — Université Laval',
    shortLabel: 'Université Laval (Québec)',
    city: 'Québec',
    lat: 46.7793,
    lng: -71.2704,
    isCampus: true,
    transitNote: 'Station RTC Université-Laval',
  },
  {
    id: 'usherbrooke',
    label: 'Campus principal — Université de Sherbrooke',
    shortLabel: 'UdeS (Sherbrooke)',
    city: 'Sherbrooke',
    lat: 45.3792,
    lng: -71.9293,
    isCampus: true,
    transitNote: 'Boul. de l’Université · Carrefour de l’information',
  },
  {
    id: 'metro-longueuil',
    label: 'Métro Longueuil–Université-de-Sherbrooke',
    shortLabel: 'Métro Longueuil',
    city: 'Longueuil',
    lat: 45.5252,
    lng: -73.5219,
    transitNote: 'Dépose-minute sortie principale · Terminus RTL',
  },
  {
    id: 'metro-montmorency',
    label: 'Station Montmorency — Laval',
    shortLabel: 'Métro Montmorency (Laval)',
    city: 'Laval',
    lat: 45.5586,
    lng: -73.7219,
    transitNote: 'Stationnement incitatif STL · Sortie principale',
  },
  {
    id: 'gare-st-bruno',
    label: 'Gare de banlieue Saint-Bruno / Promenades',
    shortLabel: 'Saint-Bruno / Rive-Sud',
    city: 'Saint-Bruno',
    lat: 45.5313,
    lng: -73.3526,
    transitNote: 'Stationnement incitatif Exo · Route 116',
  },
  {
    id: 'rem-brossard',
    label: 'Station REM Brossard — Quartier DIX30',
    shortLabel: 'REM Brossard (DIX30)',
    city: 'Brossard',
    lat: 45.4422,
    lng: -73.4437,
    transitNote: 'Dépose-minute REM Brossard · Accès A-10',
  },
  {
    id: 'metro-henri-bourassa',
    label: 'Métro Henri-Bourassa — Montréal-Nord',
    shortLabel: 'Métro Henri-Bourassa',
    city: 'Montréal',
    lat: 45.5554,
    lng: -73.6681,
    transitNote: 'Terminus nord STM',
  },
  {
    id: 'metro-angrignon',
    label: 'Métro Angrignon — LaSalle / Sud-Ouest',
    shortLabel: 'Métro Angrignon',
    city: 'Montréal',
    lat: 45.4461,
    lng: -73.6035,
    transitNote: 'Terminus Angrignon · A-20',
  },
  {
    id: 'gare-ste-therese',
    label: 'Gare Sainte-Thérèse — Rive-Nord',
    shortLabel: 'Gare Sainte-Thérèse',
    city: 'Sainte-Thérèse',
    lat: 45.6401,
    lng: -73.8355,
    transitNote: 'Stationnement Exo Saint-Jérôme · A-15',
  },
  {
    id: 'metro-berri',
    label: 'Métro Berri-UQAM — Centre-ville',
    shortLabel: 'Métro Berri-UQAM',
    city: 'Montréal',
    lat: 45.5152,
    lng: -73.561,
    transitNote: 'Sortie Sainte-Catherine / Saint-Denis',
  },
  {
    id: 'pointe-claire',
    label: 'Terminus Fairview Pointe-Claire — Ouest-de-l’Île',
    shortLabel: 'Fairview Pointe-Claire',
    city: 'Pointe-Claire',
    lat: 45.4658,
    lng: -73.8313,
    transitNote: 'Stationnement REM / STM · A-40',
  },
  {
    id: 'repentigny',
    label: 'Gare Repentigny — Lanaudière',
    shortLabel: 'Gare Repentigny',
    city: 'Repentigny',
    lat: 45.7623,
    lng: -73.4757,
    transitNote: 'Stationnement Exo Mascouche · A-40',
  },
  {
    id: 'sainte-foy',
    label: 'Gare d’autocars de Sainte-Foy — Québec',
    shortLabel: 'Sainte-Foy (Québec)',
    city: 'Québec',
    lat: 46.7623,
    lng: -71.2953,
    transitNote: 'Boul. Laurier · Pont Pierre-Laporte',
  },
  {
    id: 'levis-traversier',
    label: 'Terminus Desjardins / Lévis — Rive-Sud Québec',
    shortLabel: 'Lévis (Rive-Sud QC)',
    city: 'Lévis',
    lat: 46.8032,
    lng: -71.1779,
    transitNote: 'Covoiturage ponts de Québec',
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
  'uqtr.ca',
  'cegepsl.qc.ca',
  'dawsoncollege.qc.ca',
  'collegeahuntsic.qc.ca',
  'cmaisonneuve.qc.ca',
  'cvm.qc.ca',
  'cmontmorency.qc.ca',
  'vaniercollege.qc.ca',
  'johnabbott.qc.ca',
  'cegepmontpetit.ca',
  'clg.qc.ca',
  'cegepgarneau.ca',
  'csfoy.ca',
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
    'PRODID:-//RideMate Campus//Quebec Carpool//FR',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:ridemate-offer-${offer.id}@ridemate.campus`,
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

export function findMatchingSpotCoords(
  locationName: string
): { lat: number; lng: number } | null {
  const q = stripDiacritics(locationName);
  if (q.length < 3) return null;

  // Prefer exact/shortLabel match before substring match
  const exact = QUEBEC_CAMPUS_SPOTS.find((s) => {
    const sl = stripDiacritics(s.shortLabel);
    const lb = stripDiacritics(s.label);
    return q === sl || q === lb || q.includes(sl) || sl.includes(q);
  });
  if (exact) return { lat: exact.lat, lng: exact.lng };

  const partial = QUEBEC_CAMPUS_SPOTS.find((s) => {
    const lb = stripDiacritics(s.label);
    return lb.includes(q);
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
  targetType: 'offer' | 'message',
  targetId: number,
  timestampMs = Date.now()
): string {
  const prefix = targetType === 'offer' ? 'RM-OFF' : 'RM-MSG';
  const suffix = String(Math.abs(Math.floor(timestampMs / 1000)) % 10000).padStart(
    4,
    '0'
  );
  return `${prefix}-${targetId}-${suffix}`;
}
