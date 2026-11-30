import type {
  AdminReportItem,
  ChatMessage,
  DriverReview,
  PlannedRouteSummary,
  RouteOption,
  SchoolItem,
  SeatBooking,
  UserProfile,
} from '@/components/types';
import {
  calibrateCampusDrivingMinutes,
  computeHaversineKm,
  estimateDrivingMinutes,
  type OfferStatus,
  type WeekdayCode,
} from '@/lib/ridemate-rules';

export interface StoredMockUser extends UserProfile {
  deletedAt?: string | null;
  verificationCode?: string | null;
  verificationExpiresAt?: string | null;
}

export interface StoredMockOffer {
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
  recurrenceDays?: WeekdayCode[];
  returnOfferId?: number | null;
  seriesId?: string | null;
  completedAt?: string | null;
  estimatedKm?: number | null;
  seedOffsetDays?: number;
  seedHour?: number;
  seedMinute?: number;
}

export interface StoredMockConversation {
  id: number;
  offerId: number;
  initiatorId: number;
  createdAt: string;
  unreadByUserIds: number[];
}

export function futureAt(daysAhead: number, hour: number, minute: number): string {
  const now = new Date();
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysAhead,
    hour,
    minute,
    0,
    0
  );
  return target.toISOString();
}

export function pastAt(daysAgo: number, hour: number, minute: number): string {
  const now = new Date();
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysAgo,
    hour,
    minute,
    0,
    0
  );
  return target.toISOString();
}

export const SEED_SCHOOLS: SchoolItem[] = [
  {
    id: 1,
    name: 'Université de Montréal',
    emailDomains: 'umontreal.ca,ridemate.campus',
    campusLocation: 'Pavillon Roger-Gaudry — 2900 boul. Édouard-Montpetit, Montréal',
    lat: 45.5017,
    lng: -73.6157,
    verifiedByGoogle: true,
    institutionType: 'university',
  },
  {
    id: 2,
    name: 'Polytechnique Montréal',
    emailDomains: 'polymtl.ca',
    campusLocation: 'Pavillon Principal — 2500 chemin de Polytechnique, Montréal',
    lat: 45.5048,
    lng: -73.6132,
    verifiedByGoogle: true,
    institutionType: 'university',
  },
  {
    id: 3,
    name: 'HEC Montréal',
    emailDomains: 'hec.ca',
    campusLocation: '3000 chemin de la Côte-Sainte-Catherine, Montréal',
    lat: 45.5032,
    lng: -73.6203,
    verifiedByGoogle: true,
    institutionType: 'university',
  },
  {
    id: 4,
    name: 'Université Concordia',
    emailDomains: 'concordia.ca',
    campusLocation: 'Hall Building — 1455 boul. de Maisonneuve O., Montréal',
    lat: 45.4972,
    lng: -73.5789,
    verifiedByGoogle: true,
    institutionType: 'university',
  },
  {
    id: 5,
    name: 'Université McGill',
    emailDomains: 'mcgill.ca,mail.mcgill.ca',
    campusLocation: '845 rue Sherbrooke Ouest, Montréal',
    lat: 45.5048,
    lng: -73.5772,
    verifiedByGoogle: true,
    institutionType: 'university',
  },
  {
    id: 6,
    name: 'UQAM',
    emailDomains: 'uqam.ca,courrier.uqam.ca',
    campusLocation: 'Pavillon Judith-Jasmin — 405 rue Sainte-Catherine E., Montréal',
    lat: 45.5137,
    lng: -73.5612,
    verifiedByGoogle: true,
    institutionType: 'university',
  },
  {
    id: 7,
    name: 'ÉTS — École de technologie supérieure',
    emailDomains: 'etsmtl.net,etsmtl.ca',
    campusLocation: '1100 rue Notre-Dame Ouest, Montréal',
    lat: 45.4946,
    lng: -73.5625,
    verifiedByGoogle: true,
    institutionType: 'university',
  },
  {
    id: 8,
    name: 'Université Laval',
    emailDomains: 'ulaval.ca',
    campusLocation: '2325 rue de l’Université, Québec',
    lat: 46.7793,
    lng: -71.2704,
    verifiedByGoogle: true,
    institutionType: 'university',
  },
  {
    id: 9,
    name: 'Université de Sherbrooke',
    emailDomains: 'usherbrooke.ca',
    campusLocation: '2500 boul. de l’Université, Sherbrooke',
    lat: 45.3792,
    lng: -71.9293,
    verifiedByGoogle: true,
    institutionType: 'university',
  },
  {
    id: 10,
    name: 'UQTR — Université du Québec à Trois-Rivières',
    emailDomains: 'uqtr.ca',
    campusLocation: '3351 boul. des Forges, Trois-Rivières',
    lat: 46.3474,
    lng: -72.5784,
    verifiedByGoogle: true,
    institutionType: 'university',
  },
  {
    id: 11,
    name: 'Cégep de Saint-Laurent',
    emailDomains: 'cegepsl.qc.ca',
    campusLocation: '625 avenue Sainte-Croix, Saint-Laurent',
    lat: 45.5142,
    lng: -73.6754,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 12,
    name: 'Collège Dawson',
    emailDomains: 'dawsoncollege.qc.ca',
    campusLocation: '3040 rue Sherbrooke Ouest, Montréal',
    lat: 45.4896,
    lng: -73.5872,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 13,
    name: 'Collège Ahuntsic',
    emailDomains: 'collegeahuntsic.qc.ca',
    campusLocation: '9155 rue Saint-Hubert, Montréal',
    lat: 45.5514,
    lng: -73.6403,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 14,
    name: 'Collège de Maisonneuve',
    emailDomains: 'cmaisonneuve.qc.ca',
    campusLocation: '3800 rue Sherbrooke Est, Montréal',
    lat: 45.5508,
    lng: -73.5535,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 15,
    name: 'Cégep du Vieux Montréal',
    emailDomains: 'cvm.qc.ca',
    campusLocation: '255 rue Ontario Est, Montréal',
    lat: 45.5149,
    lng: -73.5666,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 16,
    name: 'Collège Montmorency',
    emailDomains: 'cmontmorency.qc.ca',
    campusLocation: '475 boul. de l’Avenir, Laval',
    lat: 45.5579,
    lng: -73.7192,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 17,
    name: 'Cégep Vanier',
    emailDomains: 'vaniercollege.qc.ca',
    campusLocation: '821 avenue Sainte-Croix, Saint-Laurent',
    lat: 45.5145,
    lng: -73.6759,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 18,
    name: 'Collège John Abbott',
    emailDomains: 'johnabbott.qc.ca',
    campusLocation: '21275 rue Lakeshore, Sainte-Anne-de-Bellevue',
    lat: 45.4057,
    lng: -73.9416,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 19,
    name: 'Cégep Édouard-Montpetit',
    emailDomains: 'cegepmontpetit.ca',
    campusLocation: '945 chemin de Chambly, Longueuil',
    lat: 45.5356,
    lng: -73.4954,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 20,
    name: 'Collège Lionel-Groulx',
    emailDomains: 'clg.qc.ca',
    campusLocation: '100 rue Duquet, Sainte-Thérèse',
    lat: 45.6427,
    lng: -73.8424,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 21,
    name: 'Cégep Garneau',
    emailDomains: 'cegepgarneau.ca',
    campusLocation: '1660 boul. de l’Entente, Québec',
    lat: 46.7931,
    lng: -71.2624,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 22,
    name: 'Cégep de Sainte-Foy',
    emailDomains: 'csfoy.ca',
    campusLocation: '2410 chemin Sainte-Foy, Québec',
    lat: 46.7867,
    lng: -71.2869,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 23,
    name: 'Champlain College Saint-Lambert',
    emailDomains: 'champlaincollege.qc.ca',
    campusLocation: '900 Riverside Drive, Saint-Lambert',
    lat: 45.4981,
    lng: -73.5169,
    verifiedByGoogle: true,
    institutionType: 'cegep',
  },
  {
    id: 24,
    name: 'Centre de formation professionnelle de Montréal',
    emailDomains: 'cssdm.gouv.qc.ca',
    campusLocation: '5205 rue Parthenais, Montréal',
    lat: 45.5396,
    lng: -73.5747,
    verifiedByGoogle: true,
    institutionType: 'training_center',
  },
];

