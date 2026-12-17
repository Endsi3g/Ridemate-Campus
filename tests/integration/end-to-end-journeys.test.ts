import test from 'node:test';
import assert from 'node:assert/strict';
import { MockApiClient } from '../../lib/mock/mock-client';
import { resetMockStore } from '../../lib/mock/store';
import { buildMontrealIso, getMontrealDateString } from '../../lib/ridemate-rules';

test('E2E-1: discovery filters, favorites undo cycle & corridor alert', async () => {
  resetMockStore();
  const api = new MockApiClient();

  await api.switchDemoPersona('nadia');
  const allOffers = await api.listPublicOffers();
  assert.ok(allOffers.length > 0, 'Public offers should be seeded');

  const filtered = await api.listPublicOffers({ campus: 'Riverains' });
  assert.ok(filtered.length > 0, 'Filtered CSSDA campus offers should exist');

  const targetId = filtered[0].id;
  await api.addFavorite(targetId);
  let favs = await api.listFavorites();
  assert.ok(favs.favoriteIds.includes(targetId));

  // Simulate remove + Undo re-add
  await api.removeFavorite(targetId);
  favs = await api.listFavorites();
  assert.equal(favs.favoriteIds.includes(targetId), false);

  await api.addFavorite(targetId);
  favs = await api.listFavorites();
  assert.ok(favs.favoriteIds.includes(targetId));

  // Create corridor alert & verify persistence
  const alert = await api.createCorridorAlert({
    origin: 'Gare Exo Repentigny',
    destination: 'CFP des Riverains',
    campus: 'Riverains',
  });
  const alerts = await api.listCorridorAlerts();
  assert.ok(alerts.some((a) => a.id === alert.id));
});

test('E2E-2: booking, two-way messaging, read receipts, ride completion, verified review & driver reply', async () => {
  resetMockStore();
  const api = new MockApiClient();

  const tomorrowStr = getMontrealDateString(new Date(Date.now() + 86_400_000));
  await api.switchDemoPersona('camille');
  const created = await api.createOffer({
    departure: 'Gare Exo Repentigny — Stationnement incitatif',
    destination: 'Centre de formation professionnelle des Riverains (CFPR)',
    departureTime: buildMontrealIso(tomorrowStr, '08:15'),
    seats: 2,
    description: 'Départ devant le panneau du stationnement incitatif.',
  });
  const offerId = created.offers[0].id;

  // Passenger Nadia requests 1 seat
  await api.switchDemoPersona('nadia');
  const reqRes = await api.createBookingRequest({
    offerId,
    seatsRequested: 1,
    meetingSpotId: 'main-dropoff',
    meetingSpotLabel: 'Gare Exo Repentigny — Stationnement incitatif',
    note: 'Bonjour Camille, est-ce que la place côté stationnement convient ?',
  });
  assert.equal(reqRes.booking.status, 'pending');

  const initialThread = await api.getMessages(reqRes.conversationId);
  assert.ok(
    initialThread.messages.some(
      (m) =>
        m.messageType === 'system_booking' &&
        m.systemMeta?.event === 'booking_requested'
    )
  );

  // Driver Camille accepts request -> atomic seat decrement 2 -> 1 & messages Nadia
  await api.switchDemoPersona('camille');
  const accepted = await api.transitionBooking(reqRes.booking.id, 'accept');
  assert.equal(accepted.booking.status, 'accepted');
  assert.equal(accepted.offer.seats, 1);

  await api.sendMessage(
    reqRes.conversationId,
    'Oui parfait Nadia, à demain 08:15 !'
  );

  // Nadia checks unread receipt, marks thread read, and replies
  await api.switchDemoPersona('nadia');
  await api.markConversationRead(reqRes.conversationId);
  const convsAfterRead = await api.listConversations();
  const thisConv = convsAfterRead.find((c) => c.id === reqRes.conversationId);
  assert.equal(thisConv?.unreadCount ?? 0, 0);

  await api.sendMessage(reqRes.conversationId, 'Merci beaucoup, à demain !');

  // Driver marks ride completed -> Passenger submits verified review -> Driver replies publicly
  await api.switchDemoPersona('camille');
  await api.markOfferCompleted(offerId);

  await api.switchDemoPersona('nadia');
  const reviewRes = await api.submitDriverReview({
    driverId: 102,
    bookingId: reqRes.booking.id,
    rating: 5,
    comment: 'Trajet très ponctuel et accueil chaleureux.',
  });
  assert.equal(reviewRes.review.rating, 5);

  await api.switchDemoPersona('camille');
  const replyRes = await api.replyToDriverReview({
    reviewId: reviewRes.review.id,
    reply: 'Merci Nadia, au plaisir !',
  });
  assert.equal(replyRes.review.driverReply, 'Merci Nadia, au plaisir !');

  const profile = await api.getDriverProfile(102, 'fr');
  assert.ok(
    profile?.reviews.some(
      (r) =>
        r.id === reviewRes.review.id &&
        r.driverReply === 'Merci Nadia, au plaisir !'
    )
  );
});

