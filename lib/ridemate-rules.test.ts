import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBookingTransition,
  buildDriverLedgerCsv,
  buildPrefilledStarterMessage,
  buildRideIcsContent,
  calibrateCampusDrivingMinutes,
  canLeaveVerifiedReview,
  canStartConversation,
  classifyCancellationTiming,
  computeEffectiveOfferStatus,
  computeHaversineKm,
  estimateDrivingMinutes,
  estimateFuelShareCad,
  filterAndSortPublicOffers,
  findFallbackCityCoords,
  findMatchingSpotCoords,
  findSchoolBySlug,
  getSchoolSlug,
  isAuthorizedSchoolEmail,
  isCssdaEmail,
  isValidEmailAddress,
  QUEBEC_CAMPUS_SPOTS,
  sanitizePublicUser,
  sanitizeRidePreferences,
  sortFavoriteOffers,
  toggleFavoriteId,
  validateBookingRequest,
  validateOfferInput,
  validatePhotoDataUrl,
} from './ridemate-rules';
import {
  computeAverageRating,
  getDriverTrackRecord,
} from './driver-track-record';
import {
  computeLiveTrackingMetrics,
  decodeEncodedPolylineToLngLat,
} from './route-client';
import { DICTIONARY, formatRideTime24 } from './i18n';
import {
  formatSafetyCaseReference,
  getAdaptiveOnboardingSteps,
} from './motion-presets';
import { SEED_SCHOOLS } from './mock/seed-data';

