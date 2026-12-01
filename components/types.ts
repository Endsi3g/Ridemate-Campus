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

export interface UserProfile {
  id: number;
  uid: string;
  schoolEmail: string;
  firstName: string;
  schoolId: number | null;
  schoolName: string | null;
  role: 'student' | 'admin';
  authProvider?: 'google' | 'apple' | 'email' | 'pilot';
  avatarUrl?: string | null;
  commuteRole?: 'driver' | 'passenger' | 'both';
  nurturingOptIn?: boolean;
  emailVerified: boolean;
  vehicleModel?: string;
  vehicleColor?: string;
  defaultSeats?: number;
  preferredAmenities?: string[];
  bio?: string;
  memberSince?: string;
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
  description: string;
  vehicleModel: string;
  vehicleColor: string;
  photoUrl: string | null;
  ridePreferences: string[];
  status: OfferStatus;
  createdAt: string;
  author: PublicAuthor;
  recurrenceDays?: WeekdayCode[];
  returnOfferId?: number | null;
  seriesId?: string | null;
  completedAt?: string | null;
  estimatedKm?: number | null;
  pendingRequestsCount?: number;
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
  } | null;
}

export interface BookingSystemMeta {
  event:
    | 'booking_requested'
    | 'booking_accepted'
    | 'booking_declined'
    | 'booking_cancelled'
    | 'ride_completed';
  bookingId: number;
  seatsRequested: number;
  meetingSpotLabel?: string;
  cancellationKind?: CancellationKind | null;
  actorName?: string;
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
}

export interface BlockedUserItem {
  id: number;
  firstName: string;
  schoolName: string;
}

export interface AdminReportItem {
  id: number;
  targetType: 'offer' | 'message';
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

export interface MockEventLogEntry {
  id: string;
  timestamp: string;
  category: 'booking' | 'offer' | 'auth' | 'message' | 'system' | 'analytics';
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
  | 'messages'
  | 'profile'
  | 'auth'
  | 'onboarding'
  | 'contact-flow'
  | 'report-flow'
  | 'mobile-app'
  | 'terms'
  | 'privacy';