export const SEED_USERS: StoredMockUser[] = [
  {
    id: 101,
    uid: 'pilot-student-alex',
    schoolEmail: 'alex.roy@umontreal.ca',
    firstName: 'Alex',
    schoolId: 1,
    schoolName: 'Université de Montréal',
    role: 'student',
    authProvider: 'pilot',
    commuteRole: 'both',
    nurturingOptIn: true,
    emailVerified: true,
    vehicleModel: 'Honda Fit 2020',
    vehicleColor: 'Bleu ardoise',
    defaultSeats: 3,
    preferredAmenities: ['non_fumeur', 'bagages', 'ponctuel'],
    bio: 'Étudiant en informatique à l’UdeM. Trajets Rive-Sud ↔ campus du lundi au jeudi.',
    memberSince: 'Sept 2025',
  },
  {
    id: 102,
    uid: 'pilot-driver-camille',
    schoolEmail: 'camille.tremblay@umontreal.ca',
    firstName: 'Camille',
    schoolId: 1,
    schoolName: 'Université de Montréal',
    role: 'student',
    authProvider: 'email',
    commuteRole: 'driver',
    nurturingOptIn: true,
    emailVerified: true,
    vehicleModel: 'Honda Civic 2022',
    vehicleColor: 'Gris métallisé',
    defaultSeats: 3,
    preferredAmenities: ['non_fumeur', 'bagages', 'musique_calme'],
    bio: 'Étudiante à la maîtrise en pharmacie. Départs réguliers depuis Longueuil et Saint-Bruno.',
    memberSince: 'Sept 2024',
  },
  {
    id: 103,
    uid: 'pilot-driver-malik',
    schoolEmail: 'malik.benali@polymtl.ca',
    firstName: 'Malik',
    schoolId: 2,
    schoolName: 'Polytechnique Montréal',
    role: 'student',
    authProvider: 'email',
    commuteRole: 'driver',
    nurturingOptIn: true,
    emailVerified: true,
    vehicleModel: 'Mazda 3 2021',
    vehicleColor: 'Noir',
    defaultSeats: 2,
    preferredAmenities: ['non_fumeur', 'ponctuel'],
    bio: 'Génie électrique à Polytechnique. Trajet direct Laval (Montmorency) ↔ campus chaque matin.',
    memberSince: 'Jan 2025',
  },
  {
    id: 104,
    uid: 'pilot-driver-sophie',
    schoolEmail: 'sophie.gagne@hec.ca',
    firstName: 'Sophie',
    schoolId: 3,
    schoolName: 'HEC Montréal',
    role: 'student',
    authProvider: 'email',
    commuteRole: 'driver',
    nurturingOptIn: true,
    emailVerified: true,
    vehicleModel: 'Toyota Corolla Hybride 2023',
    vehicleColor: 'Blanc perle',
    defaultSeats: 4,
    preferredAmenities: ['non_fumeur', 'bagages', 'detour_flexible'],
    bio: 'B.A.A. à HEC Montréal. Voiture hybride spacieuse au départ du REM Brossard.',
    memberSince: 'Sept 2024',
  },
  {
    id: 105,
    uid: 'pilot-driver-thomas',
    schoolEmail: 'thomas.lavoie@umontreal.ca',
    firstName: 'Thomas',
    schoolId: 1,
    schoolName: 'Université de Montréal',
    role: 'student',
    authProvider: 'email',
    commuteRole: 'driver',
    nurturingOptIn: true,
    emailVerified: true,
    vehicleModel: 'Subaru Crosstrek 2022',
    vehicleColor: 'Bleu nuit',
    defaultSeats: 3,
    preferredAmenities: ['non_fumeur', 'musique_calme'],
    bio: 'Doctorat en chimie. Pneus d’hiver, conduite calme sur l’axe Rive-Nord ↔ UdeM.',
    memberSince: 'Oct 2024',
  },
  {
    id: 106,
    uid: 'pilot-passenger-nadia',
    schoolEmail: 'nadia.ouellet@concordia.ca',
    firstName: 'Nadia',
    schoolId: 4,
    schoolName: 'Université Concordia',
    role: 'student',
    authProvider: 'google',
    commuteRole: 'passenger',
    nurturingOptIn: true,
    emailVerified: true,
    bio: 'Étudiante en design à Concordia. Toujours ponctuelle aux stations STM et REM.',
    memberSince: 'Jan 2026',
  },
  {
    id: 107,
    uid: 'pilot-driver-lea',
    schoolEmail: 'lea.bouchard@ulaval.ca',
    firstName: 'Léa',
    schoolId: 8,
    schoolName: 'Université Laval',
    role: 'student',
    authProvider: 'email',
    commuteRole: 'driver',
    nurturingOptIn: true,
    emailVerified: true,
    vehicleModel: 'Volkswagen Golf 2021',
    vehicleColor: 'Bleu profond',
    defaultSeats: 3,
    preferredAmenities: ['non_fumeur', 'bagages', 'ponctuel'],
    bio: 'Étudiante en droit à l’ULaval. Covoiturage Lévis et Sainte-Foy ↔ campus.',
    memberSince: 'Sept 2025',
  },
  {
    id: 108,
    uid: 'pilot-driver-gabriel',
    schoolEmail: 'gabriel.cote@etsmtl.net',
    firstName: 'Gabriel',
    schoolId: 7,
    schoolName: 'ÉTS — École de technologie supérieure',
    role: 'student',
    authProvider: 'email',
    commuteRole: 'driver',
    nurturingOptIn: true,
    emailVerified: true,
    vehicleModel: 'Hyundai Elantra 2022',
    vehicleColor: 'Argent',
    defaultSeats: 3,
    preferredAmenities: ['non_fumeur', 'detour_flexible'],
    bio: 'Génie logiciel à l’ÉTS. Aller-retour Brossard / Pointe-Claire ↔ Griffintown.',
    memberSince: 'Nov 2025',
  },
  {
    id: 109,
    uid: 'pilot-admin-moderation',
    schoolEmail: 'admin@ridemate.campus',
    firstName: 'Équipe Modération',
    schoolId: 1,
    schoolName: 'Université de Montréal',
    role: 'admin',
    authProvider: 'email',
    commuteRole: 'both',
    nurturingOptIn: false,
    emailVerified: true,
    bio: 'Équipe sécurité et modération communautaire RideMate Campus.',
    memberSince: 'Sept 2024',
  },
  {
    id: 110,
    uid: 'pilot-driver-maya',
    schoolEmail: 'maya.chen@mcgill.ca',
    firstName: 'Maya',
    schoolId: 5,
    schoolName: 'Université McGill',
    role: 'student',
    authProvider: 'email',
    commuteRole: 'driver',
    nurturingOptIn: true,
    emailVerified: true,
    vehicleModel: 'Nissan Sentra 2021',
    vehicleColor: 'Blanc',
    defaultSeats: 3,
    preferredAmenities: ['non_fumeur', 'musique_calme'],
    bio: 'Biochemistry student at McGill. Just joined RideMate for West Island ↔ downtown rides.',
    memberSince: 'Nov 2026',
  },
];