test('E2E-3: publish recurring series, edit notes, pause & resume cleanly', async () => {
  resetMockStore();
  const api = new MockApiClient();

  const tomorrowStr = getMontrealDateString(new Date(Date.now() + 86_400_000));
  await api.switchDemoPersona('alex');

  const created = await api.createOffer({
    departure: 'Terminus Terrebonne — Exo',
    destination: 'École secondaire Armand-Corbeil',
    departureTime: buildMontrealIso(tomorrowStr, '07:45'),
    seats: 3,
    description: 'Départ initial près du quai 2.',
    recurrenceDays: ['tue', 'thu'],
    weeksCount: 2,
  });
  assert.ok(created.offers.length >= 2);
  const firstOffer = created.offers[0];
  assert.ok(firstOffer.seriesId);

  const edited = await api.updateOffer({
    id: firstOffer.id,
    description: 'RDV mis à jour devant l’abribus nord.',
  });
  assert.equal(edited.offer.description, 'RDV mis à jour devant l’abribus nord.');

  const paused = await api.mutateOfferSeries({
    seriesId: firstOffer.seriesId!,
    scope: 'all',
    pivotOfferId: firstOffer.id,
    action: 'pause',
  });
  assert.ok(paused.affectedOffers.every((o) => Boolean(o.pausedAt)));

  const resumed = await api.mutateOfferSeries({
    seriesId: firstOffer.seriesId!,
    scope: 'all',
    pivotOfferId: firstOffer.id,
    action: 'resume',
  });
  assert.ok(resumed.affectedOffers.every((o) => o.pausedAt === null));
});

