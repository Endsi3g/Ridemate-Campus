import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriverLedgerCsv,
  buildMontrealIso,
  canDriverReviewPassenger,
  canTransitionTripPhase,
  computeCo2SavedKg,
  computeDriverReadiness,
  computeDynamicSaaqShare,
  computeRealDriverMetrics,
  computeSeatOccupancyGuard,
  computeWaypointDetourMinutes,
  detectScheduleConflict,
  evaluateNonProfitGuardrails,
  expandRecurringSeriesDates,
  getMontrealTimeString,
  isQuebecWinterTireSeason,
  maskLicensePlate,
  resolveVisibleLicensePlate,
  sortPickupSequence,
  summarizeDriverLedger,
} from '@/lib/ridemate-rules';

test('driver-rules: Quebec winter tire season detection (Dec 1 to Mar 15)', () => {
  assert.equal(isQuebecWinterTireSeason(new Date('2026-12-05T15:00:00Z')), true);
  assert.equal(isQuebecWinterTireSeason(new Date('2026-01-20T15:00:00Z')), true);
  assert.equal(isQuebecWinterTireSeason(new Date('2026-03-15T15:00:00Z')), true);
  assert.equal(isQuebecWinterTireSeason(new Date('2026-03-16T15:00:00Z')), false);
  assert.equal(isQuebecWinterTireSeason(new Date('2026-07-10T15:00:00Z')), false);
});

test('driver-rules: readiness score weights vehicle, email, SAAQ attestation, profile, and winter tires', () => {
  const winterDate = new Date('2026-01-15T15:00:00Z');
  const partial = computeDriverReadiness(
    {
      emailVerified: true,
      vehicleModel: 'Honda Civic 2022',
      driverAttestationAcceptedAt: null,
      winterTiresEquipped: false,
    },
    winterDate
  );
  assert.equal(partial.score, 50);
  assert.equal(partial.readyToPublish, true);
  assert.equal(partial.isWinterSeason, true);

  const full = computeDriverReadiness(
    {
      emailVerified: true,
      vehicleModel: 'Honda Civic 2022',
      driverAttestationAcceptedAt: '2026-01-10T10:00:00Z',
      bio: 'Conduite douce entre Longueuil et UdeM.',
      winterTiresEquipped: true,
    },
    winterDate
  );
  assert.equal(full.score, 100);
});

test('driver-rules: dynamic SAAQ share adapts to gas, hybrid, EV, free mode, and actual occupants without exceeding ceiling', () => {
  const gas3 = computeDynamicSaaqShare({
    distanceKm: 18,
    actualOccupants: 3,
    powertrain: 'gas',
    fuelLPer100Km: 8.2,
  });
  assert.equal(gas3.saaqCompliant, true);
  assert.ok(gas3.suggestedPerPassengerCad <= gas3.saaqCeilingPerPassengerCad);
  assert.ok(gas3.suggestedPerPassengerCad >= 0.5);

  const ev4 = computeDynamicSaaqShare({
    distanceKm: 20,
    actualOccupants: 4,
    powertrain: 'ev',
  });
  assert.equal(ev4.saaqCompliant, true);
  assert.ok(ev4.suggestedPerPassengerCad <= ev4.saaqCeilingPerPassengerCad);

  const freeRide = computeDynamicSaaqShare({
    distanceKm: 25,
    actualOccupants: 3,
    costShareMode: 'free',
  });
  assert.equal(freeRide.suggestedPerPassengerCad, 0);
  assert.equal(freeRide.estimatedOperatingCostCad, 0);

  assert.equal(computeCo2SavedKg(20, 2), 7.7);
});

test('driver-rules: non-profit guardrail blocks commercial wording & excess frequency, allows normal fuel share', () => {
  assert.equal(
    evaluateNonProfitGuardrails({
      description: 'Partage des frais d essence au metro Longueuil, depart ponctuel.',
      dailyPublishedCount: 2,
      weeklyPublishedCount: 8,
    }).allowed,
    true
  );

  const blockedWords = evaluateNonProfitGuardrails({
    description: 'Tarif fixe 20$ par personne, virement obligatoire avant le depart',
  });
  assert.equal(blockedWords.allowed, false);
  assert.equal(blockedWords.reason, 'commercial_language');

  const blockedFreq = evaluateNonProfitGuardrails({
    description: 'Trajet campus regulier',
    dailyPublishedCount: 6,
  });
  assert.equal(blockedFreq.allowed, false);
  assert.equal(blockedFreq.reason, 'non_profit_frequency_cap');
});

