import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPrefilledStarterMessage,
  calibrateCampusDrivingMinutes,
  canStartConversation,
  computeEffectiveOfferStatus,
  computeHaversineKm,
  estimateDrivingMinutes,
  filterAndSortPublicOffers,
  groupSchoolsByCategory,
  isAuthorizedSchoolEmail,
  isValidEmailAddress,
  localizeSchoolName,
  sanitizePublicUser,
  sanitizeRidePreferences,
  sortFavoriteOffers,
  toggleFavoriteId,
  validateOfferInput,
  validatePhotoDataUrl,
} from './ridemate-rules';
import {
  computeAverageRating,
  getDriverTrackRecord,
} from './driver-track-record';
import { computeLiveTrackingMetrics } from './route-client';
import {
  formatSafetyCaseReference,
  getAdaptiveOnboardingSteps,
} from './motion-presets';

test('F1: authorizes allowed CSSDA domains and rejects consumer or non-CSSDA domains', () => {
  assert.equal(isAuthorizedSchoolEmail('alex.roy@ele.cssda.ca').valid, true);
  assert.equal(isAuthorizedSchoolEmail('nadia.bouchard@ele.gouv.qc.ca').valid, true);
  assert.equal(isAuthorizedSchoolEmail('direction@cssda.gouv.qc.ca').valid, true);
  assert.equal(isAuthorizedSchoolEmail('camille.tremblay@umontreal.ca').valid, false);
  assert.equal(isAuthorizedSchoolEmail('alex@polymtl.ca').valid, false);
  assert.equal(isAuthorizedSchoolEmail('stranger@gmail.com').valid, false);
  assert.equal(isAuthorizedSchoolEmail('not-an-email').valid, false);
  assert.equal(isAuthorizedSchoolEmail('kbelceus776@gmail.com').isAdminOverride, true);
});

test('F2: validates departure, destination, future datetime, seats 1..6, and description <= 500 chars', () => {
  const now = new Date('2026-11-27T10:00:00Z');
  const future = new Date('2026-11-28T08:00:00Z');
  const past = new Date('2026-11-27T09:00:00Z');

  const ok = validateOfferInput(
    {
      departure: 'Métro Longueuil',
      destination: 'UdeM — Pavillon Roger-Gaudry',
      departureTime: future,
      seats: 3,
      description: 'Départ ponctuel devant la sortie du métro.',
    },
    now
  );
  assert.equal(ok.valid, true);

  const bad = validateOfferInput(
    {
      departure: 'A',
      destination: 'A',
      departureTime: past,
      seats: 7,
      description: 'x'.repeat(501),
    },
    now
  );
  assert.equal(bad.valid, false);
  assert.equal(bad.errors.departure, 'departure_required');
  assert.equal(bad.errors.departureTime, 'must_be_future');
  assert.equal(bad.errors.seats, 'invalid_seats');
  assert.equal(bad.errors.description, 'description_too_long');
});

test('F3 & F4: expires past offers, hides blocked authors, filters and sorts chronologically', () => {
  const now = new Date('2026-11-27T12:00:00Z');
  const offers = [
    {
      id: 1,
      authorId: 10,
      departure: 'Métro Longueuil',
      destination: 'UdeM — Roger-Gaudry',
      departureTime: '2026-11-29T08:30:00Z',
      seats: 2,
      status: 'open' as const,
    },
    {
      id: 2,
      authorId: 11,
      departure: 'Métro Longueuil',
      destination: 'Polytechnique Montréal',
      departureTime: '2026-11-28T07:45:00Z',
      seats: 3,
      status: 'open' as const,
    },
    {
      id: 3,
      authorId: 12,
      departure: 'Métro Longueuil',
      destination: 'HEC Montréal',
      departureTime: '2026-11-27T10:00:00Z', // past -> expired
      seats: 2,
      status: 'open' as const,
    },
    {
      id: 4,
      authorId: 13,
      departure: 'Métro Longueuil',
      destination: 'UdeM',
      departureTime: '2026-11-28T08:00:00Z',
      seats: 1,
      status: 'open' as const,
    },
  ];

  assert.equal(
    computeEffectiveOfferStatus('open', offers[2].departureTime, now),
    'expired'
  );

  const filtered = filterAndSortPublicOffers(
    offers,
    { departure: 'longueuil' },
    new Set([13]),
    now
  );
  assert.deepEqual(
    filtered.map((o) => o.id),
    [2, 1]
  );
});