export function buildSeedOffers(): StoredMockOffer[] {
  return [
    {
      id: 1,
      authorId: 102,
      departure: 'Métro Longueuil–Université-de-Sherbrooke',
      destination: 'Pavillon Roger-Gaudry — Université de Montréal',
      departureLat: 45.5252,
      departureLng: -73.5219,
      destinationLat: 45.5017,
      destinationLng: -73.6157,
      departureTime: futureAt(1, 7, 45),
      seats: 3,
      description:
        'Rendez-vous devant le dépose-minute de la sortie principale du métro Longueuil. Espace pour sacs à dos dans le coffre.',
      vehicleModel: 'Honda Civic 2022',
      vehicleColor: 'Gris métallisé',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'bagages', 'musique_calme'],
      status: 'open',
      createdAt: pastAt(2, 18, 10),
      recurrenceDays: ['mon', 'wed', 'fri'],
      returnOfferId: 11,
      seriesId: 'series-camille-udem',
      estimatedKm: 14.7,
      seedOffsetDays: 1,
      seedHour: 7,
      seedMinute: 45,
    },
    {
      id: 2,
      authorId: 103,
      departure: 'Station Montmorency — Laval',
      destination: 'Pavillon Principal — Polytechnique Montréal',
      departureLat: 45.5586,
      departureLng: -73.7219,
      destinationLat: 45.5048,
      destinationLng: -73.6132,
      departureTime: futureAt(1, 8, 15),
      seats: 2,
      description:
        'Trajet direct par l’autoroute 15 et le boulevard Édouard-Montpetit. Arrivée vers 8 h 50 avant les cours de 9 h.',
      vehicleModel: 'Mazda 3 2021',
      vehicleColor: 'Noir',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'ponctuel'],
      status: 'open',
      createdAt: pastAt(2, 14, 20),
      recurrenceDays: ['mon', 'tue', 'thu'],
      estimatedKm: 16.4,
      seedOffsetDays: 1,
      seedHour: 8,
      seedMinute: 15,
    },
    {
      id: 3,
      authorId: 104,
      departure: 'Station REM Brossard — Quartier DIX30',
      destination: 'Édifice Côte-Sainte-Catherine — HEC Montréal',
      departureLat: 45.4422,
      departureLng: -73.4437,
      destinationLat: 45.5032,
      destinationLng: -73.6203,
      departureTime: futureAt(1, 8, 0),
      seats: 3,
      description:
        'Départ du stationnement incitatif près du terminus Brossard. Voiture hybride confortable, retour possible à 17 h 15.',
      vehicleModel: 'Toyota Corolla Hybride 2023',
      vehicleColor: 'Blanc perle',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'bagages', 'detour_flexible'],
      status: 'open',
      createdAt: pastAt(3, 11, 5),
      estimatedKm: 21.8,
      seedOffsetDays: 1,
      seedHour: 8,
      seedMinute: 0,
    },
    {
      id: 4,
      authorId: 105,
      departure: 'Pavillon Roger-Gaudry — Université de Montréal',
      destination: 'Gare Sainte-Thérèse — Rive-Nord',
      departureLat: 45.5017,
      departureLng: -73.6157,
      destinationLat: 45.6401,
      destinationLng: -73.8355,
      departureTime: futureAt(1, 16, 45),
      seats: 2,
      description:
        'Départ du dépose-minute devant le pavillon Roger-Gaudry après le laboratoire. Musique calme, conduite prudente.',
      vehicleModel: 'Subaru Crosstrek 2022',
      vehicleColor: 'Bleu nuit',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'musique_calme'],
      status: 'open',
      createdAt: pastAt(1, 20, 0),
      estimatedKm: 29.5,
      seedOffsetDays: 1,
      seedHour: 16,
      seedMinute: 45,
    },
    {
      id: 5,
      authorId: 102,
      departure: 'Gare de banlieue Saint-Bruno / Promenades',
      destination: 'Campus MIL — Université de Montréal',
      departureLat: 45.5313,
      departureLng: -73.3526,
      destinationLat: 45.5227,
      destinationLng: -73.6194,
      departureTime: futureAt(2, 9, 10),
      seats: 3,
      description:
        'Je passe par la 116 puis le pont Jacques-Cartier. Parfait pour les cours de 10 h au Campus MIL.',
      vehicleModel: 'Honda Civic 2022',
      vehicleColor: 'Gris métallisé',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'bagages'],
      status: 'open',
      createdAt: pastAt(1, 19, 30),
      estimatedKm: 26.2,
      seedOffsetDays: 2,
      seedHour: 9,
      seedMinute: 10,
    },
    {
      id: 6,
      authorId: 108,
      departure: 'Station REM Brossard — Quartier DIX30',
      destination: 'Pavillon A — ÉTS Montréal',
      departureLat: 45.4422,
      departureLng: -73.4437,
      destinationLat: 45.4946,
      destinationLng: -73.5625,
      departureTime: futureAt(1, 7, 50),
      seats: 3,
      description:
        'Traversée par le pont Samuel-De Champlain jusqu’à Griffintown. Dépose devant le Pavillon A sur Notre-Dame.',
      vehicleModel: 'Hyundai Elantra 2022',
      vehicleColor: 'Argent',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'ponctuel', 'detour_flexible'],
      status: 'open',
      createdAt: pastAt(1, 12, 15),
      recurrenceDays: ['mon', 'tue', 'wed', 'thu'],
      estimatedKm: 15.1,
      seedOffsetDays: 1,
      seedHour: 7,
      seedMinute: 50,
    },
    {
      id: 7,
      authorId: 110,
      departure: 'Terminus Fairview Pointe-Claire — Ouest-de-l’Île',
      destination: 'Portail Roddick — Université McGill',
      departureLat: 45.4658,
      departureLng: -73.8313,
      destinationLat: 45.5048,
      destinationLng: -73.5772,
      departureTime: futureAt(2, 8, 20),
      seats: 3,
      description:
        'Highway 40 East to downtown McGill Roddick Gates. Quick stop possible near Concordia SGW if requested.',
      vehicleModel: 'Nissan Sentra 2021',
      vehicleColor: 'Blanc',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'musique_calme', 'detour_flexible'],
      status: 'open',
      createdAt: pastAt(1, 10, 0),
      estimatedKm: 24.4,
      seedOffsetDays: 2,
      seedHour: 8,
      seedMinute: 20,
    },
    {
      id: 8,
      authorId: 103,
      departure: 'Station Montmorency — Laval',
      destination: 'Hall Building — Université Concordia',
      departureLat: 45.5586,
      departureLng: -73.7219,
      destinationLat: 45.4972,
      destinationLng: -73.5789,
      departureTime: futureAt(2, 12, 15),
      seats: 2,
      description:
        'Départ du midi pour les cours de 13 h 15 à Concordia SGW. Rendez-vous près de l’entrée nord Montmorency.',
      vehicleModel: 'Mazda 3 2021',
      vehicleColor: 'Noir',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'ponctuel'],
      status: 'open',
      createdAt: pastAt(1, 16, 40),
      estimatedKm: 18.6,
      seedOffsetDays: 2,
      seedHour: 12,
      seedMinute: 15,
    },
    {
      id: 9,
      authorId: 107,
      departure: 'Terminus Desjardins / Lévis — Rive-Sud Québec',
      destination: 'Pavillon Alphonse-Desjardins — Université Laval',
      departureLat: 46.8032,
      departureLng: -71.1779,
      destinationLat: 46.7793,
      destinationLng: -71.2704,
      departureTime: futureAt(1, 7, 40),
      seats: 3,
      description:
        'Départ près du terminus de Lévis, passage par le pont Pierre-Laporte jusqu’au pavillon Desjardins.',
      vehicleModel: 'Volkswagen Golf 2021',
      vehicleColor: 'Bleu profond',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'bagages', 'ponctuel'],
      status: 'open',
      createdAt: pastAt(2, 9, 10),
      recurrenceDays: ['mon', 'wed', 'thu'],
      estimatedKm: 14.9,
      seedOffsetDays: 1,
      seedHour: 7,
      seedMinute: 40,
    },
    {
      id: 10,
      authorId: 107,
      departure: 'Gare d’autocars de Sainte-Foy — Québec',
      destination: 'Pavillon Alphonse-Desjardins — Université Laval',
      departureLat: 46.7623,
      departureLng: -71.2953,
      destinationLat: 46.7793,
      destinationLng: -71.2704,
      departureTime: futureAt(3, 12, 30),
      seats: 2,
      description:
        'Court trajet par le boulevard Laurier jusqu’à l’Université Laval. Idéal pour les séances d’après-midi.',
      vehicleModel: 'Volkswagen Golf 2021',
      vehicleColor: 'Bleu profond',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'musique_calme'],
      status: 'open',
      createdAt: pastAt(1, 11, 20),
      estimatedKm: 4.8,
      seedOffsetDays: 3,
      seedHour: 12,
      seedMinute: 30,
    },
    {
      id: 11,
      authorId: 102,
      departure: 'Pavillon Roger-Gaudry — Université de Montréal',
      destination: 'Métro Longueuil–Université-de-Sherbrooke',
      departureLat: 45.5017,
      departureLng: -73.6157,
      destinationLat: 45.5252,
      destinationLng: -73.5219,
      departureTime: futureAt(1, 17, 15),
      seats: 3,
      description:
        'Trajet retour vers la Rive-Sud après les cours de fin d’après-midi. Départ du dépose-minute Roger-Gaudry.',
      vehicleModel: 'Honda Civic 2022',
      vehicleColor: 'Gris métallisé',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'bagages', 'musique_calme'],
      status: 'open',
      createdAt: pastAt(2, 18, 12),
      returnOfferId: 1,
      seriesId: 'series-camille-udem',
      estimatedKm: 14.7,
      seedOffsetDays: 1,
      seedHour: 17,
      seedMinute: 15,
    },
    {
      id: 12,
      authorId: 108,
      departure: 'Gare Repentigny — Lanaudière',
      destination: 'Pavillon Judith-Jasmin — UQAM',
      departureLat: 45.7623,
      departureLng: -73.4757,
      destinationLat: 45.5137,
      destinationLng: -73.5612,
      departureTime: futureAt(2, 7, 30),
      seats: 2,
      description:
        'A-40 puis rue Saint-Denis jusqu’à l’UQAM / Berri. Départ ponctuel du stationnement Exo.',
      vehicleModel: 'Hyundai Elantra 2022',
      vehicleColor: 'Argent',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'ponctuel'],
      status: 'open',
      createdAt: pastAt(1, 15, 0),
      estimatedKm: 34.8,
      seedOffsetDays: 2,
      seedHour: 7,
      seedMinute: 30,
    },
    {
      id: 13,
      authorId: 104,
      departure: 'Métro Angrignon — LaSalle / Sud-Ouest',
      destination: 'Collège Dawson — Atwater',
      departureLat: 45.4461,
      departureLng: -73.6035,
      destinationLat: 45.4896,
      destinationLng: -73.5872,
      departureTime: futureAt(3, 8, 30),
      seats: 4,
      description:
        'Passage par le boulevard Newman et Atwater. Dépose juste devant l’entrée Sherbrooke du Collège Dawson.',
      vehicleModel: 'Toyota Corolla Hybride 2023',
      vehicleColor: 'Blanc perle',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'bagages', 'detour_flexible'],
      status: 'open',
      createdAt: pastAt(1, 8, 45),
      estimatedKm: 7.4,
      seedOffsetDays: 3,
      seedHour: 8,
      seedMinute: 30,
    },
    {
      id: 14,
      authorId: 105,
      departure: 'Métro Henri-Bourassa — Montréal-Nord',
      destination: 'Cégep de Saint-Laurent — Entrée principale',
      departureLat: 45.5554,
      departureLng: -73.6681,
      destinationLat: 45.5142,
      destinationLng: -73.6754,
      departureTime: futureAt(2, 13, 0),
      seats: 3,
      description:
        'Départ du terminus Henri-Bourassa vers Saint-Laurent. Arrêt rapide possible à Vanier.',
      vehicleModel: 'Subaru Crosstrek 2022',
      vehicleColor: 'Bleu nuit',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'musique_calme', 'detour_flexible'],
      status: 'open',
      createdAt: pastAt(1, 13, 10),
      estimatedKm: 6.2,
      seedOffsetDays: 2,
      seedHour: 13,
      seedMinute: 0,
    },
    {
      id: 15,
      authorId: 101,
      departure: 'Métro Longueuil–Université-de-Sherbrooke',
      destination: 'Pavillon Roger-Gaudry — Université de Montréal',
      departureLat: 45.5252,
      departureLng: -73.5219,
      destinationLat: 45.5017,
      destinationLng: -73.6157,
      departureTime: futureAt(3, 8, 0),
      seats: 3,
      description:
        'Départ depuis la sortie principale du métro Longueuil. Trajet calme, arrêt possible à Polytechnique.',
      vehicleModel: 'Honda Fit 2020',
      vehicleColor: 'Bleu ardoise',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'bagages', 'ponctuel'],
      status: 'open',
      createdAt: pastAt(1, 9, 0),
      estimatedKm: 14.7,
      seedOffsetDays: 3,
      seedHour: 8,
      seedMinute: 0,
    },
    {
      id: 16,
      authorId: 104,
      departure: 'Métro Berri-UQAM — Centre-ville',
      destination: 'Campus principal — Université de Sherbrooke',
      departureLat: 45.5152,
      departureLng: -73.561,
      destinationLat: 45.3792,
      destinationLng: -71.9293,
      departureTime: futureAt(4, 15, 30),
      seats: 0,
      description:
        'Covoiturage du vendredi vers Sherbrooke par l’autoroute 10. Complet pour cette semaine.',
      vehicleModel: 'Toyota Corolla Hybride 2023',
      vehicleColor: 'Blanc perle',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'bagages'],
      status: 'full',
      createdAt: pastAt(3, 14, 0),
      estimatedKm: 148.5,
      seedOffsetDays: 4,
      seedHour: 15,
      seedMinute: 30,
    },
    // Past completed ride (Alex rode with Malik — unlocks verified review!)
    {
      id: 17,
      authorId: 103,
      departure: 'Station Montmorency — Laval',
      destination: 'Pavillon Principal — Polytechnique Montréal',
      departureLat: 45.5586,
      departureLng: -73.7219,
      destinationLat: 45.5048,
      destinationLng: -73.6132,
      departureTime: pastAt(3, 8, 15),
      seats: 0,
      description: 'Trajet complété sans retard par l’A-15.',
      vehicleModel: 'Mazda 3 2021',
      vehicleColor: 'Noir',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'ponctuel'],
      status: 'expired',
      completedAt: pastAt(3, 8, 52),
      createdAt: pastAt(5, 17, 0),
      estimatedKm: 16.4,
    },
    // Past ride by Alex (for testing 1-click Republish in /my-offers!)
    {
      id: 18,
      authorId: 101,
      departure: 'Pavillon Roger-Gaudry — Université de Montréal',
      destination: 'Métro Longueuil–Université-de-Sherbrooke',
      departureLat: 45.5017,
      departureLng: -73.6157,
      destinationLat: 45.5252,
      destinationLng: -73.5219,
      departureTime: pastAt(4, 17, 0),
      seats: 2,
      description: 'Retour vers Longueuil après le cours d’algorithmique.',
      vehicleModel: 'Honda Fit 2020',
      vehicleColor: 'Bleu ardoise',
      photoUrl: null,
      ridePreferences: ['non_fumeur', 'bagages'],
      status: 'expired',
      completedAt: pastAt(4, 17, 38),
      createdAt: pastAt(6, 12, 0),
      estimatedKm: 14.7,
    },
  ];
}

