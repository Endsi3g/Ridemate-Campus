import type {
  CancellationKind,
  OfferStatus,
  WeekdayCode,
} from '@/lib/ridemate-rules';

export type ThemeMode = 'light' | 'dark';

export type DemoPersonaId = 'alex' | 'camille' | 'nadia' | 'admin' | 'guest';

export interface ResilienceConfig {
  latencyMs: 0 | 300 | 1200;
  failNextRequest: boolean;
  offlineMode: boolean;
}

export interface SchoolItem {
  id: number;
  name: string;
  nameFr?: string;
  nameEn?: string;
  category?: string;
  categoryLabel?: string;
  emailDomains: string;
  campusLocation: string;
  lat: number;
  lng: number;
  googlePlaceId?: string | null;
  verifiedByGoogle?: boolean;
  institutionType?: string;
}

export interface VerifiedSchoolCandidate {
  name: string;
  formattedAddress: string;
  placeId: string;
  lat: number;
  lng: number;
  institutionType: 'university' | 'cegep' | 'training_center' | 'school';
  verifiedByGoogle: boolean;
}

export type AccountApprovalStatus = 'pending' | 'approved' | 'rejected';

export type DriverApprovalStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface AdminMemberItem {
  id: number;
  firstName: string;
  lastName: string;
  schoolEmail: string;
  schoolId: number | null;
  schoolName: string | null;
  role: 'student' | 'admin';
  commuteRole: 'driver' | 'passenger' | 'both';
  emailVerified: boolean;
  accountApprovalStatus: AccountApprovalStatus;
  driverApprovalStatus: DriverApprovalStatus;
  approvalReviewedAt: string | null;
  approvalNote: string;
  vehicleModel: string;
  vehicleColor: string;
  createdAt: string;
}

export interface UserProfile {
  id: number;
  uid: string;
  schoolEmail: string;
  firstName: string;
  lastName?: string;
  schoolId: number | null;
  schoolName: string | null;
  role: 'student' | 'admin';
  authProvider?: 'google' | 'apple' | 'email' | 'pilot';
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  commuteRole?: 'driver' | 'passenger' | 'both';
  nurturingOptIn?: boolean;
  showSchoolOnProfile?: boolean;
  allowDirectMessages?: boolean;
  sameSchoolOnly?: boolean;
  hideAvatarPublicly?: boolean;
  emailVerified: boolean;
  vehicleModel?: string;
  vehicleColor?: string;
  vehicleBodyType?: VehicleBodyType;
  vehiclePowertrain?: VehiclePowertrain;
  fuelLPer100Km?: number;
  winterTiresEquipped?: boolean;
  trunkCapacity?: TrunkCapacity;
  licensePlate?: string;
  revealFullPlateAtPickup?: boolean;
  driverAttestationAcceptedAt?: string | null;
  favoriteCorridors?: FavoriteCorridor[];
  defaultSeats?: number;
  preferredAmenities?: string[];
  bio?: string;
  memberSince?: string;
  accountApprovalStatus?: AccountApprovalStatus;
  driverApprovalStatus?: DriverApprovalStatus;
  approvalReviewedAt?: string | null;
  approvalNote?: string;
}

export interface PublicAuthor {
  id: number;
  firstName: string;
  schoolName: string;
  emailVerified?: boolean;
  rating?: number;
  reviewCount?: number;
  completedRides?: number;
  avatarUrl?: string | null;
}

export interface DriverReview {
  id: string;
  driverId: number;
  bookingId?: number | null;
  reviewerId?: number | null;
  reviewerName: string;
  reviewerSchool: string;
  rating: number;
  comment: string;
  corridor: string;
  createdAt: string;
  driverReply?: string | null;
  driverRepliedAt?: string | null;
}

export interface DriverPastRide {
  id: string;
  departure: string;
  destination: string;
  dateLabel: string;
  seatsShared: number;
  vehicleModel: string;
}

export interface DriverTrackRecord {
  driverId: number;
  firstName: string;
  schoolName: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  emailVerified: boolean;
  rating: number | null;
  reviewCount: number;
  completedRides: number;
  punctualityPercent: number | null;
  avgResponseMinutes: number | null;
  acceptanceRatePercent?: number | null;
  memberSince: string;
  vehicleSummary: string;
  bio: string;
  isNewDriver?: boolean;
  winterTiresEquipped?: boolean;
  vehiclePowertrain?: VehiclePowertrain;
  badges?: Array<'verified_campus' | 'winter_ready' | 'experienced_10' | 'fast_responder'>;
  pastRides: DriverPastRide[];
  reviews: DriverReview[];
}

