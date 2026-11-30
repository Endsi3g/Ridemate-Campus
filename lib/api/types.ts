import type {
  AdminReportItem,
  BlockedUserItem,
  ChatMessage,
  ConversationSummary,
  CorridorAlertItem,
  DemoPersonaId,
  DriverReview,
  DriverTrackRecord,
  GroundingCampusInfoResult,
  GroundingMeetingSpotsResult,
  MockEventLogEntry,
  NurturingStep,
  OfferSearchFilters,
  PlannedRouteSummary,
  ResilienceConfig,
  RideOffer,
  SchoolItem,
  SeatBooking,
  UserProfile,
  VerifiedSchoolCandidate,
} from '@/components/types';
import type {
  BookingTransitionAction,
  Locale,
  ReportReason,
  ReportTargetType,
  WeekdayCode,
} from '@/lib/ridemate-rules';

export class ApiError extends Error {
  code: string;
  status: number;
  details?: Record<string, string>;
  isOffline?: boolean;

  constructor(
    message: string,
    options: {
      code: string;
      status?: number;
      details?: Record<string, string>;
      isOffline?: boolean;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = options.code;
    this.status = options.status ?? 400;
    this.details = options.details;
    this.isOffline = options.isOffline;
  }
}

export interface SessionPayload {
  token: string | null;
  user: UserProfile | null;
  schools: SchoolItem[];
  blockedUsers: BlockedUserItem[];
}

export interface CreateOfferPayload {
  departure: string;
  destination: string;
  departureLat?: number | null;
  departureLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
  departureTime: string;
  seats: number;
  description?: string;
  vehicleModel?: string;
  vehicleColor?: string;
  photoUrl?: string | null;
  ridePreferences?: string[];
  recurrenceDays?: WeekdayCode[];
  createReturnTrip?: boolean;
  returnTime?: string;
}

export interface UpdateOfferPayload extends Partial<CreateOfferPayload> {
  id: number;
  status?: 'open' | 'full';
}

export interface UpdateProfilePayload {
  firstName?: string;
  schoolId?: number | null;
  commuteRole?: 'driver' | 'passenger' | 'both';
  nurturingOptIn?: boolean;
  vehicleModel?: string;
  vehicleColor?: string;
  defaultSeats?: number;
  preferredAmenities?: string[];
  bio?: string;
  avatarUrl?: string | null;
}

export interface CreateBookingPayload {
  offerId: number;
  seatsRequested: number;
  meetingSpotId: string;
  meetingSpotLabel: string;
  note: string;
}

export interface PlanRoutePayload {
  originLabel?: string;
  destinationLabel?: string;
  originLat?: number | null;
  originLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
}

export interface RideMateApiClient {
  readonly mode: 'mock' | 'http';

  // Session & Auth
  getSession(): Promise<SessionPayload>;
  signInPilot(): Promise<{ token: string; user: UserProfile }>;
  signInOAuth(provider: 'google' | 'apple'): Promise<{ token: string; user: UserProfile }>;
  requestEmailVerification(params: {
    email: string;
    firstName?: string;
    schoolId?: number | null;
    commuteRole?: 'driver' | 'passenger' | 'both';
    nurturingOptIn?: boolean;
    locale?: Locale;
  }): Promise<{ ok: boolean; codeSent: boolean; isCampusDomain: boolean; previewCode?: string }>;
  verifyEmailCode(params: {
    email: string;
    code: string;
  }): Promise<{ token: string; user: UserProfile }>;
  signOut(): Promise<void>;

  // Profile & Law 25
  updateProfile(payload: UpdateProfilePayload): Promise<{ user: UserProfile }>;
  exportPersonalData(): Promise<Record<string, unknown>>;
  deleteAccount(): Promise<{ deleted: true }>;

  // Schools
  listSchools(): Promise<SchoolItem[]>;
  searchSchools(params: {
    query: string;
    city?: string;
    locale?: Locale;
  }): Promise<{
    candidates: VerifiedSchoolCandidate[];
    existingMatches: SchoolItem[];
    usedGooglePlaces: boolean;
  }>;
  registerSchool(params: {
    name: string;
    formattedAddress?: string;
    placeId?: string;
    lat?: number;
    lng?: number;
    institutionType?: string;
    verifiedByGoogle?: boolean;
  }): Promise<{ school: SchoolItem; created: boolean }>;