export function buildSeedBookings(): SeatBooking[] {
  return [
    // Pending request from Alex to Camille on Offer 1
    {
      id: 201,
      offerId: 1,
      conversationId: 301,
      passengerId: 101,
      passenger: {
        id: 101,
        firstName: 'Alex',
        schoolName: 'Université de Montréal',
        emailVerified: true,
      },
      driverId: 102,
      seatsRequested: 1,
      meetingSpotId: 'main-exit',
      meetingSpotLabel: 'Dépose-minute sortie principale du métro Longueuil',
      note: 'Salut Camille ! J’ai mon cours de 8 h 30 à Roger-Gaudry, je serai au dépose-minute à 7 h 40.',
      status: 'pending',
      cancellationKind: null,
      reviewedByPassenger: false,
      createdAt: pastAt(0, 10, 15),
      updatedAt: pastAt(0, 10, 15),
    },
    // Accepted booking from Alex to Sophie on Offer 3
    {
      id: 202,
      offerId: 3,
      conversationId: 302,
      passengerId: 101,
      passenger: {
        id: 101,
        firstName: 'Alex',
        schoolName: 'Université de Montréal',
        emailVerified: true,
      },
      driverId: 104,
      seatsRequested: 1,
      meetingSpotId: 'rem-brossard',
      meetingSpotLabel: 'Stationnement incitatif REM Brossard',
      note: 'Merci Sophie, place confirmée pour demain 8 h !',
      status: 'accepted',
      cancellationKind: null,
      reviewedByPassenger: false,
      createdAt: pastAt(1, 14, 0),
      updatedAt: pastAt(1, 14, 12),
    },
    // Pending request from Nadia to Camille on Offer 1 (so Camille sees 2 pending requests!)
    {
      id: 203,
      offerId: 1,
      conversationId: 303,
      passengerId: 106,
      passenger: {
        id: 106,
        firstName: 'Nadia',
        schoolName: 'Université Concordia',
        emailVerified: true,
      },
      driverId: 102,
      seatsRequested: 1,
      meetingSpotId: 'main-exit',
      meetingSpotLabel: 'Sortie principale Métro Longueuil',
      note: 'Bonjour Camille, est-ce qu’il reste une place pour demain matin ?',
      status: 'pending',
      cancellationKind: null,
      reviewedByPassenger: false,
      createdAt: pastAt(0, 11, 5),
      updatedAt: pastAt(0, 11, 5),
    },
    // Completed ride: Alex rode with Malik on Offer 17 (review unlocked!)
    {
      id: 204,
      offerId: 17,
      conversationId: 304,
      passengerId: 101,
      passenger: {
        id: 101,
        firstName: 'Alex',
        schoolName: 'Université de Montréal',
        emailVerified: true,
      },
      driverId: 103,
      seatsRequested: 1,
      meetingSpotId: 'montmorency',
      meetingSpotLabel: 'Station Montmorency — Sortie Nord',
      note: 'Super trajet, merci Malik !',
      status: 'completed',
      cancellationKind: null,
      reviewedByPassenger: false,
      createdAt: pastAt(4, 19, 0),
      updatedAt: pastAt(3, 8, 52),
    },
  ];
}