export interface RideOffer {
  id: number;
  authorId: number;
  departure: string;
  destination: string;
  departureLat: number | null;
  departureLng: number | null;
  destinationLat: number | null;
  destinationLng: number | null;
  departureTime: string;
  seats: number;
  initialSeats?: number;
  description: string;
  vehicleModel: string;
  vehicleColor: string;
  photoUrl: string | null;
  ridePreferences: string[];
  nonSmoking?: boolean;
  status: OfferStatus;
  createdAt: string;
  author: PublicAuthor;
  recurrenceDays?: WeekdayCode[];
  returnOfferId?: number | null;
  seriesId?: string | null;
  completedAt?: string | null;
  estimatedKm?: number | null;
  pendingRequestsCount?: number;
  approvalMode?: BookingApprovalMode;
  costShareMode?: CostShareMode;
  waitWindowMinutes?: 5 | 10 | 15;
  maxDetourMinutes?: 0 | 5 | 10 | 15;
  campusOnly?: boolean;
  maxBackSeatTwo?: boolean;
  approvedMeetingSpots?: ApprovedMeetingSpot[];
  tripPhase?: TripPhase;
  delayMinutes?: number;
  driverArrivedAt?: string | null;
  startedAt?: string | null;
  pausedAt?: string | null;
  revealedPlate?: string | null;
}

export type BookingStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'cancelled'
  | 'completed'
  | 'expired';

export interface SeatBooking {
  id: number;
  offerId: number;
  conversationId: number;
  passengerId: number;
  passenger: PublicAuthor;
  driverId: number;
  seatsRequested: number;
  meetingSpotId: string;
  meetingSpotLabel: string;
  note: string;
  status: BookingStatus;
  cancellationKind?: CancellationKind | null;
  reviewedByPassenger?: boolean;
  reviewedByDriver?: boolean;
  boardingStatus?: PassengerBoardingStatus;
  declineReason?: DeclineReasonCode | null;
  counterProposedSpot?: string | null;
  estimatedDetourMinutes?: number | null;
  createdAt: string;
  updatedAt: string;
}

export type OfferTimeSlot = 'all' | 'morning' | 'midday' | 'evening';

export type OfferSortBy =
  | 'relevance'
  | 'soonest'
  | 'closest'
  | 'rating'
  | 'seats';

export interface OfferSearchFilters {
  departure?: string;
  destination?: string;
  date?: string;
  campus?: string;
  timeSlot?: OfferTimeSlot;
  minSeats?: number;
  sameSchoolOnly?: boolean;
  nonSmoking?: boolean;
  preferences?: string[];
  sortBy?: OfferSortBy;
}

export interface FuelShareEstimate {
  distanceKm: number;
  fuelCostTotalCad: number;
  perPassengerCad: number;
  occupants: number;
  fuelPricePerLiter: number;
  litersPer100Km: number;
}

export interface RouteOption {
  coordinates: [number, number][];
  distanceKm: number;
  durationMinutes: number;
}

export interface PlannedRouteSummary {
  originLabel: string;
  destinationLabel: string;
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  distanceKm: number;
  durationMinutes: number;
  encodedPolyline: string | null;
  coordinates?: [number, number][];
  alternatives?: RouteOption[];
  source: 'routes_api' | 'osrm' | 'estimated';
}

export interface ConversationSummary {
  id: number;
  offerId: number;
  createdAt: string;
  isBlocked: boolean;
  unreadCount?: number;
  booking?: SeatBooking | null;
  offer: {
    id: number;
    departure: string;
    destination: string;
    departureTime: string;
    seats: number;
    status: string;
    authorId: number;
    departureLat?: number | null;
    departureLng?: number | null;
    destinationLat?: number | null;
    destinationLng?: number | null;
  };
  peer: PublicAuthor;
  lastMessage: {
    id: number;
    body: string;
    senderId: number;
    sentAt: string;
    editedAt?: string | null;
    deletedAt?: string | null;
  } | null;
}

export interface BookingSystemMeta {
  event:
    | 'booking_requested'
    | 'booking_accepted'
    | 'booking_declined'
    | 'booking_cancelled'
    | 'ride_completed'
    | 'driver_arrived'
    | 'trip_started'
    | 'trip_delayed'
    | 'passenger_boarded'
    | 'passenger_no_show'
    | 'waitlist_promoted'
    | 'offer_modified'
    | 'series_paused'
    | 'driver_broadcast';
  bookingId: number;
  seatsRequested: number;
  meetingSpotLabel?: string;
  cancellationKind?: CancellationKind | null;
  actorName?: string;
  delayMinutes?: number;
  maskedPlate?: string | null;
  declineReason?: DeclineReasonCode | null;
  broadcastText?: string;
}

export interface ChatMessage {
  id: number;
  conversationId: number;
  senderId: number;
  senderFirstName: string;
  body: string;
  emailNotified: boolean;
  sentAt: string;
  messageType?: 'text' | 'system_booking';
  systemMeta?: BookingSystemMeta | null;
  readAt?: string | null;
  editedAt?: string | null;
  deletedAt?: string | null;
}

export interface BlockedUserItem {
  id: number;
  firstName: string;
  schoolName: string;
}

export interface AdminReportItem {
  id: number;
  targetType: 'offer' | 'message' | 'user';
  targetId: number;
  reason: string;
  details: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt: string;
  reporterFirstName: string;
}

export interface NurturingStep {
  step: number;
  dayOffset: number;
  title: string;
  summary: string;
  status: 'sent' | 'scheduled';
}

