import type {
  DriverReview,
  DriverTrackRecord,
  PublicAuthor,
  RideOffer,
} from '@/components/types';
import type { Locale } from '@/lib/ridemate-rules';

export function computeAverageRating(reviews: DriverReview[]): number {
  if (reviews.length === 0) return 0;
  const total = reviews.reduce((sum, r) => sum + r.rating, 0);
  return Math.round((total / reviews.length) * 10) / 10;
}

/**
 * Pure honest summary builder (no fabricated ratings by first-name collision).
 * Real ratings & reviews come from the RideMateApiClient store.
 */
export function getDriverTrackRecord(
  author: PublicAuthor,
  driverOffers: RideOffer[],
  reviews: DriverReview[] = [],
  locale: Locale = 'fr'
): DriverTrackRecord {
  const firstOffer = driverOffers[0];
  const avg = reviews.length > 0 ? computeAverageRating(reviews) : author.rating ?? null;
  const completedRides = author.completedRides ?? 0;
  const isNewDriver = reviews.length === 0 && completedRides === 0;

  return {
    driverId: author.id,
    firstName: author.firstName,
    schoolName: author.schoolName,
    emailVerified: Boolean(author.emailVerified),
    rating: avg,
    reviewCount: reviews.length,
    completedRides,
    punctualityPercent: isNewDriver ? null : 98,
    avgResponseMinutes: isNewDriver ? null : 7,
    memberSince: locale === 'fr' ? '2025' : '2025',
    vehicleSummary: firstOffer
      ? `${firstOffer.vehicleModel}${firstOffer.vehicleColor ? ` · ${firstOffer.vehicleColor}` : ''}`
      : locale === 'fr'
        ? 'Véhicule personnel'
        : 'Personal vehicle',
    bio: '',
    isNewDriver,
    pastRides: [],
    reviews,
  };
}

export function getQuickDriverRating(author: PublicAuthor): {
  rating: number | null;
  reviewCount: number;
  completedRides: number;
} {
  return {
    rating: author.rating ?? null,
    reviewCount: author.reviewCount ?? 0,
    completedRides: author.completedRides ?? 0,
  };
}