export function buildSeedConversations(): StoredMockConversation[] {
  return [
    {
      id: 301,
      offerId: 1,
      initiatorId: 101,
      createdAt: pastAt(0, 10, 15),
      unreadByUserIds: [102],
    },
    {
      id: 302,
      offerId: 3,
      initiatorId: 101,
      createdAt: pastAt(1, 14, 0),
      unreadByUserIds: [],
    },
    {
      id: 303,
      offerId: 1,
      initiatorId: 106,
      createdAt: pastAt(0, 11, 5),
      unreadByUserIds: [102],
    },
    {
      id: 304,
      offerId: 17,
      initiatorId: 101,
      createdAt: pastAt(4, 19, 0),
      unreadByUserIds: [],
    },
  ];
}

export function buildSeedMessages(): ChatMessage[] {
  return [
    {
      id: 401,
      conversationId: 301,
      senderId: 101,
      senderFirstName: 'Alex',
      body: 'Demande de réservation envoyée (1 place · Dépose-minute sortie principale du métro Longueuil).',
      emailNotified: true,
      sentAt: pastAt(0, 10, 15),
      messageType: 'system_booking',
      systemMeta: {
        event: 'booking_requested',
        bookingId: 201,
        seatsRequested: 1,
        meetingSpotLabel: 'Dépose-minute sortie principale du métro Longueuil',
      },
    },
    {
      id: 402,
      conversationId: 301,
      senderId: 101,
      senderFirstName: 'Alex',
      body: 'Salut Camille ! J’ai mon cours de 8 h 30 à Roger-Gaudry, je serai au dépose-minute à 7 h 40 avec un sac à dos.',
      emailNotified: true,
      sentAt: pastAt(0, 10, 16),
      messageType: 'text',
    },
    {
      id: 403,
      conversationId: 302,
      senderId: 101,
      senderFirstName: 'Alex',
      body: 'Demande de réservation envoyée (1 place · Stationnement incitatif REM Brossard).',
      emailNotified: true,
      sentAt: pastAt(1, 14, 0),
      messageType: 'system_booking',
      systemMeta: {
        event: 'booking_requested',
        bookingId: 202,
        seatsRequested: 1,
        meetingSpotLabel: 'Stationnement incitatif REM Brossard',
      },
    },
    {
      id: 404,
      conversationId: 302,
      senderId: 104,
      senderFirstName: 'Sophie',
      body: 'Réservation acceptée par le conducteur (1 place confirmée).',
      emailNotified: true,
      sentAt: pastAt(1, 14, 12),
      messageType: 'system_booking',
      systemMeta: {
        event: 'booking_accepted',
        bookingId: 202,
        seatsRequested: 1,
      },
    },
    {
      id: 405,
      conversationId: 302,
      senderId: 104,
      senderFirstName: 'Sophie',
      body: 'Parfait Alex ! Je serai garée dans la rangée B près de la passerelle du REM dans ma Corolla blanche.',
      emailNotified: true,
      sentAt: pastAt(1, 14, 13),
      messageType: 'text',
    },
    {
      id: 406,
      conversationId: 303,
      senderId: 106,
      senderFirstName: 'Nadia',
      body: 'Demande de réservation envoyée (1 place · Sortie principale Métro Longueuil).',
      emailNotified: true,
      sentAt: pastAt(0, 11, 5),
      messageType: 'system_booking',
      systemMeta: {
        event: 'booking_requested',
        bookingId: 203,
        seatsRequested: 1,
        meetingSpotLabel: 'Sortie principale Métro Longueuil',
      },
    },
    {
      id: 407,
      conversationId: 303,
      senderId: 106,
      senderFirstName: 'Nadia',
      body: 'Bonjour Camille, est-ce qu’il reste une place pour demain matin ? Je peux marcher jusqu’au dépose-minute.',
      emailNotified: true,
      sentAt: pastAt(0, 11, 6),
      messageType: 'text',
    },
    {
      id: 408,
      conversationId: 304,
      senderId: 103,
      senderFirstName: 'Malik',
      body: 'Trajet marqué comme terminé. Un avis vérifié peut maintenant être publié.',
      emailNotified: true,
      sentAt: pastAt(3, 8, 52),
      messageType: 'system_booking',
      systemMeta: {
        event: 'ride_completed',
        bookingId: 204,
        seatsRequested: 1,
      },
    },
  ];
}

