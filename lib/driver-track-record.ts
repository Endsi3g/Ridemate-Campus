import type { Locale } from './ridemate-rules';
import type {
  DriverPastRide,
  DriverReview,
  DriverTrackRecord,
  PublicAuthor,
  RideOffer,
} from '../components/types';

interface DriverSeedProfile {
  completedRides: number;
  punctualityPercent: number;
  avgResponseMinutes: number;
  memberSinceFr: string;
  memberSinceEn: string;
  vehicleSummary: string;
  bioFr: string;
  bioEn: string;
  pastRides: DriverPastRide[];
  reviews: Array<Omit<DriverReview, 'driverId'>>;
}

const DRIVER_SEEDS_BY_NAME: Record<string, DriverSeedProfile> = {
  camille: {
    completedRides: 28,
    punctualityPercent: 99,
    avgResponseMinutes: 5,
    memberSinceFr: 'Septembre 2024',
    memberSinceEn: 'September 2024',
    vehicleSummary: 'Honda Civic 2022 · Gris métallisé',
    bioFr:
      'Étudiante en pharmacie à l’UdeM. Je fais la navette Longueuil ↔ campus 4 matins par semaine, conduite douce et départ toujours ponctuel.',
    bioEn:
      'Pharmacy student at UdeM. Driving Longueuil ↔ campus 4 mornings a week — smooth driving and always right on schedule.',
    pastRides: [
      {
        id: 'camille-p1',
        departure: 'Métro Longueuil–Université-de-Sherbrooke',
        destination: 'Pavillon Roger-Gaudry — UdeM',
        dateLabel: 'Il y a 2 jours',
        seatsShared: 3,
        vehicleModel: 'Honda Civic 2022',
      },
      {
        id: 'camille-p2',
        departure: 'Pavillon Roger-Gaudry — UdeM',
        destination: 'Métro Longueuil–Université-de-Sherbrooke',
        dateLabel: 'Il y a 4 jours',
        seatsShared: 2,
        vehicleModel: 'Honda Civic 2022',
      },
      {
        id: 'camille-p3',
        departure: 'Métro Longueuil–Université-de-Sherbrooke',
        destination: 'Pavillon Jean-Coutu — UdeM',
        dateLabel: 'La semaine dernière',
        seatsShared: 3,
        vehicleModel: 'Honda Civic 2022',
      },
    ],
    reviews: [
      {
        id: 'rev-cam-1',
        reviewerName: 'Yasmine K.',
        reviewerSchool: 'Université de Montréal',
        rating: 5,
        comment:
          'Super ponctuelle devant le métro Longueuil, voiture impeccable et trajet très agréable avant mon cours de 8 h 30.',
        corridor: 'Métro Longueuil → Roger-Gaudry',
        createdAt: 'Il y a 3 jours',
      },
      {
        id: 'rev-cam-2',
        reviewerName: 'Étienne M.',
        reviewerSchool: 'HEC Montréal',
        rating: 5,
        comment:
          'Communication rapide par message et partage d’essence transparent. Je recommande à 100 % !',
        corridor: 'Métro Longueuil → UdeM',
        createdAt: 'Il y a 1 semaine',
      },
      {
        id: 'rev-cam-3',
        reviewerName: 'Chloé D.',
        reviewerSchool: 'Polytechnique Montréal',
        rating: 4.8,
        comment:
          'Conduite très sécuritaire sur le pont Jacques-Cartier même sous la pluie.',
        corridor: 'Longueuil → Campus Mont-Royal',
        createdAt: 'Il y a 2 semaines',
      },
    ],
  },
  malik: {
    completedRides: 19,
    punctualityPercent: 97,
    avgResponseMinutes: 8,
    memberSinceFr: 'Janvier 2025',
    memberSinceEn: 'January 2025',
    vehicleSummary: 'Mazda 3 2021 · Noir',
    bioFr:
      'Génie logiciel à Polytechnique Montréal. Départs réguliers de Laval (Montmorency) via l’autoroute 15, espace dans le coffre pour vos sacs.',
    bioEn:
      'Software Engineering at Polytechnique Montréal. Regular departures from Laval (Montmorency) via Highway 15 with trunk space for backpacks.',
    pastRides: [
      {
        id: 'malik-p1',
        departure: 'Station Montmorency — Laval',
        destination: 'Pavillon Principal — Polytechnique',
        dateLabel: 'Il y a 1 jour',
        seatsShared: 2,
        vehicleModel: 'Mazda 3 2021',
      },
      {
        id: 'malik-p2',
        departure: 'Pavillon Principal — Polytechnique',
        destination: 'Station Montmorency — Laval',
        dateLabel: 'Il y a 5 jours',
        seatsShared: 2,
        vehicleModel: 'Mazda 3 2021',
      },
    ],
    reviews: [
      {
        id: 'rev-mal-1',
        reviewerName: 'Olivier P.',
        reviewerSchool: 'Polytechnique Montréal',
        rating: 5,
        comment:
          'Meilleur covoiturage depuis Laval : on évite 25 minutes d’autobus et Malik prévient toujours 10 min avant le départ.',
        corridor: 'Montmorency → Polytechnique',
        createdAt: 'Il y a 4 jours',
      },
      {
        id: 'rev-mal-2',
        reviewerName: 'Nadia B.',
        reviewerSchool: 'Université de Montréal',
        rating: 4.7,
        comment:
          'Trajet efficace, ambiance calme et musique légère.',
        corridor: 'Laval → Édouard-Montpetit',
        createdAt: 'Il y a 2 semaines',
      },
    ],
  },
  sophie: {
    completedRides: 22,
    punctualityPercent: 98,
    avgResponseMinutes: 6,
    memberSinceFr: 'Octobre 2024',
    memberSinceEn: 'October 2024',
    vehicleSummary: 'Toyota Corolla 2023 · Blanc perle',
    bioFr:
      'Maîtrise en finance à HEC Montréal. Trajets quotidiens depuis le stationnement incitatif de Brossard (DIX30) vers Côte-Sainte-Catherine.',
    bioEn:
      'MSc Finance at HEC Montréal. Daily commutes from Brossard REM (DIX30) park-and-ride to Côte-Sainte-Catherine.',
    pastRides: [
      {
        id: 'sophie-p1',
        departure: 'Station REM Brossard — Quartier DIX30',
        destination: 'Édifice Côte-Sainte-Catherine — HEC',
        dateLabel: 'Il y a 2 jours',
        seatsShared: 3,
        vehicleModel: 'Toyota Corolla 2023',
      },
      {
        id: 'sophie-p2',
        departure: 'Édifice Côte-Sainte-Catherine — HEC',
        destination: 'Station REM Brossard — Quartier DIX30',
        dateLabel: 'Il y a 6 jours',
        seatsShared: 4,
        vehicleModel: 'Toyota Corolla 2023',
      },
    ],
    reviews: [
      {
        id: 'rev-sop-1',
        reviewerName: 'Marc-Antoine L.',
        reviewerSchool: 'HEC Montréal',
        rating: 5,
        comment:
          'Voiture super propre et trajet ultra fluide par le pont Samuel-De Champlain.',
        corridor: 'Brossard DIX30 → HEC Montréal',
        createdAt: 'Il y a 5 jours',
      },
      {
        id: 'rev-sop-2',
        reviewerName: 'Inès R.',
        reviewerSchool: 'Université de Montréal',
        rating: 5,
        comment:
          'Sophie m’a déposée juste devant la passerelle de HEC, super gentille !',
        corridor: 'Brossard → Côte-Sainte-Catherine',
        createdAt: 'Il y a 3 semaines',
      },
    ],
  },
  thomas: {
    completedRides: 15,
    punctualityPercent: 96,
    avgResponseMinutes: 9,
    memberSinceFr: 'Février 2025',
    memberSinceEn: 'February 2025',
    vehicleSummary: 'Subaru Crosstrek 2022 · Bleu horizon',
    bioFr:
      'Étudiant à l’UdeM habitué aux départs de la Rive-Sud et du centre-ville. Toujours équipé de pneus d’hiver et de câbles USB pour les passagers.',
    bioEn:
      'UdeM student commuting regularly between South Shore and Midtown. Winter-ready car with USB chargers for passengers.',
    pastRides: [
      {
        id: 'thomas-p1',
        departure: 'Stationnement incitatif Saint-Bruno',
        destination: 'Pavillon Roger-Gaudry — UdeM',
        dateLabel: 'Il y a 3 jours',
        seatsShared: 3,
        vehicleModel: 'Subaru Crosstrek 2022',
      },
    ],
    reviews: [
      {
        id: 'rev-tho-1',
        reviewerName: 'Gabriel S.',
        reviewerSchool: 'Université de Montréal',
        rating: 4.9,
        comment:
          'Très fiable, conduite calme et excellente communication.',
        corridor: 'Saint-Bruno → UdeM',
        createdAt: 'Il y a 1 semaine',
      },
    ],
  },
};