  // Offers
  listPublicOffers(filters?: OfferSearchFilters): Promise<RideOffer[]>;
  getOffer(id: number): Promise<RideOffer | null>;
  listMyOffers(): Promise<RideOffer[]>;
  createOffer(payload: CreateOfferPayload): Promise<{ offers: RideOffer[] }>;
  updateOffer(payload: UpdateOfferPayload): Promise<{ offer: RideOffer }>;
  adjustOfferSeats(offerId: number, delta: -1 | 1): Promise<{ offer: RideOffer }>;
  markOfferCompleted(offerId: number): Promise<{ offer: RideOffer }>;
  deleteOffer(offerId: number): Promise<{ deleted: true }>;
  republishOffer(offerId: number): Promise<{ offer: RideOffer }>;

  // Bookings (Phase 2)
  listBookings(): Promise<SeatBooking[]>;
  createBookingRequest(
    payload: CreateBookingPayload
  ): Promise<{ booking: SeatBooking; conversationId: number }>;
  transitionBooking(
    bookingId: number,
    action: BookingTransitionAction
  ): Promise<{ booking: SeatBooking; offer: RideOffer }>;

  // Favorites
  listFavorites(): Promise<{ favoriteIds: number[]; offers: RideOffer[] }>;
  addFavorite(offerId: number): Promise<{ saved: true; offerId: number }>;
  removeFavorite(offerId: number): Promise<{ saved: false; offerId: number }>;

  // Messaging
  listConversations(): Promise<ConversationSummary[]>;
  getMessages(
    conversationId: number
  ): Promise<{ isBlocked: boolean; messages: ChatMessage[] }>;
  startConversation(params: {
    offerId: number;
    initialMessage?: string;
  }): Promise<{ conversationId: number }>;
  sendMessage(
    conversationId: number,
    body: string
  ): Promise<{ message: ChatMessage }>;
  markConversationRead(conversationId: number): Promise<void>;

  // Drivers & Verified Reviews
  getDriverProfile(driverId: number, locale?: Locale): Promise<DriverTrackRecord | null>;
  submitDriverReview(params: {
    driverId: number;
    bookingId: number;
    rating: number;
    comment: string;
  }): Promise<{ review: DriverReview }>;

  // Safety, Blocks & Admin Moderation
  blockUser(blockedId: number): Promise<{ blocked: true; blockedId: number }>;
  unblockUser(blockedId: number): Promise<{ unblocked: true; blockedId: number }>;
  createReport(params: {
    targetType: ReportTargetType;
    targetId: number;
    reason: ReportReason;
    details?: string;
  }): Promise<{ report: AdminReportItem; caseRef: string }>;
  listAdminReports(): Promise<AdminReportItem[]>;
  updateReportStatus(
    id: number,
    status: 'reviewed' | 'resolved'
  ): Promise<{ report: AdminReportItem }>;

  // Routing, Nurturing, Alerts & Grounding
  planRoute(payload: PlanRoutePayload): Promise<PlannedRouteSummary>;
  listNurturing(locale: Locale): Promise<{ enrolled: boolean; sequence: NurturingStep[] }>;
  subscribeNurturing(params: {
    email: string;
    firstName?: string;
    schoolName?: string;
    commuteRole?: 'driver' | 'passenger' | 'both';
    locale?: Locale;
  }): Promise<{ enrolled: boolean; sequence: NurturingStep[] }>;
  listCorridorAlerts(): Promise<CorridorAlertItem[]>;
  createCorridorAlert(params: {
    origin: string;
    destination: string;
    campus?: string;
  }): Promise<CorridorAlertItem>;
  getMeetingSpots(params: {
    location: string;
    destination?: string;
    lat?: number;
    lng?: number;
    locale?: Locale;
  }): Promise<GroundingMeetingSpotsResult>;
  getCampusInfo(params: {
    mode: 'transit' | 'rules';
    departure?: string;
    destination?: string;
    locale?: Locale;
  }): Promise<GroundingCampusInfoResult>;

  // Demo / Resilience utilities (available in mock mode)
  switchDemoPersona?(persona: DemoPersonaId): Promise<SessionPayload>;
  getResilienceConfig?(): ResilienceConfig;
  setResilienceConfig?(patch: Partial<ResilienceConfig>): ResilienceConfig;
  getEventLog?(): MockEventLogEntry[];
  resetDemoData?(): Promise<SessionPayload>;
}