export const SEED_REVIEWS: DriverReview[] = [
  {
    id: 'rev-seed-1',
    driverId: 102,
    bookingId: 901,
    reviewerId: 106,
    reviewerName: 'Nadia O.',
    reviewerSchool: 'Université Concordia',
    rating: 5,
    comment:
      'Départ à l’heure pile au métro Longueuil, conduite calme et ambiance très agréable.',
    corridor: 'Métro Longueuil → UdeM Roger-Gaudry',
    createdAt: pastAt(8, 12, 0),
  },
  {
    id: 'rev-seed-2',
    driverId: 102,
    bookingId: 902,
    reviewerId: 108,
    reviewerName: 'Gabriel C.',
    reviewerSchool: 'ÉTS Montréal',
    rating: 5,
    comment:
      'Point de rencontre super clair devant le dépose-minute, coffre spacieux pour les sacs.',
    corridor: 'Saint-Bruno → Campus MIL',
    createdAt: pastAt(15, 16, 30),
  },
  {
    id: 'rev-seed-3',
    driverId: 103,
    bookingId: 903,
    reviewerId: 104,
    reviewerName: 'Sophie G.',
    reviewerSchool: 'HEC Montréal',
    rating: 5,
    comment:
      'Très ponctuel depuis Montmorency, arrivé avant les cours de 9 h sans stress.',
    corridor: 'Montmorency (Laval) → Polytechnique',
    createdAt: pastAt(11, 9, 45),
  },
  {
    id: 'rev-seed-4',
    driverId: 104,
    bookingId: 904,
    reviewerId: 102,
    reviewerName: 'Camille T.',
    reviewerSchool: 'Université de Montréal',
    rating: 5,
    comment:
      'Voiture hybride super propre, très bonne communication sur l’heure exacte au REM Brossard.',
    corridor: 'REM Brossard → HEC Montréal',
    createdAt: pastAt(6, 17, 10),
  },
  {
    id: 'rev-seed-5',
    driverId: 105,
    bookingId: 905,
    reviewerId: 103,
    reviewerName: 'Malik B.',
    reviewerSchool: 'Polytechnique Montréal',
    rating: 5,
    comment:
      'Conduite très sécuritaire sur l’A-15 vers Sainte-Thérèse, musique calme appréciée.',
    corridor: 'UdeM → Gare Sainte-Thérèse',
    createdAt: pastAt(14, 18, 20),
  },
  {
    id: 'rev-seed-6',
    driverId: 107,
    bookingId: 906,
    reviewerId: 106,
    reviewerName: 'Nadia O.',
    reviewerSchool: 'Université Concordia',
    rating: 5,
    comment:
      'Super trajet entre Lévis et l’Université Laval, très fiable.',
    corridor: 'Lévis → Université Laval',
    createdAt: pastAt(10, 10, 0),
  },
];