export interface CorridorAlertItem {
  id: string;
  origin: string;
  destination: string;
  campus?: string;
  createdAt: string;
}

export interface GroundingMeetingSpotsResult {
  text: string;
  places: Array<{ title: string; uri: string }>;
}

export interface GroundingCampusInfoResult {
  text: string;
  sources: Array<{ title: string; uri: string }>;
}

export type VehicleBodyType =
  | 'compact'
  | 'sedan'
  | 'hatchback'
  | 'suv'
  | 'minivan';

export type VehiclePowertrain = 'gas' | 'hybrid' | 'ev';

export type TrunkCapacity = 'backpacks' | 'medium' | 'large';

export type BookingApprovalMode =
  | 'manual'
  | 'instant_verified'
  | 'instant_regulars';

export type CostShareMode = 'saaq_split' | 'free';

export type TripPhase =
  | 'scheduled'
  | 'boarding'
  | 'in_progress'
  | 'arrived'
  | 'completed';

export type PassengerBoardingStatus =
  | 'waiting'
  | 'arrived'
  | 'onboard'
  | 'no_show';

export type SeriesMutationScope = 'single' | 'following' | 'all';

export type DeclineReasonCode =
  | 'full'
  | 'schedule_mismatch'
  | 'detour_too_far'
  | 'other';

export interface ApprovedMeetingSpot {
  id: string;
  label: string;
  landmarkNote?: string;
  lat?: number | null;
  lng?: number | null;
}

export interface FavoriteCorridor {
  id: string;
  label: string;
  origin: string;
  destination: string;
  originLat?: number | null;
  originLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
}

export interface RideTemplate {
  id: string;
  ownerId: number;
  name: string;
  departure: string;
  destination: string;
  departureLat: number | null;
  departureLng: number | null;
  destinationLat: number | null;
  destinationLng: number | null;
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
  createdAt: string;
}

export interface WaitlistEntry {
  id: string;
  offerId: number;
  passengerId: number;
  passenger: PublicAuthor;
  seatsRequested: number;
  meetingSpotLabel: string;
  status: 'waiting' | 'promoted' | 'expired';
  createdAt: string;
}

export interface DriverFuelLedgerEntry {
  id: string;
  driverId: number;
  offerId: number;
  corridor: string;
  departureIso: string;
  completedAt: string;
  distanceKm: number;
  seatsOffered: number;
  onboardPassengers: number;
  actualOccupants: number;
  powertrain: VehiclePowertrain;
  costShareMode: CostShareMode;
  estimatedOperatingCostCad: number;
  suggestedPerPassengerCad: number;
  saaqCeilingPerPassengerCad: number;
  co2SavedKg: number;
  settledOffApp: boolean;
}

export interface DriverLedgerSummary {
  totalRides: number;
  totalKm: number;
  totalCo2Kg: number;
  avgOccupancyPct: number;
  totalEstimatedCad: number;
  totalSaaqCeilingCad: number;
  settledCount: number;
}

export interface PassengerReview {
  id: string;
  bookingId: number;
  driverId: number;
  passengerId: number;
  passengerName: string;
  rating: number;
  tags: Array<'punctual' | 'respectful' | 'clear_comms'>;
  comment: string;
  corridor: string;
  createdAt: string;
}

export interface RegularRider {
  id: string;
  driverId: number;
  passengerId: number;
  passengerName: string;
  passengerSchool: string;
  ridesTogether: number;
  autoAccept: boolean;
  lastRideAt: string;
  createdAt: string;
}

export interface DriverReadinessItem {
  key: 'email' | 'vehicle' | 'attestation' | 'profile_or_corridor' | 'winter_tires';
  done: boolean;
  weight: number;
}

export interface DriverReadinessReport {
  score: number;
  isWinterSeason: boolean;
  items: DriverReadinessItem[];
  readyToPublish: boolean;
}

export interface DriverDemandSignal {
  matchingAlertsCount: number;
  suggestedSlots: string[];
}

export interface OfflineDriverMutation {
  clientMutationId: string;
  offerId: number;
  kind: 'trip_phase' | 'boarding' | 'broadcast_delay';
  payload: Record<string, unknown>;
  createdAt: string;
  retryCount: number;
  state: 'queued' | 'syncing' | 'conflict' | 'failed';
  conflictMessage?: string;
}

export interface MockEventLogEntry {
  id: string;
  timestamp: string;
  category:
    | 'booking'
    | 'offer'
    | 'auth'
    | 'message'
    | 'system'
    | 'analytics'
    | 'driver';
  action: string;
  detail: string;
}

export type AppView =
  | 'welcome'
  | 'offers'
  | 'planner'
  | 'favorites'
  | 'offer-detail'
  | 'driver-profile'
  | 'publish'
  | 'my-offers'
  | 'driver-live'
  | 'driver-ledger'
  | 'messages'
  | 'profile'
  | 'auth'
  | 'onboarding'
  | 'contact-flow'
  | 'report-flow'
  | 'mobile-app'
  | 'terms'
  | 'privacy';