test('driver-rules: seat occupancy guard prevents overbooking and respects MAX_SEATS', () => {
  const cantDropBelowZero = computeSeatOccupancyGuard({
    currentFreeSeats: 0,
    initialSeats: 2,
    acceptedSeatsCount: 2,
    delta: -1,
  });
  assert.equal(cantDropBelowZero.allowed, false);
  assert.equal(cantDropBelowZero.reason, 'seat_capacity_conflict');
  assert.equal(cantDropBelowZero.occupancyPercent, 100);

  const addOne = computeSeatOccupancyGuard({
    currentFreeSeats: 1,
    initialSeats: 3,
    acceptedSeatsCount: 2,
    delta: 1,
  });
  assert.equal(addOne.allowed, true);
  assert.equal(addOne.nextFreeSeats, 2);
  assert.equal(addOne.nextTotalCapacity, 4);
  assert.equal(addOne.occupancyPercent, 50);

  const overCap = computeSeatOccupancyGuard({
    currentFreeSeats: 4,
    acceptedSeatsCount: 2,
    delta: 1,
  });
  assert.equal(overCap.allowed, false);
  assert.equal(overCap.reason, 'max_seats_reached');
});

test('driver-rules: schedule conflict detection flags departures within 90 minutes', () => {
  const existing = [
    {
      id: 10,
      departure: 'Longueuil',
      destination: 'UdeM',
      departureTime: '2026-09-10T11:45:00.000Z',
      status: 'open' as const,
    },
  ];
  const conflict = detectScheduleConflict('2026-09-10T12:30:00.000Z', existing);
  assert.equal(conflict.hasConflict, true);
  assert.equal(conflict.conflictingOffer?.diffMinutes, 45);

  const clear = detectScheduleConflict('2026-09-10T16:45:00.000Z', existing);
  assert.equal(clear.hasConflict, false);
});

test('driver-rules: recurring series preserves America/Toronto wall-clock across DST and generates linked returns', () => {
  // March 2026 DST in Montreal switches on Sunday March 8, 2026
  const occurrences = expandRecurringSeriesDates({
    baseDateStr: '2026-03-04', // Wednesday before DST
    timeStr: '07:45',
    weekdays: ['mon', 'wed'],
    weeksCount: 2,
    createReturnTrip: true,
    returnTime: '16:45',
  });

  assert.ok(occurrences.length >= 4);
  for (const occ of occurrences) {
    assert.equal(getMontrealTimeString(occ.outboundIso), '07:45');
    assert.ok(occ.returnIso);
    assert.equal(getMontrealTimeString(occ.returnIso!), '16:45');
    assert.ok(
      new Date(occ.returnIso!).getTime() > new Date(occ.outboundIso).getTime()
    );
  }
  assert.equal(getMontrealTimeString(buildMontrealIso('2026-11-05', '08:15')), '08:15');
});

test('driver-rules: waypoint detour & pickup sequence ordering', () => {
  const longueuil = { lat: 45.5252, lng: -73.5219 };
  const udem = { lat: 45.5017, lng: -73.6157 };
  const onRoute = { lat: 45.515, lng: -73.565 }; // near downtown bridge corridor
  const farDetour = { lat: 45.61, lng: -73.73 }; // Laval

  assert.ok(computeWaypointDetourMinutes(longueuil, udem, onRoute) <= 4);
  assert.ok(computeWaypointDetourMinutes(longueuil, udem, farDetour) >= 15);

  const sorted = sortPickupSequence(longueuil, udem, [
    { id: 'near-udem', lat: 45.505, lng: -73.605 },
    { id: 'near-longueuil', lat: 45.523, lng: -73.53 },
  ]);
  assert.equal(sorted[0].id, 'near-longueuil');
  assert.equal(sorted[1].id, 'near-udem');
});