test('E2E-4: safety report caseRef, block filtering, zero-PII public authors & Law 25 export', async () => {
  resetMockStore();
  const api = new MockApiClient();

  const tomorrowStr = getMontrealDateString(new Date(Date.now() + 86_400_000));
  await api.switchDemoPersona('alex');
  const alexCreated = await api.createOffer({
    departure: 'Gare Exo Mascouche — Stationnement incitatif',
    destination: 'Centre de formation professionnelle des Moulins — Terrebonne',
    departureTime: buildMontrealIso(tomorrowStr, '08:30'),
    seats: 2,
    description: 'Trajet direct matin.',
  });
  const alexOfferId = alexCreated.offers[0].id;

  // Switch to Nadia: start a conversation, then report & block Alex (101)
  await api.switchDemoPersona('nadia');
  const convBeforeBlock = await api.startConversation({
    offerId: alexOfferId,
    initialMessage: 'Bonjour Alex, le départ est-il toujours maintenu ?',
  });

  const reportRes = await api.createReport({
    targetType: 'offer',
    targetId: alexOfferId,
    reason: 'inaccurate_info',
    details: 'Heure erronée sur l’annonce.',
  });
  assert.ok(reportRes.caseRef.startsWith('RM-'));

  await api.blockUser(101);
  const visibleOffers = await api.listPublicOffers();
  assert.equal(
    visibleOffers.some((o) => o.authorId === 101),
    false,
    'Blocked author rides must be hidden from discovery'
  );
  const convsWhileBlocked = await api.listConversations();
  assert.equal(
    convsWhileBlocked.some((c) => c.id === convBeforeBlock.conversationId),
    false,
    'Blocked user conversation must be hidden from inbox'
  );
  const threadWhileBlocked = await api.getMessages(convBeforeBlock.conversationId);
  assert.equal(threadWhileBlocked.isBlocked, true);
  assert.equal(
    threadWhileBlocked.messages.length,
    0,
    'Messages from blocked user must not be exposed'
  );
  assert.equal(
    await api.getDriverProfile(101, 'fr'),
    null,
    'Blocked user driver profile must return null'
  );
  const sessionWhileBlocked = await api.getSession();
  assert.ok(
    sessionWhileBlocked.blockedUsers.some((u) => u.id === 101),
    'Blocked user must appear in session blockedUsers list for unblocking'
  );

  // Unblocking restores conversations, messages, and driver profile
  await api.unblockUser(101);
  const convsAfterUnblock = await api.listConversations();
  assert.ok(
    convsAfterUnblock.some((c) => c.id === convBeforeBlock.conversationId),
    'Unblocked user conversation must be visible again'
  );
  const threadAfterUnblock = await api.getMessages(convBeforeBlock.conversationId);
  assert.equal(threadAfterUnblock.isBlocked, false);
  assert.ok(threadAfterUnblock.messages.length >= 1);
  assert.ok(await api.getDriverProfile(101, 'fr'));

  // Verify zero PII leaks on public offer authors
  for (const offer of visibleOffers) {
    const rawAuthor = offer.author as unknown as Record<string, unknown>;
    assert.equal(rawAuthor.schoolEmail, undefined);
    assert.equal(rawAuthor.licensePlate, undefined);
  }

  // Law 25 export succeeds with portable archive
  const archive = await api.exportPersonalData();
  assert.equal(
    archive.legalBasis,
    'Quebec Law 25 — Right to Data Portability'
  );
  assert.ok(archive.exportedAt);
});

test('E2E-5: categorized CSSDA schools lockdown & Law 25 privacy toggles enforcement', async () => {
  resetMockStore();
  const api = new MockApiClient();

  const schools = await api.listSchools();
  assert.equal(schools.length, 20);
  assert.ok(schools.every((s) => Boolean(s.category && s.nameFr && s.nameEn)));

  await api.switchDemoPersona('alex');
  await assert.rejects(
    () => api.registerSchool({ name: 'Établissement Externe' }),
    (err: unknown) => (err as { code?: string; status?: number }).code === 'school_creation_disabled'
  );

  // Alex enables strict Law 25 privacy flags and creates a ride
  const tomorrowStr = getMontrealDateString(new Date(Date.now() + 86_400_000));
  await api.updateProfile({
    showSchoolOnProfile: false,
    allowDirectMessages: false,
    sameSchoolOnly: true,
    hideAvatarPublicly: true,
    avatarUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
  });
  const created = await api.createOffer({
    departure: 'Gare Exo Repentigny',
    destination: 'CFP des Riverains (CFPR)',
    departureTime: buildMontrealIso(tomorrowStr, '08:15'),
    seats: 2,
    description: 'Trajet privé école uniquement.',
  });
  const offerId = created.offers[0].id;

  // Same-school viewer sees masked school ("CSSDA Vérifié") & masked avatar
  const selfView = await api.getOffer(offerId);
  assert.equal(selfView?.author.schoolName, 'CSSDA Vérifié');
  assert.equal(selfView?.author.avatarUrl, null);

  // Export includes privacySettings snapshot
  const exported = await api.exportPersonalData();
  assert.deepEqual(exported.privacySettings, {
    showSchoolOnProfile: false,
    allowDirectMessages: false,
    sameSchoolOnly: true,
    hideAvatarPublicly: true,
  });

  // Switch to Camille (different school: CFP des Moulins)
  await api.switchDemoPersona('camille');
  const camilleOffers = await api.listPublicOffers();
  assert.equal(
    camilleOffers.some((o) => o.id === offerId),
    false,
    'sameSchoolOnly ride must be hidden from members of other schools'
  );

  // Direct message attempt fails with 403 messages_disabled_by_user
  await assert.rejects(
    () => api.startConversation({ offerId, initialMessage: 'Bonjour !' }),
    (err: unknown) =>
      (err as { code?: string; status?: number }).code === 'messages_disabled_by_user'
  );
});
