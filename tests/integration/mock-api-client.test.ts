import test from 'node:test';
import assert from 'node:assert/strict';
import { MockApiClient } from '@/lib/mock/mock-client';
import {
  migrateOrRecoverSnapshot,
  MOCK_STORE_VERSION,
  resetMockStore,
} from '@/lib/mock/store';
import { ApiError } from '@/lib/api/types';

test('I1: full passenger -> driver seat booking lifecycle (accept, full, cancel restore, complete, verified review)', async () => {
  resetMockStore();
  const api = new MockApiClient();

  // Start as Nadia (passenger)
  await api.switchDemoPersona('nadia');
  const offers = await api.listPublicOffers();
  const malikOffer = offers.find((o) => o.id === 2);
  assert.ok(malikOffer, 'Seeded Malik offer #2 should exist');
  assert.equal(malikOffer.seats, 2);

  // Request all 2 remaining seats
  const { booking, conversationId } = await api.createBookingRequest({
    offerId: 2,
    seatsRequested: 2,
    meetingSpotId: 'main-dropoff',
    meetingSpotLabel: 'Station Montmorency — Sortie principale',
    note: 'Bonjour Malik, je prends les 2 places !',
  });
  assert.equal(booking.status, 'pending');
  assert.ok(conversationId > 0);

  // Duplicate active booking on same offer is rejected
  await assert.rejects(
    () =>
      api.createBookingRequest({
        offerId: 2,
        seatsRequested: 1,
        meetingSpotId: 'main-dropoff',
        meetingSpotLabel: 'Montmorency',
        note: 'Second try',
      }),
    (err: unknown) =>
      err instanceof ApiError && err.code === 'duplicate_active_booking'
  );

  // Switch to Camille/Alex to confirm driver-only accept check fails for non-driver
  await api.switchDemoPersona('alex');
  await assert.rejects(
    () => api.transitionBooking(booking.id, 'accept'),
    (err: unknown) =>
      err instanceof ApiError && err.code === 'forbidden_driver_only'
  );

  // Switch back to Nadia -> test cancelling pending booking (no seat change)
  await api.switchDemoPersona('nadia');
  const cancelRes = await api.transitionBooking(booking.id, 'cancel');
  assert.equal(cancelRes.booking.status, 'cancelled');
  assert.equal(cancelRes.offer.seats, 2);

  // Now test Alex -> Camille pending booking #201 accepted by Camille!
  await api.switchDemoPersona('camille');
  const beforeOffer1 = await api.getOffer(1);
  assert.equal(beforeOffer1?.seats, 3);

  const acceptRes = await api.transitionBooking(201, 'accept');
  assert.equal(acceptRes.booking.status, 'accepted');
  assert.equal(acceptRes.offer.seats, 2);

  // System message was recorded in conversation #301
  const thread = await api.getMessages(301);
  assert.ok(
    thread.messages.some(
      (m) =>
        m.messageType === 'system_booking' &&
        m.systemMeta?.event === 'booking_accepted'
    )
  );

  // Mark offer #1 completed -> booking #201 moves to completed
  await api.markOfferCompleted(1);

  // Switch back to Alex -> can now publish ONE verified review for Camille!
  await api.switchDemoPersona('alex');
  const revRes = await api.submitDriverReview({
    driverId: 102,
    bookingId: 201,
    rating: 5,
    comment: 'Super ponctuelle et trajet très fluide.',
  });
  assert.equal(revRes.review.rating, 5);

  // Duplicate review for same booking is blocked
  await assert.rejects(
    () =>
      api.submitDriverReview({
        driverId: 102,
        bookingId: 201,
        rating: 4,
        comment: 'Second review should fail',
      }),
    (err: unknown) => err instanceof ApiError && err.code === 'already_reviewed'
  );
});