test('F5, F7, F9: prevents self-contact, respects blocks, enforces hourly limit, and strips PII', () => {
  const now = new Date('2026-11-27T12:00:00Z');
  const future = new Date('2026-11-28T12:00:00Z');

  assert.equal(
    canStartConversation({
      offerAuthorId: 5,
      currentUserId: 5,
      offerStatus: 'open',
      departureTime: future,
      isBlockedEitherWay: false,
      recentConversationsInLastHour: 0,
      alreadyHasConversation: false,
      now,
    }).reason,
    'cannot_contact_own_offer'
  );

  assert.equal(
    canStartConversation({
      offerAuthorId: 5,
      currentUserId: 6,
      offerStatus: 'open',
      departureTime: future,
      isBlockedEitherWay: true,
      recentConversationsInLastHour: 0,
      alreadyHasConversation: false,
      now,
    }).reason,
    'user_blocked'
  );

  assert.equal(
    canStartConversation({
      offerAuthorId: 5,
      currentUserId: 6,
      offerStatus: 'open',
      departureTime: future,
      isBlockedEitherWay: false,
      recentConversationsInLastHour: 5,
      alreadyHasConversation: false,
      now,
    }).reason,
    'rate_limit_exceeded'
  );

  assert.equal(
    canStartConversation({
      offerAuthorId: 5,
      currentUserId: 6,
      offerStatus: 'open',
      departureTime: future,
      isBlockedEitherWay: false,
      recentConversationsInLastHour: 5,
      alreadyHasConversation: true,
      now,
    }).allowed,
    true
  );

  const sanitized = sanitizePublicUser({
    id: 42,
    firstName: 'Léo',
    schoolName: 'Université de Montréal',
    schoolEmail: 'leo.secret@umontreal.ca',
    uid: 'firebase-secret-uid',
    emailVerified: true,
  });
  assert.deepEqual(sanitized, {
    id: 42,
    firstName: 'Léo',
    schoolName: 'Université de Montréal',
    emailVerified: true,
  });
  assert.equal('schoolEmail' in sanitized, false);
});

test('F6 & F11: builds bilingual prefilled starter messages', () => {
  const fr = buildPrefilledStarterMessage('fr', {
    driverFirstName: 'Camille',
    departure: 'Métro Longueuil',
    destination: 'Pavillon Roger-Gaudry',
    departureTime: '2026-11-28T08:15:00',
  });
  assert.ok(fr.includes('Bonjour Camille'));
  assert.ok(fr.includes('partage des frais'));

  const en = buildPrefilledStarterMessage('en', {
    driverFirstName: 'Camille',
    departure: 'Longueuil Metro',
    destination: 'Roger-Gaudry Pavilion',
    departureTime: '2026-11-28T08:15:00',
  });
  assert.ok(en.includes('Hi Camille'));
  assert.ok(en.includes('cost sharing'));
});

test('Favorites: toggles saved offer IDs cleanly and sorts open upcoming rides ahead of full/expired ones', () => {
  const added = toggleFavoriteId([2, 5], 9);
  assert.equal(added.saved, true);
  assert.deepEqual(added.nextIds, [2, 5, 9]);

  const removed = toggleFavoriteId(added.nextIds, 5);
  assert.equal(removed.saved, false);
  assert.deepEqual(removed.nextIds, [2, 9]);

  const now = new Date('2026-11-27T12:00:00Z');
  const sorted = sortFavoriteOffers(
    [
      { id: 1, status: 'open' as const, departureTime: '2026-11-27T08:00:00Z' }, // expired
      { id: 2, status: 'full' as const, departureTime: '2026-11-28T07:00:00Z' }, // full
      { id: 3, status: 'open' as const, departureTime: '2026-11-29T09:00:00Z' }, // open later
      { id: 4, status: 'open' as const, departureTime: '2026-11-28T08:00:00Z' }, // open earlier
    ],
    now
  );
  assert.deepEqual(
    sorted.map((o) => o.id),
    [4, 3, 2, 1]
  );
});

test('Universal email, photo upload validation, ride preferences & route distance/ETA', () => {
  assert.equal(isValidEmailAddress('etudiant@gmail.com'), true);
  assert.equal(isValidEmailAddress('etudiant@cfp-montreal.qc.ca'), true);
  assert.equal(isValidEmailAddress('invalid@'), false);

  assert.equal(
    sanitizeRidePreferences(['non_fumeur', 'bagages', 'invalid_pref', 'non_fumeur']),
    'non_fumeur,bagages'
  );

  assert.equal(validatePhotoDataUrl(null).valid, true);
  assert.equal(
    validatePhotoDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg==').valid,
    true
  );
  assert.equal(
    validatePhotoDataUrl('data:image/svg+xml;base64,PHN2Zz4=').valid,
    false
  );
  assert.equal(validatePhotoDataUrl('javascript:alert(1)').valid, false);

  // Métro Longueuil to UdeM Roger-Gaudry is ~7.8 km straight line, ~14.7 km by road (~36 min in Montreal traffic)
  const distKm = computeHaversineKm(
    { lat: 45.5252, lng: -73.5219 },
    { lat: 45.5017, lng: -73.6157 }
  );
  assert.ok(distKm > 6 && distKm < 10);
  const eta = estimateDrivingMinutes(14.7);
  assert.equal(eta, 36);
  const calibrated = calibrateCampusDrivingMinutes(1545, 14.7);
  assert.equal(calibrated, 36);
});