test('F1: strictly authorizes CSSDA domains (@ele.cssda.ca, @cssda.ca, @ele.cssda.gouv.qc.ca, @cssda.gouv.qc.ca) and rejects external domains', () => {
  assert.equal(isCssdaEmail('camille.tremblay@ele.cssda.gouv.qc.ca'), true);
  assert.equal(isCssdaEmail('marc.gagnon@cssda.gouv.qc.ca'), true);
  assert.equal(isCssdaEmail('alex.roy@ele.cssda.ca'), true);
  assert.equal(isCssdaEmail('direction@cssda.ca'), true);
  assert.equal(isCssdaEmail('student@umontreal.ca'), false);
  assert.equal(isCssdaEmail('stranger@gmail.com'), false);
  assert.equal(isCssdaEmail('spoof@cssda.gouv.qc.ca.evil.com'), false);
  assert.equal(isCssdaEmail('spoof@cssda.ca.evil.com'), false);
  assert.equal(isCssdaEmail('not-an-email'), false);

  assert.equal(isAuthorizedSchoolEmail('camille.tremblay@ele.cssda.gouv.qc.ca').valid, true);
  assert.equal(isAuthorizedSchoolEmail('marc.gagnon@cssda.gouv.qc.ca').valid, true);
  assert.equal(isAuthorizedSchoolEmail('alex.roy@ele.cssda.ca').valid, true);
  assert.equal(isAuthorizedSchoolEmail('direction@cssda.ca').valid, true);
  assert.equal(isAuthorizedSchoolEmail('stranger@gmail.com').valid, false);
  assert.equal(isAuthorizedSchoolEmail('student@umontreal.ca').valid, false);
  assert.equal(isAuthorizedSchoolEmail('not-an-email').valid, false);
  assert.equal(isAuthorizedSchoolEmail('admin@cssda.gouv.qc.ca').isAdminOverride, true);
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

test('F6 & F11: builds bilingual 0 $ prefilled starter messages (zero cost-sharing mention)', () => {
  const fr = buildPrefilledStarterMessage('fr', {
    driverFirstName: 'Camille',
    departure: 'Gare Exo Repentigny',
    destination: 'CFP des Riverains — Repentigny',
    departureTime: '2026-11-28T08:15:00',
  });
  assert.ok(fr.includes('Bonjour Camille'));
  assert.equal(fr.includes('partage des frais'), false);
  assert.equal(fr.includes('$'), false);

  const en = buildPrefilledStarterMessage('en', {
    driverFirstName: 'Camille',
    departure: 'Repentigny Exo Station',
    destination: 'CFP des Riverains — Repentigny',
    departureTime: '2026-11-28T08:15:00',
  });
  assert.ok(en.includes('Hi Camille'));
  assert.equal(en.includes('cost sharing'), false);
  assert.equal(en.includes('$'), false);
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

test('Driver star ratings & public track record stay honest (no fabricated ratings)', () => {
  const sampleReviews = [
    {
      id: 'r1',
      driverId: 101,
      reviewerName: 'Marc',
      reviewerSchool: 'Polytechnique Montréal',
      rating: 5,
      comment: 'Ponctuelle',
      corridor: 'Longueuil → UdeM',
      createdAt: '2026-11-27T10:00:00Z',
    },
    {
      id: 'r2',
      driverId: 101,
      reviewerName: 'Lea',
      reviewerSchool: 'HEC Montréal',
      rating: 4,
      comment: 'Très bien',
      corridor: 'Longueuil → UdeM',
      createdAt: '2026-11-28T10:00:00Z',
    },
    {
      id: 'r3',
      driverId: 101,
      reviewerName: 'Sam',
      reviewerSchool: 'UdeM',
      rating: 5,
      comment: 'Parfait',
      corridor: 'Longueuil → UdeM',
      createdAt: '2026-11-29T10:00:00Z',
    },
  ];
  assert.equal(computeAverageRating(sampleReviews), 4.7);
  assert.equal(computeAverageRating([]), 0);

  const newDriver = {
    id: 999,
    firstName: 'Camille',
    schoolName: 'Université de Montréal',
    emailVerified: true,
    completedRides: 0,
  };
  const honestNew = getDriverTrackRecord(newDriver, [], [], 'fr');
  assert.equal(honestNew.isNewDriver, true);
  assert.equal(honestNew.rating, null);
  assert.equal(honestNew.reviewCount, 0);

  const withReviews = getDriverTrackRecord(newDriver, [], sampleReviews, 'fr');
  assert.equal(withReviews.reviewCount, 3);
  assert.equal(withReviews.rating, 4.7);
});

test('Live trip tracking computes remaining distance, ETA, and status phase along OSM coordinates', () => {
  const start = computeLiveTrackingMetrics(20, 12, 0);
  assert.equal(start.status, 'boarding');
  assert.equal(start.remainingKm, 12);
  assert.equal(start.remainingMinutes, 20);

  const mid = computeLiveTrackingMetrics(20, 12, 0.5);
  assert.equal(mid.status, 'en_route');
  assert.equal(mid.remainingKm, 6);
  assert.equal(mid.remainingMinutes, 10);

  const arriving = computeLiveTrackingMetrics(20, 12, 0.9);
  assert.equal(arriving.status, 'approaching');

  const done = computeLiveTrackingMetrics(20, 12, 1);
  assert.equal(done.status, 'arrived');
  assert.equal(done.remainingKm, 0);
  assert.equal(done.remainingMinutes, 0);
});

test('Phase 2: booking state machine enforces permissions, atomic seats, early/late cancellation & verified reviews', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  const soon = new Date('2026-12-01T11:00:00Z'); // 60 min away -> late
  const later = new Date('2026-12-01T18:00:00Z'); // 8 hours away -> early

  assert.equal(classifyCancellationTiming(soon, now), 'late');
  assert.equal(classifyCancellationTiming(later, now), 'early');

  // Cannot book own offer
  assert.equal(
    validateBookingRequest({
      offerAuthorId: 10,
      passengerId: 10,
      offerStatus: 'open',
      offerSeats: 2,
      departureTime: later,
      seatsRequested: 1,
      hasActiveBookingForOffer: false,
      isBlockedEitherWay: false,
      now,
    }).reason,
    'cannot_book_own_offer'
  );

  // Driver accepts 2-seat request on 2-seat offer -> seats=0, status='full'
  const accepted = applyBookingTransition({
    action: 'accept',
    actorId: 10,
    driverId: 10,
    passengerId: 20,
    currentBookingStatus: 'pending',
    seatsRequested: 2,
    currentOfferSeats: 2,
    currentOfferStatus: 'open',
    departureTime: later,
    now,
  });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.nextOfferSeats, 0);
  assert.equal(accepted.nextOfferStatus, 'full');

  // Late passenger cancellation restores 2 seats & reopens full offer
  const cancelledLate = applyBookingTransition({
    action: 'cancel',
    actorId: 20,
    driverId: 10,
    passengerId: 20,
    currentBookingStatus: 'accepted',
    seatsRequested: 2,
    currentOfferSeats: 0,
    currentOfferStatus: 'full',
    departureTime: soon,
    now,
  });
  assert.equal(cancelledLate.ok, true);
  assert.equal(cancelledLate.cancellationKind, 'late');
  assert.equal(cancelledLate.nextOfferSeats, 2);
  assert.equal(cancelledLate.nextOfferStatus, 'open');

  // Verified review rules
  assert.equal(
    canLeaveVerifiedReview({
      reviewerId: 10,
      driverId: 10,
      hasCompletedBookingWithDriver: true,
      alreadyReviewedBooking: false,
    }).reason,
    'cannot_review_self'
  );
  assert.equal(
    canLeaveVerifiedReview({
      reviewerId: 20,
      driverId: 10,
      hasCompletedBookingWithDriver: true,
      alreadyReviewedBooking: false,
    }).allowed,
    true
  );
});

test('Phase 3: CSSDA spot catalog (Riverains & Félix-Leclerc), polyline decoder, .ics export, 0 $ CSV & i18n zero-pluralization', () => {
  const est = estimateFuelShareCad(14.7, 3);
  assert.equal(est.distanceKm, 14.7);
  assert.ok(est.perPassengerCad >= 1 && est.perPassengerCad <= 5);

  // CSSDA catalog contains all verified establishments including CFP des Riverains & Félix-Leclerc
  assert.ok(
    QUEBEC_CAMPUS_SPOTS.some(
      (s) =>
        s.shortLabel.includes('CFP des Riverains') ||
        s.label.includes('des Riverains')
    )
  );
  assert.ok(QUEBEC_CAMPUS_SPOTS.some((s) => s.label.includes('Félix-Leclerc')));

  // Short, generic, city-only, or street-address queries must NOT hijack spot matching
  assert.equal(findMatchingSpotCoords('de'), null);
  assert.equal(findMatchingSpotCoords('centre'), null);
  assert.equal(findMatchingSpotCoords('Terrebonne'), null);
  assert.equal(findMatchingSpotCoords('Repentigny'), null);
  assert.equal(findMatchingSpotCoords('150, rue Notre-Dame, Repentigny'), null);
  assert.equal(findMatchingSpotCoords('250, boul. Louis-Philippe-Picard'), null);

  assert.deepEqual(findMatchingSpotCoords('CFP des Riverains'), {
    lat: 45.7635,
    lng: -73.4338,
  });
  assert.deepEqual(findMatchingSpotCoords('Félix-Leclerc'), {
    lat: 45.7912,
    lng: -73.412,
  });
  assert.deepEqual(
    findMatchingSpotCoords('École secondaire Félix-Leclerc — Entrée avant'),
    { lat: 45.7912, lng: -73.412 }
  );
  assert.deepEqual(findFallbackCityCoords('123 Rue Exemple, Montréal, QC'), {
    lat: 45.5017,
    lng: -73.5673,
  });
  assert.deepEqual(findFallbackCityCoords('500 Boul. René-Lévesque, Mascouche'), {
    lat: 45.7454,
    lng: -73.6006,
  });

  // Encoded polyline decoding
  const decoded = decodeEncodedPolylineToLngLat('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.equal(decoded.length, 3);

  // i18n 0-pluralization fixed
  assert.equal(DICTIONARY.en.offers.seatsLabel(0), 'Full (0 seats)');
  assert.equal(DICTIONARY.fr.favorites.countLabel(0), '0 trajet sauvegardé');
  assert.ok(formatRideTime24('2026-12-01T13:30:00Z', 'fr').includes('h'));

  // Driver ledger CSV has zero monetary columns
  const csv = buildDriverLedgerCsv(
    [
      {
        id: 'led-cssda',
        driverId: 102,
        offerId: 7,
        corridor: 'Gare Exo Repentigny → CFP des Riverains',
        departureIso: '2026-12-02T12:45:00Z',
        completedAt: '2026-12-02T13:10:00Z',
        distanceKm: 10,
        seatsOffered: 3,
        onboardPassengers: 2,
        actualOccupants: 3,
        powertrain: 'gas',
        costShareMode: 'free',
        estimatedOperatingCostCad: 0,
        suggestedPerPassengerCad: 0,
        saaqCeilingPerPassengerCad: 0,
        co2SavedKg: 3.8,
        settledOffApp: true,
      },
    ],
    'fr'
  );
  assert.equal(csv.includes('$'), false);
  assert.equal(csv.includes('CAD'), false);
  assert.equal(csv.includes('SAAQ'), false);

  // .ics calendar export contains standard VEVENT fields
  const ics = buildRideIcsContent(
    {
      id: 7,
      authorId: 102,
      departure: 'Gare Exo Repentigny',
      destination: 'CFP des Riverains — Repentigny',
      departureLat: 45.7641,
      departureLng: -73.4576,
      destinationLat: 45.7365,
      destinationLng: -73.4494,
      departureTime: '2026-12-02T12:45:00Z',
      seats: 2,
      description: 'Dépose-minute principal',
      vehicleModel: 'Honda Civic 2022',
      vehicleColor: 'Gris',
      photoUrl: null,
      ridePreferences: [],
      status: 'open',
      createdAt: '2026-12-01T10:00:00Z',
      author: { id: 102, firstName: 'Camille', schoolName: 'CFP des Riverains' },
    },
    'fr'
  );
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('UID:ridemate-offer-7@ridemate.cssda'));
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

test('CSSDA schools expose 20 unique deterministic slugs and resolve via findSchoolBySlug', () => {
  assert.equal(SEED_SCHOOLS.length, 20);
  const slugs = SEED_SCHOOLS.map((s) => getSchoolSlug(s));
  assert.equal(new Set(slugs).size, 20);
  for (const school of SEED_SCHOOLS) {
    const slug = getSchoolSlug(school);
    assert.ok(slug.length > 5 && !slug.includes('--'));
    assert.equal(findSchoolBySlug(SEED_SCHOOLS, slug)?.id, school.id);
    assert.equal(findSchoolBySlug(SEED_SCHOOLS, String(school.id))?.id, school.id);
  }
  assert.equal(findSchoolBySlug(SEED_SCHOOLS, 'ecole-inexistante'), null);
});