test('driver-rules: trip phases, Law 25 license plate window, passenger review guard, metrics & CSV', () => {
  assert.equal(canTransitionTripPhase('scheduled', 'boarding'), true);
  assert.equal(canTransitionTripPhase('boarding', 'in_progress'), true);
  assert.equal(canTransitionTripPhase('in_progress', 'arrived'), true);
  assert.equal(canTransitionTripPhase('arrived', 'completed'), true);
  assert.equal(canTransitionTripPhase('completed', 'boarding'), false);

  assert.equal(maskLicensePlate('G42 K9B', false), 'G•••9B');
  assert.equal(maskLicensePlate('G42 K9B', true), 'G42 K9B');

  const now = new Date('2026-09-10T11:30:00.000Z');
  // 90 min before departure -> hidden
  assert.equal(
    resolveVisibleLicensePlate({
      plate: 'G42 K9B',
      isAcceptedPassenger: true,
      departureTime: '2026-09-10T13:00:00.000Z',
      tripPhase: 'scheduled',
      now,
    }),
    null
  );
  // 20 min before departure -> masked plate revealed to accepted passenger only
  assert.equal(
    resolveVisibleLicensePlate({
      plate: 'G42 K9B',
      isAcceptedPassenger: true,
      departureTime: '2026-09-10T11:50:00.000Z',
      tripPhase: 'scheduled',
      now,
    }),
    'G•••9B'
  );
  // Non-accepted passenger -> always hidden
  assert.equal(
    resolveVisibleLicensePlate({
      plate: 'G42 K9B',
      isAcceptedPassenger: false,
      departureTime: '2026-09-10T11:40:00.000Z',
      tripPhase: 'boarding',
      now,
    }),
    null
  );

  // Driver -> passenger review guard
  assert.equal(
    canDriverReviewPassenger({
      driverId: 102,
      bookingDriverId: 102,
      bookingStatus: 'completed',
      boardingStatus: 'onboard',
      alreadyReviewedByDriver: false,
    }).allowed,
    true
  );
  assert.equal(
    canDriverReviewPassenger({
      driverId: 102,
      bookingDriverId: 102,
      bookingStatus: 'completed',
      boardingStatus: 'no_show',
      alreadyReviewedByDriver: false,
    }).allowed,
    false
  );

  // Real metrics & ledger CSV
  const metrics = computeRealDriverMetrics({
    driverId: 102,
    offers: [
      { id: 1, authorId: 102, status: 'expired', completedAt: '2026-09-01T12:00:00Z' },
    ],
    bookings: [
      {
        driverId: 102,
        status: 'completed',
        createdAt: '2026-09-01T10:00:00Z',
        updatedAt: '2026-09-01T10:12:00Z',
      },
    ],
    reviews: [{ driverId: 102, rating: 5 }],
  });
  assert.equal(metrics.completedRides, 1);
  assert.equal(metrics.acceptanceRatePercent, 100);
  assert.equal(metrics.avgResponseMinutes, 12);
  assert.equal(metrics.rating, 5);

  const summary = summarizeDriverLedger([
    {
      id: 'l-1',
      driverId: 102,
      offerId: 1,
      corridor: 'Longueuil → UdeM',
      departureIso: '2026-09-01T11:45:00Z',
      completedAt: '2026-09-01T12:15:00Z',
      distanceKm: 18,
      seatsOffered: 3,
      onboardPassengers: 2,
      actualOccupants: 3,
      powertrain: 'gas',
      costShareMode: 'saaq_split',
      estimatedOperatingCostCad: 3.16,
      suggestedPerPassengerCad: 1,
      saaqCeilingPerPassengerCad: 1.44,
      co2SavedKg: 6.9,
      settledOffApp: true,
    },
  ]);
  assert.equal(summary.avgOccupancyPct, 67);
  assert.equal(summary.totalCo2Kg, 6.9);
  const csv = buildDriverLedgerCsv(
    [
      {
        id: 'l-1',
        driverId: 102,
        offerId: 1,
        corridor: 'Gare Exo Repentigny → CFP des Riverains',
        departureIso: '2026-09-01T11:45:00Z',
        completedAt: '2026-09-01T12:15:00Z',
        distanceKm: 18,
        seatsOffered: 3,
        onboardPassengers: 2,
        actualOccupants: 3,
        powertrain: 'gas',
        costShareMode: 'free',
        estimatedOperatingCostCad: 0,
        suggestedPerPassengerCad: 0,
        saaqCeilingPerPassengerCad: 0,
        co2SavedKg: 6.9,
        settledOffApp: true,
      },
    ],
    'fr'
  );
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.ok(csv.includes('Gare Exo Repentigny → CFP des Riverains'));
  assert.equal(csv.includes('$'), false);
  assert.equal(csv.includes('CAD'), false);
  assert.equal(csv.includes('SAAQ'), false);
});