export const SEED_REPORTS: AdminReportItem[] = [
  {
    id: 501,
    targetType: 'offer',
    targetId: 12,
    reason: 'inaccurate_info',
    details: 'L’heure indiquée dans le texte mentionne 7 h 15 alors que le départ est à 7 h 30.',
    status: 'open',
    createdAt: pastAt(0, 9, 10),
    reporterFirstName: 'Nadia',
  },
  {
    id: 502,
    targetType: 'offer',
    targetId: 4,
    reason: 'other',
    details: 'Question sur la précision du point de rencontre au dépose-minute.',
    status: 'reviewed',
    createdAt: pastAt(1, 15, 25),
    reporterFirstName: 'Alex',
  },
  {
    id: 503,
    targetType: 'message',
    targetId: 402,
    reason: 'spam_or_fake',
    details: 'Vérification de routine complétée : message légitime.',
    status: 'resolved',
    createdAt: pastAt(4, 11, 40),
    reporterFirstName: 'Camille',
  },
];

/* =========================================================================
 * Realistic Precomputed Quebec Road-Following Polylines (Offline-Ready!)
 * Coordinates are [lng, lat] GeoJSON tuples following real bridges & highways.
 * ========================================================================= */

interface PrecomputedCorridor {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  primary: RouteOption;
  alternatives: RouteOption[];
}

const PRECOMPUTED_CORRIDORS: PrecomputedCorridor[] = [
  // Métro Longueuil -> UdeM Roger-Gaudry (Pont Jacques-Cartier -> Sherbrooke / Mont-Royal)
  {
    originLat: 45.5252,
    originLng: -73.5219,
    destLat: 45.5017,
    destLng: -73.6157,
    primary: {
      distanceKm: 14.7,
      durationMinutes: 36,
      coordinates: [
        [-73.5219, 45.5252],
        [-73.5284, 45.5236],
        [-73.5392, 45.5218],
        [-73.5495, 45.5211],
        [-73.5568, 45.5234],
        [-73.5655, 45.5205],
        [-73.5748, 45.5152],
        [-73.5865, 45.5094],
        [-73.5975, 45.5046],
        [-73.6081, 45.5021],
        [-73.6157, 45.5017],
      ],
    },
    alternatives: [
      {
        distanceKm: 16.3,
        durationMinutes: 39,
        coordinates: [
          [-73.5219, 45.5252],
          [-73.5295, 45.5175],
          [-73.5425, 45.5038],
          [-73.5558, 45.4956],
          [-73.5734, 45.4932],
          [-73.5924, 45.4958],
          [-73.6075, 45.4991],
          [-73.6157, 45.5017],
        ],
      },
      {
        distanceKm: 17.8,
        durationMinutes: 42,
        coordinates: [
          [-73.5219, 45.5252],
          [-73.538, 45.5222],
          [-73.5545, 45.5262],
          [-73.5738, 45.5285],
          [-73.594, 45.5248],
          [-73.6122, 45.5162],
          [-73.6157, 45.5017],
        ],
      },
    ],
  },
  // Station Montmorency (Laval) -> Polytechnique Montréal (A-15 Sud -> Édouard-Montpetit)
  {
    originLat: 45.5586,
    originLng: -73.7219,
    destLat: 45.5048,
    destLng: -73.6132,
    primary: {
      distanceKm: 16.4,
      durationMinutes: 34,
      coordinates: [
        [-73.7219, 45.5586],
        [-73.713, 45.5515],
        [-73.6995, 45.5428],
        [-73.6862, 45.5356],
        [-73.6714, 45.5282],
        [-73.6581, 45.5212],
        [-73.6438, 45.5136],
        [-73.6312, 45.5068],
        [-73.6215, 45.5046],
        [-73.6132, 45.5048],
      ],
    },
    alternatives: [
      {
        distanceKm: 18.2,
        durationMinutes: 38,
        coordinates: [
          [-73.7219, 45.5586],
          [-73.704, 45.5572],
          [-73.6825, 45.552],
          [-73.659, 45.5432],
          [-73.6382, 45.5315],
          [-73.6245, 45.5184],
          [-73.6132, 45.5048],
        ],
      },
    ],
  },
  // Station REM Brossard -> HEC Montréal (Pont Samuel-De Champlain -> A-15 Nord)
  {
    originLat: 45.4422,
    originLng: -73.4437,
    destLat: 45.5032,
    destLng: -73.6203,
    primary: {
      distanceKm: 21.8,
      durationMinutes: 41,
      coordinates: [
        [-73.4437, 45.4422],
        [-73.4628, 45.4485],
        [-73.4865, 45.4584],
        [-73.5122, 45.4688],
        [-73.5354, 45.4694],
        [-73.5562, 45.4742],
        [-73.5815, 45.4795],
        [-73.6054, 45.4854],
        [-73.6241, 45.4938],
        [-73.6203, 45.5032],
      ],
    },
    alternatives: [
      {
        distanceKm: 24.1,
        durationMinutes: 46,
        coordinates: [
          [-73.4437, 45.4422],
          [-73.471, 45.4685],
          [-73.505, 45.4962],
          [-73.539, 45.515],
          [-73.569, 45.5112],
          [-73.598, 45.5064],
          [-73.6203, 45.5032],
        ],
      },
    ],
  },
  // REM Brossard -> ÉTS Montréal
  {
    originLat: 45.4422,
    originLng: -73.4437,
    destLat: 45.4946,
    destLng: -73.5625,
    primary: {
      distanceKm: 15.1,
      durationMinutes: 29,
      coordinates: [
        [-73.4437, 45.4422],
        [-73.4682, 45.4512],
        [-73.4955, 45.4631],
        [-73.5224, 45.4698],
        [-73.5418, 45.4774],
        [-73.5536, 45.4868],
        [-73.5625, 45.4946],
      ],
    },
    alternatives: [
      {
        distanceKm: 16.9,
        durationMinutes: 33,
        coordinates: [
          [-73.4437, 45.4422],
          [-73.4795, 45.4712],
          [-73.5162, 45.4941],
          [-73.5445, 45.4962],
          [-73.5625, 45.4946],
        ],
      },
    ],
  },
  // Station Montmorency (Laval) -> Concordia SGW
  {
    originLat: 45.5586,
    originLng: -73.7219,
    destLat: 45.4972,
    destLng: -73.5789,
    primary: {
      distanceKm: 18.6,
      durationMinutes: 37,
      coordinates: [
        [-73.7219, 45.5586],
        [-73.7042, 45.5462],
        [-73.6815, 45.5342],
        [-73.6552, 45.5225],
        [-73.6318, 45.5072],
        [-73.6085, 45.4948],
        [-73.5912, 45.4942],
        [-73.5789, 45.4972],
      ],
    },
    alternatives: [
      {
        distanceKm: 20.1,
        durationMinutes: 40,
        coordinates: [
          [-73.7219, 45.5586],
          [-73.6945, 45.5542],
          [-73.6592, 45.5418],
          [-73.621, 45.5245],
          [-73.5955, 45.5092],
          [-73.5789, 45.4972],
        ],
      },
    ],
  },
  // Lévis -> Université Laval
  {
    originLat: 46.8032,
    originLng: -71.1779,
    destLat: 46.7793,
    destLng: -71.2704,
    primary: {
      distanceKm: 14.9,
      durationMinutes: 27,
      coordinates: [
        [-71.1779, 46.8032],
        [-71.2015, 46.7845],
        [-71.2332, 46.7642],
        [-71.2648, 46.7485],
        [-71.2882, 46.7528],
        [-71.2845, 46.7685],
        [-71.2704, 46.7793],
      ],
    },
    alternatives: [
      {
        distanceKm: 16.4,
        durationMinutes: 31,
        coordinates: [
          [-71.1779, 46.8032],
          [-71.2195, 46.772],
          [-71.267, 46.743],
          [-71.298, 46.759],
          [-71.2704, 46.7793],
        ],
      },
    ],
  },
];