test('I2: accepted booking cancellation restores seats and reopens full offer', async () => {
  resetMockStore();
  const api = new MockApiClient();

  // Switch to Camille, reduce offer #1 to 1 seat, then accept Alex's booking #201 -> offer becomes full (0 seats)
  await api.switchDemoPersona('camille');
  await api.adjustOfferSeats(1, -1); // 2
  await api.adjustOfferSeats(1, -1); // 1
  const accepted = await api.transitionBooking(201, 'accept');
  assert.equal(accepted.offer.seats, 0);
  assert.equal(accepted.offer.status, 'full');

  // Alex cancels accepted booking -> offer reopens with 1 seat
  await api.switchDemoPersona('alex');
  const cancelled = await api.transitionBooking(201, 'cancel');
  assert.equal(cancelled.booking.status, 'cancelled');
  assert.equal(cancelled.offer.seats, 1);
  assert.equal(cancelled.offer.status, 'open');
});

test('I3: recurring and round-trip offer creation + Law 25 JSON export & erasure', async () => {
  resetMockStore();
  const api = new MockApiClient();

  await api.switchDemoPersona('alex');
  const tomorrow = new Date(Date.now() + 86_400_000);
  tomorrow.setHours(8, 0, 0, 0);

  const created = await api.createOffer({
    departure: 'Métro Longueuil–Université-de-Sherbrooke',
    destination: 'Pavillon Roger-Gaudry — Université de Montréal',
    departureTime: tomorrow.toISOString(),
    seats: 3,
    description: 'Trajet aller-retour test.',
    vehicleModel: 'Honda Fit 2020',
    createReturnTrip: true,
    returnTime: '17:00',
    recurrenceDays: ['mon', 'wed'],
  });
  assert.ok(created.offers.length >= 2, 'Should create outbound + return + recurring offers');
  assert.ok(created.offers[0].returnOfferId, 'Outbound should link to return offer');

  // Law 25 export contains user profile & offers
  const exported = await api.exportPersonalData();
  assert.equal(exported.legalBasis, 'Quebec Law 25 — Right to Data Portability');
  assert.ok(Array.isArray(exported.offers));

  // Law 25 account deletion releases Alex's accepted booking #202 on Sophie's offer #3 (3 -> 4 seats)
  const sophieBefore = await api.getOffer(3);
  assert.equal(sophieBefore?.seats, 3);
  await api.deleteAccount();
  const sophieAfter = await api.getOffer(3);
  assert.equal(sophieAfter?.seats, 4);
});

test('I4: resilience simulator (failNextRequest, offlineMode) and corrupted store migration', async () => {
  resetMockStore();
  const api = new MockApiClient();

  // Simulated transient failure fires once and auto-resets
  api.setResilienceConfig?.({ failNextRequest: true });
  await assert.rejects(
    () => api.addFavorite(2),
    (err: unknown) =>
      err instanceof ApiError && err.code === 'simulated_network_error'
  );
  // Next call succeeds cleanly
  const fav = await api.addFavorite(2);
  assert.equal(fav.saved, true);

  // Offline mode blocks mutations with isOffline=true
  api.setResilienceConfig?.({ offlineMode: true });
  await assert.rejects(
    () => api.removeFavorite(2),
    (err: unknown) => err instanceof ApiError && err.isOffline === true
  );
  api.setResilienceConfig?.({ offlineMode: false });

  // Corrupted or legacy v1 snapshot recovers cleanly to v3
  const recoveredFromV1 = migrateOrRecoverSnapshot({ version: 1, broken: true });
  assert.equal(recoveredFromV1.version, MOCK_STORE_VERSION);
  assert.ok(recoveredFromV1.schools.length >= 20);
  assert.ok(recoveredFromV1.offers.length >= 15);

  const recoveredFromNull = migrateOrRecoverSnapshot(null);
  assert.equal(recoveredFromNull.version, MOCK_STORE_VERSION);
});