export function computeAverageRating(ratings: number[]): number {
  if (ratings.length === 0) return 5.0;
  const sum = ratings.reduce((acc, n) => acc + Math.max(1, Math.min(5, n)), 0);
  return Math.round((sum / ratings.length) * 10) / 10;
}

export function getDriverTrackRecord(
  author: PublicAuthor,
  allOffers: RideOffer[],
  locale: Locale,
  customReviews: DriverReview[] = []
): DriverTrackRecord {
  const key = author.firstName.trim().toLowerCase();
  const seed = DRIVER_SEEDS_BY_NAME[key];

  const driverOffers = allOffers.filter((o) => o.authorId === author.id);
  const matchingCustom = customReviews.filter((r) => r.driverId === author.id);

  const seedReviews: DriverReview[] = seed
    ? seed.reviews.map((r) => ({ ...r, driverId: author.id }))
    : [
        {
          id: `rev-default-${author.id}`,
          driverId: author.id,
          reviewerName: 'Alex T.',
          reviewerSchool: author.schoolName || 'Université de Montréal',
          rating: 4.9,
          comment:
            locale === 'fr'
              ? 'Départ ponctuel et trajet très agréable vers le campus.'
              : 'Punctual departure and super comfortable ride to campus.',
          corridor:
            driverOffers[0]
              ? `${driverOffers[0].departure} → ${driverOffers[0].destination}`
              : 'Grand Montréal → Campus',
          createdAt: locale === 'fr' ? 'Récemment' : 'Recently',
        },
      ];

  const allReviews = [...matchingCustom, ...seedReviews];
  const avgRating = computeAverageRating(allReviews.map((r) => r.rating));

  const vehicleFromOffer = driverOffers[0]?.vehicleModel
    ? `${driverOffers[0].vehicleModel}${
        driverOffers[0].vehicleColor ? ` · ${driverOffers[0].vehicleColor}` : ''
      }`
    : null;

  return {
    driverId: author.id,
    firstName: author.firstName,
    schoolName: author.schoolName || 'Campus Québec',
    emailVerified: Boolean(author.emailVerified ?? true),
    rating: avgRating,
    reviewCount: allReviews.length,
    completedRides:
      (seed?.completedRides ?? Math.max(4, driverOffers.length * 3 + 5)) +
      matchingCustom.length,
    punctualityPercent: seed?.punctualityPercent ?? 97,
    avgResponseMinutes: seed?.avgResponseMinutes ?? 7,
    memberSince: seed
      ? locale === 'fr'
        ? seed.memberSinceFr
        : seed.memberSinceEn
      : locale === 'fr'
        ? 'Hiver 2025'
        : 'Winter 2025',
    vehicleSummary:
      vehicleFromOffer ||
      seed?.vehicleSummary ||
      (locale === 'fr' ? 'Véhicule vérifié par le campus' : 'Campus-verified car'),
    bio: seed
      ? locale === 'fr'
        ? seed.bioFr
        : seed.bioEn
      : locale === 'fr'
        ? `Étudiant conducteur vérifié à ${author.schoolName}. Partage de frais transparent entre étudiants du campus.`
        : `Verified student driver at ${author.schoolName}. Transparent campus fuel sharing.`,
    pastRides: seed?.pastRides ?? [
      {
        id: `past-${author.id}-1`,
        departure: driverOffers[0]?.departure || 'Métro Longueuil',
        destination: driverOffers[0]?.destination || author.schoolName,
        dateLabel: locale === 'fr' ? 'La semaine dernière' : 'Last week',
        seatsShared: 2,
        vehicleModel: driverOffers[0]?.vehicleModel || 'Berline compacte',
      },
    ],
    reviews: allReviews,
  };
}

export function getQuickDriverRating(
  author: PublicAuthor,
  customReviews: DriverReview[] = []
): { rating: number; reviewCount: number; completedRides: number } {
  const key = author.firstName.trim().toLowerCase();
  const seed = DRIVER_SEEDS_BY_NAME[key];
  const matchingCustom = customReviews.filter((r) => r.driverId === author.id);

  const baseRatings = seed ? seed.reviews.map((r) => r.rating) : [4.9];
  const allRatings = [...matchingCustom.map((r) => r.rating), ...baseRatings];
  return {
    rating: computeAverageRating(allRatings),
    reviewCount: allRatings.length,
    completedRides: (seed?.completedRides ?? 8) + matchingCustom.length,
  };
}