function buildSmoothCurve(
  origin: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  curvatureOffset = 0.08
): [number, number][] {
  const steps = 14;
  const dLng = dest.lng - origin.lng;
  const dLat = dest.lat - origin.lat;
  const perpLng = -dLat * curvatureOffset;
  const perpLat = dLng * curvatureOffset;
  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const arc = Math.sin(Math.PI * t);
    const lng = origin.lng + dLng * t + perpLng * arc;
    const lat = origin.lat + dLat * t + perpLat * arc;
    coords.push([Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
  }
  return coords;
}

export function buildOfflinePlannedRoute(params: {
  originLabel: string;
  destinationLabel: string;
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
}): PlannedRouteSummary {
  const { origin, destination, originLabel, destinationLabel } = params;

  // Check exact or reversed precomputed Quebec corridors (within ~1.5 km)
  for (const corridor of PRECOMPUTED_CORRIDORS) {
    const fwdMatch =
      computeHaversineKm(origin, { lat: corridor.originLat, lng: corridor.originLng }) <= 1.8 &&
      computeHaversineKm(destination, { lat: corridor.destLat, lng: corridor.destLng }) <= 1.8;
    if (fwdMatch) {
      const options = [corridor.primary, ...corridor.alternatives];
      return {
        originLabel,
        destinationLabel,
        origin,
        destination,
        distanceKm: corridor.primary.distanceKm,
        durationMinutes: corridor.primary.durationMinutes,
        encodedPolyline: null,
        coordinates: corridor.primary.coordinates,
        alternatives: options,
        source: 'osrm',
      };
    }

    const revMatch =
      computeHaversineKm(origin, { lat: corridor.destLat, lng: corridor.destLng }) <= 1.8 &&
      computeHaversineKm(destination, { lat: corridor.originLat, lng: corridor.originLng }) <= 1.8;
    if (revMatch) {
      const revPrimary: RouteOption = {
        ...corridor.primary,
        coordinates: [...corridor.primary.coordinates].reverse(),
      };
      const revAlts = corridor.alternatives.map((alt) => ({
        ...alt,
        coordinates: [...alt.coordinates].reverse(),
      }));
      return {
        originLabel,
        destinationLabel,
        origin,
        destination,
        distanceKm: revPrimary.distanceKm,
        durationMinutes: revPrimary.durationMinutes,
        encodedPolyline: null,
        coordinates: revPrimary.coordinates,
        alternatives: [revPrimary, ...revAlts],
        source: 'osrm',
      };
    }
  }

  // Smooth multi-waypoint curve for arbitrary Quebec pairs
  const straightKm = Math.max(1.2, computeHaversineKm(origin, destination));
  const roadKm = Math.round(straightKm * 1.24 * 10) / 10;
  const primaryMinutes = calibrateCampusDrivingMinutes(
    (roadKm / 36) * 3600,
    roadKm
  );
  const altKm = Math.round(roadKm * 1.12 * 10) / 10;
  const altMinutes = Math.max(primaryMinutes + 3, estimateDrivingMinutes(altKm));

  const primaryCoords = buildSmoothCurve(origin, destination, 0.06);
  const altCoords = buildSmoothCurve(origin, destination, -0.09);

  return {
    originLabel,
    destinationLabel,
    origin,
    destination,
    distanceKm: roadKm,
    durationMinutes: primaryMinutes,
    encodedPolyline: null,
    coordinates: primaryCoords,
    alternatives: [
      { coordinates: primaryCoords, distanceKm: roadKm, durationMinutes: primaryMinutes },
      { coordinates: altCoords, distanceKm: altKm, durationMinutes: altMinutes },
    ],
    source: 'estimated',
  };
}