test('I5: all valid email addresses accepted by default + CSSDA_ONLY_EMAILS=true domain gate and 20 CSSDA schools', async () => {
  resetMockStore();
  const api = new MockApiClient();

  const schools = await api.listSchools();
  assert.equal(schools.length, 20);
  assert.ok(schools.some((s) => s.name.includes('des Riverains')));
  assert.ok(schools.some((s) => s.name.includes('Félix-Leclerc')));

  // Default open mode accepts Gmail / any valid email address
  const gmailReq = await api.requestEmailVerification({
    email: 'stranger@gmail.com',
    locale: 'fr',
  });
  assert.ok(gmailReq.previewCode);
  const gmailVerified = await api.verifyEmailCode({
    email: 'stranger@gmail.com',
    code: gmailReq.previewCode!,
  });
  assert.equal(gmailVerified.user.emailVerified, true);
  assert.equal(gmailVerified.user.schoolEmail, 'stranger@gmail.com');

  // Strict CSSDA-only mode can be re-enabled via CSSDA_ONLY_EMAILS=true
  const prevCssdaOnly = process.env.CSSDA_ONLY_EMAILS;
  process.env.CSSDA_ONLY_EMAILS = 'true';
  try {
    await assert.rejects(
      () => api.requestEmailVerification({ email: 'other@gmail.com', locale: 'fr' }),
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 403 &&
        err.code === 'cssda_domain_required'
    );

    await assert.rejects(
      () => api.requestEmailVerification({ email: 'student@umontreal.ca', locale: 'fr' }),
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 403 &&
        err.code === 'cssda_domain_required'
    );
  } finally {
    if (prevCssdaOnly === undefined) {
      delete process.env.CSSDA_ONLY_EMAILS;
    } else {
      process.env.CSSDA_ONLY_EMAILS = prevCssdaOnly;
    }
  }

  const reqRes = await api.requestEmailVerification({
    email: 'nouveau.eleve@ele.cssda.gouv.qc.ca',
    locale: 'fr',
  });
  assert.ok(reqRes.previewCode);
  const verified = await api.verifyEmailCode({
    email: 'nouveau.eleve@ele.cssda.gouv.qc.ca',
    code: reqRes.previewCode!,
  });
  assert.equal(verified.user.emailVerified, true);
  assert.equal(verified.user.schoolEmail, 'nouveau.eleve@ele.cssda.gouv.qc.ca');
  assert.equal(verified.user.accountApprovalStatus, 'pending');
});

