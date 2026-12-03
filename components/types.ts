import type { OfferStatus } from '../lib/ridemate-rules';

export type ThemeMode = 'light' | 'dark';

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
  showSchoolOnProfile?: boolean;
  allowDirectMessages?: boolean;
  sameSchoolOnly?: boolean;
  hideAvatarPublicly?: boolean;
  emailVerified: boolean;
  vehicleModel?: string;
  vehicleColor?: string;
  defaultSeats?: number;
  preferredAmenities?: string[];
  bio?: string;
}

export interface PublicAuthor {
  id: number;
  firstName: string;
  schoolName: string;
  emailVerified?: boolean;
  rating?: number;
  reviewCount?: number;
  completedRides?: number;
}

export interface DriverReview {
  id: string;
  driverId: number;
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
  rating: number;
  reviewCount: number;
  completedRides: number;
  punctualityPercent: number;
  avgResponseMinutes: number;
  memberSince: string;
  vehicleSummary: string;
  bio: string;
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
  offer: {
    id: number;
    departure: string;
    destination: string;
    departureTime: string;
    seats: number;
    status: string;
    authorId: number;
  };
  peer: PublicAuthor;
  lastMessage: {
    id: number;
    body: string;
    senderId: number;
    sentAt: string;
  } | null;
}

export interface ChatMessage {
  id: number;
  conversationId: number;
  senderId: number;
  senderFirstName: string;
  body: string;
  emailNotified: boolean;
  sentAt: string;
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
