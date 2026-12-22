import type {
  AccountApprovalStatus,
  AdminMemberItem,
  AdminReportItem,
  ApprovedMeetingSpot,
  BlockedUserItem,
  BookingApprovalMode,
  ChatMessage,
  ConversationSummary,
  CorridorAlertItem,
  CostShareMode,
  DeclineReasonCode,
  DemoPersonaId,
  DriverApprovalStatus,
  DriverDemandSignal,
  DriverFuelLedgerEntry,
  DriverLedgerSummary,
  DriverReadinessReport,
  DriverReview,
  DriverTrackRecord,
  FavoriteCorridor,
  GroundingCampusInfoResult,
  GroundingMeetingSpotsResult,
  MockEventLogEntry,
  NurturingStep,
  OfferSearchFilters,
  PassengerBoardingStatus,
  PassengerReview,
  PlannedRouteSummary,
  RegularRider,
  ResilienceConfig,
  RideOffer,
  RideTemplate,
  SchoolItem,
  SeatBooking,
  SeriesMutationScope,
  TripPhase,
  TrunkCapacity,
  UserProfile,
  VehicleBodyType,
  VehiclePowertrain,
  VerifiedSchoolCandidate,
  WaitlistEntry,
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
  retryAfterSeconds?: number;

  constructor(
    message: string,
    options: {
      code: string;
      status?: number;
      details?: Record<string, string>;
      isOffline?: boolean;
      retryAfterSeconds?: number;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = options.code;
    this.status = options.status ?? 400;
    this.details = options.details;
    this.isOffline = options.isOffline;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export interface RealtimeSubscriptionPayload {
  url: string;
  sealed: unknown;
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
  nonSmoking?: boolean;
  recurrenceDays?: WeekdayCode[];
  weeksCount?: number;
  createReturnTrip?: boolean;
  returnTime?: string;
  approvalMode?: BookingApprovalMode;
  costShareMode?: CostShareMode;
  waitWindowMinutes?: 5 | 10 | 15;
  maxDetourMinutes?: 0 | 5 | 10 | 15;
  campusOnly?: boolean;
  maxBackSeatTwo?: boolean;
  approvedMeetingSpots?: ApprovedMeetingSpot[];
}

export interface UpdateOfferPayload extends Partial<CreateOfferPayload> {
  id: number;
  status?: 'open' | 'full';
  pausedAt?: string | null;
  notifyConfirmedPassengers?: boolean;
}

export interface UpdateProfilePayload {
  firstName?: string;
  lastName?: string;
  schoolId?: number | null;
  commuteRole?: 'driver' | 'passenger' | 'both';
  nurturingOptIn?: boolean;
  showSchoolOnProfile?: boolean;
  allowDirectMessages?: boolean;
  sameSchoolOnly?: boolean;
  hideAvatarPublicly?: boolean;
  vehicleModel?: string;
  vehicleColor?: string;
  vehicleBodyType?: VehicleBodyType;
  vehiclePowertrain?: VehiclePowertrain;
  fuelLPer100Km?: number;
  winterTiresEquipped?: boolean;
  trunkCapacity?: TrunkCapacity;
  licensePlate?: string;
  revealFullPlateAtPickup?: boolean;
  driverAttestationAccepted?: boolean;
  favoriteCorridors?: FavoriteCorridor[];
  defaultSeats?: number;
  preferredAmenities?: string[];
  bio?: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
}

export interface CreateBookingPayload {
  offerId: number;
  seatsRequested: number;
  meetingSpotId: string;
  meetingSpotLabel: string;
  note: string;
  meetingSpotLat?: number | null;
  meetingSpotLng?: number | null;
}

export interface TransitionBookingOptions {
  declineReason?: DeclineReasonCode | null;
  counterProposedSpot?: string | null;
}

export interface SaveRideTemplatePayload {
  name: string;
  departure: string;
  destination: string;
  departureLat?: number | null;
  departureLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
  defaultTime: string;
  seats: number;
  createReturnTrip: boolean;
  returnTime?: string;
  approvalMode: BookingApprovalMode;
  costShareMode: CostShareMode;
  waitWindowMinutes: 5 | 10 | 15;
  maxDetourMinutes: 0 | 5 | 10 | 15;
  campusOnly: boolean;
  maxBackSeatTwo: boolean;
  approvedMeetingSpots: ApprovedMeetingSpot[];
  ridePreferences: string[];
  description: string;
}

export interface SeriesMutationPayload {
  seriesId: string;
  scope: SeriesMutationScope;
  pivotOfferId?: number;
  action: 'pause' | 'resume' | 'cancel' | 'update_time';
  newTime?: string;
  preserveOccupied?: boolean;
}

export interface BroadcastToOfferPayload {
  offerId: number;
  body: string;
  kind?: 'custom' | 'arrived' | 'delay';
  delayMinutes?: 5 | 10 | 15;
}

export interface TripPhaseMutationPayload {
  offerId: number;
  nextPhase: TripPhase;
  clientMutationId?: string;
  onboardBookingIds?: number[];
  settledOffApp?: boolean;
}

export interface BoardingMutationPayload {
  offerId: number;
  bookingId: number;
  boardingStatus: PassengerBoardingStatus;
  overrideWaitWindow?: boolean;
  clientMutationId?: string;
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
  signInPilot(role?: 'student' | 'admin'): Promise<{ token: string; user: UserProfile }>;
  authenticateWithPassword(params: {
    email: string;
    password: string;
    registrationMode: 'signin' | 'signup' | 'setup_password';
    firstName?: string;
    lastName?: string;
    schoolId?: number | null;
    commuteRole?: 'driver' | 'passenger' | 'both';
    nurturingOptIn?: boolean;
    locale?: Locale;
  }): Promise<{ token: string; user: UserProfile }>;
  requestEmailVerification(params: {
    email: string;
    firstName?: string;
    lastName?: string;
    schoolId?: number | null;
    commuteRole?: 'driver' | 'passenger' | 'both';
    nurturingOptIn?: boolean;
    registrationMode?: 'signin' | 'signup';
    locale?: Locale;
  }): Promise<{ ok: boolean; codeSent: boolean; isCampusDomain: boolean; previewCode?: string }>;
  inspectPasswordReset(params: {
    email?: string;
    token?: string;
  }): Promise<{
    valid: boolean;
    mode: 'token' | 'admin_reset' | 'code';
    reason?: string;
    email?: string;
    setupRequired: boolean;
    emailProviderConfigured: boolean;
  }>;
  requestPasswordReset(params: {
    email: string;
    locale?: Locale;
  }): Promise<{
    ok: boolean;
    setupReady: boolean;
    codeSent: boolean;
    delivered?: boolean;
    previewCode?: string;
    previewResetLink?: string;
  }>;
  confirmPasswordReset(params: {
    email: string;
    password: string;
    code?: string;
    token?: string;
  }): Promise<{ ok: true; token: string; user: UserProfile }>;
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

  // Bookings
  listBookings(): Promise<SeatBooking[]>;
  createBookingRequest(
    payload: CreateBookingPayload
  ): Promise<{ booking: SeatBooking; conversationId: number }>;
  transitionBooking(
    bookingId: number,
    action: BookingTransitionAction,
    options?: TransitionBookingOptions
  ): Promise<{ booking: SeatBooking; offer: RideOffer }>;

  // Driver Operations (v4 — Complete Driver Suite)
  updateDriverReadiness(
    payload: UpdateProfilePayload
  ): Promise<{ user: UserProfile; readiness: DriverReadinessReport }>;
  listRideTemplates(): Promise<RideTemplate[]>;
  saveRideTemplate(
    payload: SaveRideTemplatePayload
  ): Promise<{ template: RideTemplate }>;
  deleteRideTemplate(templateId: string): Promise<{ deleted: true }>;
  getCorridorDemand(params: {
    origin: string;
    destination: string;
  }): Promise<DriverDemandSignal>;
  mutateOfferSeries(payload: SeriesMutationPayload): Promise<{
    affectedOffers: RideOffer[];
    notifiedPassengersCount: number;
  }>;
  broadcastToOfferPassengers(
    payload: BroadcastToOfferPayload
  ): Promise<{ sentCount: number; conversationIds: number[] }>;
  updateTripPhase(payload: TripPhaseMutationPayload): Promise<{
    offer: RideOffer;
    bookings: SeatBooking[];
    ledgerEntry?: DriverFuelLedgerEntry | null;
  }>;
  updatePassengerBoarding(
    payload: BoardingMutationPayload
  ): Promise<{ booking: SeatBooking }>;
  listOfferWaitlist(offerId: number): Promise<WaitlistEntry[]>;
  joinOfferWaitlist(params: {
    offerId: number;
    seatsRequested: number;
    meetingSpotLabel: string;
  }): Promise<{ entry: WaitlistEntry }>;
  leaveOfferWaitlist(offerId: number): Promise<{ left: true }>;
  promoteWaitlistEntry(
    offerId: number,
    entryId: string
  ): Promise<{ booking: SeatBooking; offer: RideOffer }>;
  listDriverLedger(period?: 'month' | 'term' | 'all'): Promise<{
    entries: DriverFuelLedgerEntry[];
    summary: DriverLedgerSummary;
  }>;
  setLedgerSettled(
    entryId: string,
    settledOffApp: boolean
  ): Promise<{ entry: DriverFuelLedgerEntry }>;
  listRegularRiders(): Promise<RegularRider[]>;
  upsertRegularRider(params: {
    passengerId: number;
    autoAccept?: boolean;
  }): Promise<{ regular: RegularRider }>;
  removeRegularRider(passengerId: number): Promise<{ removed: true }>;
  submitPassengerReview(params: {
    bookingId: number;
    rating: number;
    tags: Array<'punctual' | 'respectful' | 'clear_comms'>;
    comment: string;
  }): Promise<{ review: PassengerReview }>;
  replyToDriverReview(params: {
    reviewId: string;
    reply: string;
  }): Promise<{ review: DriverReview }>;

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
  editMessage(
    conversationId: number,
    messageId: number,
    body: string
  ): Promise<{ message: ChatMessage }>;
  deleteMessage(
    conversationId: number,
    messageId: number
  ): Promise<{ deleted: true; message: ChatMessage }>;
  markConversationRead(conversationId: number): Promise<void>;
  getRealtimeConversationSubscription?(
    conversationId: number
  ): Promise<RealtimeSubscriptionPayload | null>;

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
  listAdminMembers(): Promise<AdminMemberItem[]>;
  preauthorizeAdminMember(params: {
    email: string;
    firstName: string;
    lastName?: string;
    schoolId?: number | null;
    commuteRole: 'passenger' | 'driver' | 'both';
    approvalNote?: string;
  }): Promise<{ member: AdminMemberItem; created: boolean }>;
  updateAdminMemberApproval(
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
  }>;
  deleteAdminMember(id: number): Promise<{ deleted: boolean; id: number }>;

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