test('I6: direct in-app signup without Teams + admin acceptance for students and drivers', async () => {
  resetMockStore();
  const api = new MockApiClient();

  // 1. New driver signs up directly in-app (no Teams) -> starts pending
  const otpReq = await api.requestEmailVerification({
    email: 'nouveau.conducteur@ele.cssda.gouv.qc.ca',
    firstName: 'Sam',
    lastName: 'Gagnon',
    schoolId: 1,
    commuteRole: 'driver',
    registrationMode: 'signup',
    locale: 'fr',
  });
  assert.ok(otpReq.previewCode);

  const signedUp = await api.verifyEmailCode({
    email: 'nouveau.conducteur@ele.cssda.gouv.qc.ca',
    code: otpReq.previewCode!,
  });
  assert.equal(signedUp.user.firstName, 'Sam');
  assert.equal(signedUp.user.accountApprovalStatus, 'pending');
  assert.equal(signedUp.user.driverApprovalStatus, 'pending');

  // 2. While pending, publishing and booking are blocked cleanly
  const offers = await api.listPublicOffers();
  assert.ok(offers.length > 0);
  await assert.rejects(
    () =>
      api.createOffer({
        departure: 'Repentigny — Secteur Le Gardeur',
        destination: 'Centre de formation professionnelle des Riverains (CFPR)',
        departureTime: new Date(Date.now() + 86_400_000).toISOString(),
        seats: 2,
      }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.status === 403 &&
      err.code === 'account_approval_required'
  );
  await assert.rejects(
    () =>
      api.createBookingRequest({
        offerId: offers[0].id,
        seatsRequested: 1,
        meetingSpotId: 'main-dropoff',
        meetingSpotLabel: 'Dépose-minute principal',
        note: 'Bonjour!',
      }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.status === 403 &&
      err.code === 'account_approval_required'
  );

  // 3. Admin signs in and approves student first (driver still pending)
  const adminSession = await api.signInPilot('admin');
  assert.equal(adminSession.user.role, 'admin');

  const members = await api.listAdminMembers();
  const newMember = members.find(
    (m) => m.schoolEmail === 'nouveau.conducteur@ele.cssda.gouv.qc.ca'
  );
  assert.ok(newMember);
  assert.equal(newMember.accountApprovalStatus, 'pending');

  await api.updateAdminMemberApproval(newMember.id, {
    accountApprovalStatus: 'approved',
    driverApprovalStatus: 'pending',
  });

  // Switch back to Sam: booking now allowed, publishing still requires driver approval
  const samOtp2 = await api.requestEmailVerification({
    email: 'nouveau.conducteur@ele.cssda.gouv.qc.ca',
    locale: 'fr',
  });
  await api.verifyEmailCode({
    email: 'nouveau.conducteur@ele.cssda.gouv.qc.ca',
    code: samOtp2.previewCode!,
  });
  await assert.rejects(
    () =>
      api.createOffer({
        departure: 'Repentigny — Secteur Le Gardeur',
        destination: 'Centre de formation professionnelle des Riverains (CFPR)',
        departureTime: new Date(Date.now() + 86_400_000).toISOString(),
        seats: 2,
      }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.status === 403 &&
      err.code === 'driver_approval_required'
  );

  // 4. Admin approves driver -> publishing succeeds
  await api.signInPilot('admin');
  await api.updateAdminMemberApproval(newMember.id, {
    driverApprovalStatus: 'approved',
    approvalNote: 'Permis validé en personne',
  });
  const samOtp3 = await api.requestEmailVerification({
    email: 'nouveau.conducteur@ele.cssda.gouv.qc.ca',
    locale: 'fr',
  });
  await api.verifyEmailCode({
    email: 'nouveau.conducteur@ele.cssda.gouv.qc.ca',
    code: samOtp3.previewCode!,
  });
  const created = await api.createOffer({
    departure: 'Repentigny — Secteur Le Gardeur',
    destination: 'Centre de formation professionnelle des Riverains (CFPR)',
    departureTime: new Date(Date.now() + 86_400_000).toISOString(),
    seats: 2,
  });
  assert.equal(created.offers.length, 1);

  // 5. Admin pre-authorization accepts valid emails in default open mode and enforces CSSDA-only when enabled
  await api.signInPilot('admin');
  const prevCssdaOnly = process.env.CSSDA_ONLY_EMAILS;
  process.env.CSSDA_ONLY_EMAILS = 'true';
  try {
    await assert.rejects(
      () =>
        api.preauthorizeAdminMember({
          email: 'outside@gmail.com',
          firstName: 'Externe',
          commuteRole: 'passenger',
        }),
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 403 &&
        err.code === 'cssda_domain_required'
    );
  } finally {
    if (prevCssdaOnly === undefined) {
      delete process.env.CSSDA_ONLY_EMAILS;
    } else {
      process.env.CSSDA_ONLY_EMAILS = prevCssdaOnly;
    }
  }

  const preOpen = await api.preauthorizeAdminMember({
    email: 'ouvert.test@gmail.com',
    firstName: 'Maya',
    commuteRole: 'passenger',
  });
  assert.equal(preOpen.member.schoolEmail, 'ouvert.test@gmail.com');
  assert.equal(preOpen.member.accountApprovalStatus, 'approved');

  const pre = await api.preauthorizeAdminMember({
    email: 'preautorise.eleve@ele.cssda.gouv.qc.ca',
    firstName: 'Léo',
    lastName: 'Bélanger',
    schoolId: 1,
    commuteRole: 'both',
    approvalNote: 'Autorisé au secrétariat',
  });
  assert.equal(pre.created, true);
  assert.equal(pre.member.accountApprovalStatus, 'approved');
  assert.equal(pre.member.driverApprovalStatus, 'approved');

  // 6. Direct password signup & sign-in without OTP (rejects short/wrong passwords & duplicate signup)
  await api.signOut();
  await assert.rejects(
    () =>
      api.authenticateWithPassword({
        email: 'sans.otp@ele.cssda.ca',
        password: '123',
        registrationMode: 'signup',
        firstName: 'Nadia',
      }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.status === 400 &&
      err.code === 'invalid_password_format'
  );

  const createdMinimal = await api.authenticateWithPassword({
    email: 'camille.simple@ele.cssda.ca',
    password: 'MonMotDePasse2026',
    registrationMode: 'signup',
  });
  assert.equal(createdMinimal.user.firstName, 'Camille');
  assert.equal(createdMinimal.user.commuteRole, 'both');
  await api.signOut();

  const createdPw = await api.authenticateWithPassword({
    email: 'sans.otp@ele.cssda.ca',
    password: 'MonMotDePasse2026',
    registrationMode: 'signup',
    firstName: 'Nadia',
    commuteRole: 'passenger',
    locale: 'fr',
  });
  assert.equal(createdPw.user.firstName, 'Nadia');
  assert.equal(createdPw.user.accountApprovalStatus, 'pending');

  await api.signOut();
  await assert.rejects(
    () =>
      api.authenticateWithPassword({
        email: 'sans.otp@ele.cssda.ca',
        password: 'MauvaisMotDePasse',
        registrationMode: 'signin',
      }),
    (err: unknown) =>
      err instanceof ApiError &&
      err.status === 401 &&
      err.code === 'invalid_credentials'
  );

  const signedInPw = await api.authenticateWithPassword({
    email: 'sans.otp@ele.cssda.ca',
    password: 'MonMotDePasse2026',
    registrationMode: 'signin',
  });
  assert.equal(signedInPw.user.id, createdPw.user.id);
});

test('I8: dedicated password reset flow (OTP code, admin reset link token, and error cases)', async () => {
  resetMockStore();
  const api = new MockApiClient();

  // 1. Register user with a password
  const created = await api.authenticateWithPassword({
    email: 'reset.student@ele.cssda.ca',
    password: 'InitialPassword2026',
    registrationMode: 'signup',
    locale: 'fr',
  });
  await api.signOut();

  // 2. User-initiated reset via /auth/reset-password OTP flow
  const inspectExisting = await api.inspectPasswordReset({
    email: 'reset.student@ele.cssda.ca',
  });
  assert.equal(inspectExisting.mode, 'code');
  assert.equal(inspectExisting.setupRequired, false);

  const reqRes = await api.requestPasswordReset({
    email: 'reset.student@ele.cssda.ca',
    locale: 'fr',
  });
  assert.equal(reqRes.codeSent, true);
  assert.ok(reqRes.previewCode);

  await assert.rejects(
    () =>
      api.confirmPasswordReset({
        email: 'reset.student@ele.cssda.ca',
        password: 'NewPassword2026!',
        code: '000000',
      }),
    (err: unknown) =>
      err instanceof ApiError && err.status === 400 && err.code === 'invalid_code'
  );

  const confirmOtp = await api.confirmPasswordReset({
    email: 'reset.student@ele.cssda.ca',
    password: 'NewPassword2026!',
    code: reqRes.previewCode,
  });
  assert.equal(confirmOtp.ok, true);
  assert.equal(confirmOtp.user.id, created.user.id);

  await api.signOut();
  const signedInNew = await api.authenticateWithPassword({
    email: 'reset.student@ele.cssda.ca',
    password: 'NewPassword2026!',
    registrationMode: 'signin',
  });
  assert.equal(signedInNew.user.id, created.user.id);
  await api.signOut();

  // 3. Admin triggers password reset -> returns 1-click resetLink with signed token
  await api.switchDemoPersona('admin');
  const members = await api.listAdminMembers();
  const target = members.find(
    (m) => m.schoolEmail.toLowerCase() === 'reset.student@ele.cssda.ca'
  );
  assert.ok(target, 'Target member should be listed for admin');

  const adminResetRes = await api.updateAdminMemberApproval(target.id, {
    resetPassword: true,
  });
  assert.ok(adminResetRes.resetLink);
  const parsedLink = new URL(adminResetRes.resetLink, 'http://localhost');
  const resetToken = parsedLink.searchParams.get('token');
  assert.ok(resetToken, 'Admin resetLink should include a signed token');
  await api.signOut();

  // 4. Inspect token & reject bad token, then complete reset with valid token
  const badInspect = await api.inspectPasswordReset({
    token: 'invalid-token-123',
  });
  assert.equal(badInspect.valid, false);
  assert.equal(badInspect.reason, 'invalid_reset_token');

  const tokenInspect = await api.inspectPasswordReset({
    email: 'reset.student@ele.cssda.ca',
    token: resetToken,
  });
  assert.equal(tokenInspect.valid, true);
  assert.equal(tokenInspect.mode, 'token');

  const confirmToken = await api.confirmPasswordReset({
    email: 'reset.student@ele.cssda.ca',
    password: 'AdminLinkPassword2026!',
    token: resetToken,
  });
  assert.equal(confirmToken.ok, true);
  assert.equal(confirmToken.user.id, created.user.id);
});