test('Driver star ratings & public track record merge live user reviews accurately', () => {
  assert.equal(computeAverageRating([5, 4, 5]), 4.7);
  assert.equal(computeAverageRating([]), 5.0);

  const camille = {
    id: 101,
    firstName: 'Camille',
    schoolName: 'Université de Montréal',
    emailVerified: true,
  };
  const baseRecord = getDriverTrackRecord(camille, [], 'fr', []);
  assert.ok(baseRecord.rating >= 4.5 && baseRecord.rating <= 5.0);
  assert.ok(baseRecord.completedRides >= 10);
  assert.ok(baseRecord.pastRides.length >= 2);
  assert.ok(baseRecord.reviews.length >= 2);

  const withCustom = getDriverTrackRecord(camille, [], 'fr', [
    {
      id: 'custom-1',
      driverId: 101,
      reviewerName: 'Marc',
      reviewerSchool: 'Polytechnique Montréal',
      rating: 5,
      comment: 'Super ponctuelle et trajet fluide !',
      corridor: 'Longueuil → UdeM',
      createdAt: '2026-11-27T10:00:00Z',
    },
  ]);
  assert.equal(withCustom.reviewCount, baseRecord.reviewCount + 1);
  assert.equal(withCustom.reviews[0]?.id, 'custom-1');
});

test('Live trip tracking computes remaining distance, ETA, and status phase along OSM coordinates', () => {
  const start = computeLiveTrackingMetrics({
    progress: 0,
    totalDistanceKm: 12,
    totalDurationMinutes: 20,
  });
  assert.equal(start.phase, 'pickup');
  assert.equal(start.progressPercent, 0);
  assert.equal(start.remainingKm, 12);
  assert.equal(start.remainingMinutes, 20);

  const mid = computeLiveTrackingMetrics({
    progress: 0.5,
    totalDistanceKm: 12,
    totalDurationMinutes: 20,
  });
  assert.equal(mid.phase, 'en_route');
  assert.equal(mid.progressPercent, 50);
  assert.equal(mid.remainingKm, 6);
  assert.equal(mid.remainingMinutes, 10);

  const arriving = computeLiveTrackingMetrics({
    progress: 0.9,
    totalDistanceKm: 12,
    totalDurationMinutes: 20,
  });
  assert.equal(arriving.phase, 'arriving');
  assert.equal(arriving.progressPercent, 90);

  const done = computeLiveTrackingMetrics({
    progress: 1,
    totalDistanceKm: 12,
    totalDurationMinutes: 20,
  });
  assert.equal(done.phase, 'arrived');
  assert.equal(done.remainingKm, 0);
  assert.equal(done.remainingMinutes, 0);
});

test('Adaptive onboarding inserts vehicle step for drivers/both and omits it for passengers', () => {
  const passengerSteps = getAdaptiveOnboardingSteps('passenger');
  assert.deepEqual(passengerSteps, ['role', 'school', 'profile']);
  assert.equal(passengerSteps.includes('vehicle'), false);

  const driverSteps = getAdaptiveOnboardingSteps('driver');
  assert.deepEqual(driverSteps, ['role', 'school', 'vehicle', 'profile']);

  const bothSteps = getAdaptiveOnboardingSteps('both');
  assert.deepEqual(bothSteps, ['role', 'school', 'vehicle', 'profile']);
});

test('Safety report case reference formatter outputs deterministic monospace IDs', () => {
  const offerRef = formatSafetyCaseReference('offer', 42, 1234000);
  assert.equal(offerRef, 'RM-OFF-42-1234');

  const msgRef = formatSafetyCaseReference('message', 9, 9876543210);
  assert.equal(msgRef, 'RM-MSG-9-6543');
});

test('groupSchoolsByCategory groups CSSDA institutions into secondary, cfp, and cea categories', () => {
  const groups = groupSchoolsByCategory(
    [
      { id: 1, name: "Centre l'Avenir (CEA)", institutionType: 'cea' },
      { id: 2, name: 'CFP des Moulins', institutionType: 'cfp' },
      { id: 3, name: 'École secondaire Armand-Corbeil', institutionType: 'secondary' },
      { id: 4, name: 'École secondaire Jean-Baptiste-Meilleur', institutionType: 'secondary' },
    ],
    'fr'
  );

  assert.equal(groups.length, 3);
  assert.equal(groups[0].key, 'secondary');
  assert.equal(groups[0].schools.length, 2);
  assert.equal(groups[1].key, 'cfp');
  assert.equal(groups[1].schools.length, 1);
  assert.equal(groups[2].key, 'cea');
  assert.equal(groups[2].schools.length, 1);
});

test('localizeSchoolName formats secondary schools, CFP and CEA in English when locale is en', () => {
  assert.equal(
    localizeSchoolName('École secondaire Armand-Corbeil', 'fr'),
    'École secondaire Armand-Corbeil'
  );
  assert.equal(
    localizeSchoolName('École secondaire Armand-Corbeil', 'en'),
    'Armand-Corbeil Secondary School'
  );
  assert.equal(
    localizeSchoolName('CFP des Moulins', 'en'),
    'Des Moulins Vocational Training Center (CFP)'
  );
  assert.equal(
    localizeSchoolName('CFP des Moulins — Édifice des Industries', 'en'),
    'Des Moulins Vocational Training Center (CFP) — Industries Building'
  );
  assert.equal(
    localizeSchoolName("Centre l'Avenir (CEA)", 'en'),
    "L'Avenir Adult Education Center (CEA)"
  );
});


