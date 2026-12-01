import test from 'node:test';
import assert from 'node:assert/strict';
import { MockApiClient } from '../../lib/mock/mock-client';
import {
  clearOfflineDriverQueue,
  enqueueOfflineDriverMutation,
  flushOfflineDriverQueue,
  listOfflineDriverMutations,
} from '../../lib/driver-offline-queue';
import {
  buildDriverLedgerCsv,
  buildMontrealIso,
  getMontrealDateString,
} from '../../lib/ridemate-rules';
import { ApiError } from '../../lib/api/types';

test('driver E2E mock: readiness, templates, non-profit guardrails, DST series, live cockpit, ledger, reviews & regulars', async () => {
  const api = new MockApiClient();
  await api.resetDemoData();
  clearOfflineDriverQueue();

  // 1. Switch to Alex (driver readiness 75%) and upgrade to 100%
  await api.switchDemoPersona('alex');
  const readinessRes = await api.updateDriverReadiness({
    vehicleModel: 'Mazda 3 2022',
    vehicleColor: 'Bleu',
    vehiclePowertrain: 'hybrid',
    fuelLPer100Km: 5.1,
    winterTiresEquipped: true,
    licensePlate: 'G42 K9B',
    driverAttestationAccepted: true,
    bio: 'Étudiant ponctuel en génie logiciel, trajets calmes vers le campus.',
  });
  assert.equal(readinessRes.readiness.score, 100);
  assert.equal(readinessRes.readiness.readyToPublish, true);

  // 2. Save, list & delete a ride template
  const tplRes = await api.saveRideTemplate({
    name: 'Matin Longueuil → UdeM',
    departure: 'Métro Longueuil–Université-de-Sherbrooke',
    destination: 'Pavillon Roger-Gaudry — Université de Montréal',
    departureLat: 45.5252,
    departureLng: -73.5219,
    destinationLat: 45.5017,
    destinationLng: -73.6157,
    defaultTime: '08:00',
    seats: 3,
    createReturnTrip: true,
    returnTime: '17:00',
    approvalMode: 'manual',
    costShareMode: 'saaq_split',
    waitWindowMinutes: 5,
    maxDetourMinutes: 5,
    campusOnly: false,
    maxBackSeatTwo: true,
    approvedMeetingSpots: [],
    ridePreferences: ['non_fumeur'],
    description: 'Départ devant le dépose-minute principal.',
  });
  assert.ok(tplRes.template.id);
  const templates = await api.listRideTemplates();
  assert.ok(templates.some((t) => t.id === tplRes.template.id));
  await api.deleteRideTemplate(tplRes.template.id);
  const templatesAfter = await api.listRideTemplates();
  assert.equal(
    templatesAfter.some((t) => t.id === tplRes.template.id),
    false
  );

  // 3. Corridor demand signal
  const demand = await api.getCorridorDemand({
    origin: 'Longueuil',
    destination: 'Université de Montréal',
  });
  assert.equal(typeof demand.matchingAlertsCount, 'number');
  assert.ok(Array.isArray(demand.suggestedSlots));

  // 4. Non-profit SAAQ guardrail blocks commercial language
  const tomorrowStr = getMontrealDateString(new Date(Date.now() + 86_400_000));
  const depIso = buildMontrealIso(tomorrowStr, '08:00');
  await assert.rejects(
    () =>
      api.createOffer({
        departure: 'Métro Longueuil',
        destination: 'Université de Montréal',
        departureTime: depIso,
        seats: 3,
        description: 'Service taxi tarif fixe 15$ cash only.',
      }),
    (err: unknown) => err instanceof ApiError && err.code === 'commercial_language'
  );

  // 5. Create a 2-week recurring series with linked return trips & mutate series
  const seriesRes = await api.createOffer({
    departure: 'Métro Longueuil–Université-de-Sherbrooke',
    destination: 'Pavillon Roger-Gaudry — Université de Montréal',
    departureLat: 45.5252,
    departureLng: -73.5219,
    destinationLat: 45.5017,
    destinationLng: -73.6157,
    departureTime: depIso,
    seats: 3,
    description: 'Trajet calme vers le pavillon principal.',
    recurrenceDays: ['mon', 'wed'],
    weeksCount: 2,
    createReturnTrip: true,
    returnTime: '17:15',
    approvalMode: 'manual',
    costShareMode: 'saaq_split',
    waitWindowMinutes: 5,
    maxDetourMinutes: 5,
  });
  assert.ok(seriesRes.offers.length >= 2);
  const seriesId = seriesRes.offers[0].seriesId;
  assert.ok(seriesId);

  const pauseRes = await api.mutateOfferSeries({
    seriesId: seriesId!,
    scope: 'all',
    pivotOfferId: seriesRes.offers[0].id,
    action: 'pause',
  });
  assert.ok(pauseRes.affectedOffers.every((o) => Boolean(o.pausedAt)));

  const resumeRes = await api.mutateOfferSeries({
    seriesId: seriesId!,
    scope: 'all',
    pivotOfferId: seriesRes.offers[0].id,
    action: 'resume',
  });
  assert.ok(resumeRes.affectedOffers.every((o) => o.pausedAt === null));

  // 6. Switch to Camille (owns imminent Offer #19 with 2 confirmed bookings: Alex #205 & Nadia #206)
  await api.switchDemoPersona('camille');
  const camilleOffers = await api.listMyOffers();
  const imminent = camilleOffers.find((o) => o.id === 19);
  assert.ok(imminent, 'Seed imminent Offer #19 must exist for Camille');

  // Overbooking guard: cannot decrease below 0 free seats
  const fullOffer = camilleOffers.find((o) => o.seats === 0);
  if (fullOffer) {
    await assert.rejects(
      () => api.adjustOfferSeats(fullOffer.id, -1),
      (err: unknown) => err instanceof ApiError
    );
  }

  // Group broadcast to confirmed passengers
  const broadcastRes = await api.broadcastToOfferPassengers({
    offerId: 19,
    body: 'Je suis au dépose-minute avec les feux de détresse.',
    kind: 'custom',
  });
  assert.ok(broadcastRes.sentCount >= 1);

  // 7. Offline queue: enqueue boarding + trip_phase while offline, then flush FIFO
  api.setResilienceConfig({ offlineMode: true });
  enqueueOfflineDriverMutation({
    offerId: 19,
    kind: 'trip_phase',
    payload: { nextPhase: 'boarding' },
  });
  enqueueOfflineDriverMutation({
    offerId: 19,
    kind: 'boarding',
    payload: { bookingId: 205, boardingStatus: 'onboard' },
  });
  assert.equal(listOfflineDriverMutations(19).length, 2);

  api.setResilienceConfig({ offlineMode: false });
  const flushRes = await flushOfflineDriverQueue(api, 19);
  assert.equal(flushRes.synced, 2);
  assert.equal(flushRes.conflicts.length, 0);
  assert.equal(listOfflineDriverMutations(19).length, 0);

  // 8. Complete live phases: boarding -> in_progress -> arrived -> completed (0 $ free CSSDA ledger)
  await api.updateTripPhase({ offerId: 19, nextPhase: 'in_progress' });
  await api.updateTripPhase({ offerId: 19, nextPhase: 'arrived' });
  const finishRes = await api.updateTripPhase({
    offerId: 19,
    nextPhase: 'completed',
    onboardBookingIds: [205, 206],
    settledOffApp: true,
  });
  assert.equal(finishRes.offer.tripPhase, 'completed');
  assert.ok(finishRes.ledgerEntry);
  assert.equal(finishRes.ledgerEntry!.costShareMode, 'free');
  assert.equal(finishRes.ledgerEntry!.suggestedPerPassengerCad, 0);

  // 9. Verify 0 $ impact ledger summary & UTF-8 BOM CSV export (zero monetary columns)
  const ledger = await api.listDriverLedger('all');
  assert.ok(ledger.entries.length >= 1);
  assert.ok(ledger.summary.totalKm > 0);
  const csv = buildDriverLedgerCsv(ledger.entries, 'fr');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.equal(csv.includes('$'), false);
  assert.equal(csv.includes('CAD'), false);
  assert.equal(csv.includes('SAAQ'), false);
  assert.ok(csv.includes('CO2'));

  // 10. Mutual passenger review + Regular Riders upsert/remove
  const paxReview = await api.submitPassengerReview({
    bookingId: 205,
    rating: 5,
    tags: ['punctual', 'respectful'],
    comment: 'Super ponctuel au métro Longueuil.',
  });
  assert.equal(paxReview.review.rating, 5);

  const regular = await api.upsertRegularRider({
    passengerId: 101,
    autoAccept: true,
  });
  assert.equal(regular.regular.autoAccept, true);
  const regularsList = await api.listRegularRiders();
  assert.ok(regularsList.some((r) => r.passengerId === 101));

  // 11. Driver public reply to a received review
  const camilleProfile = await api.getDriverProfile(102, 'fr');
  assert.ok(camilleProfile);
  assert.ok(camilleProfile!.reviews.length > 0);
  const targetRev = camilleProfile!.reviews.find((r) => !r.driverReply);
  if (targetRev) {
    const replyRes = await api.replyToDriverReview({
      reviewId: targetRev.id,
      reply: 'Merci beaucoup, au plaisir de refaire le trajet !',
    });
    assert.ok(replyRes.review.driverReply);
  }

  // 12. Waitlist flow: Nadia joins full offer waitlist, Camille promotes when seat opens
  await api.switchDemoPersona('camille');
  const fullSeed = await api.createOffer({
    departure: 'Station Montmorency — Laval',
    destination: 'Polytechnique Montréal',
    departureTime: buildMontrealIso(tomorrowStr, '09:30'),
    seats: 1,
    description: 'Trajet direct matin.',
  });
  const createdOfferId = fullSeed.offers[0].id;
  await api.updateOffer({ id: createdOfferId, status: 'full' });

  await api.switchDemoPersona('nadia');
  const waitEntry = await api.joinOfferWaitlist({
    offerId: createdOfferId,
    seatsRequested: 1,
    meetingSpotLabel: 'Entrée principale Montmorency',
  });
  assert.equal(waitEntry.entry.status, 'waiting');

  await api.switchDemoPersona('camille');
  await api.adjustOfferSeats(createdOfferId, 1);
  const promoted = await api.promoteWaitlistEntry(
    createdOfferId,
    waitEntry.entry.id
  );
  assert.equal(promoted.booking.status, 'accepted');
  assert.equal(promoted.booking.passengerId, 106);

  // 13. Law 25 export includes driver collections
  const exportData = await api.exportPersonalData();
  assert.ok(Array.isArray(exportData.driverLedger));
  assert.ok(Array.isArray(exportData.regularRiders));
  assert.ok(Array.isArray(exportData.rideTemplates));
});
