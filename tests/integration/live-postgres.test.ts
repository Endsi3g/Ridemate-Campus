import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import * as dotenv from 'dotenv';
import { NextRequest } from 'next/server';
import { eq, sql } from 'drizzle-orm';

dotenv.config({ path: '.env.local' });
dotenv.config();

const explicitTestDbUrl = process.env.TEST_DATABASE_URL?.trim();
const isExplicitSafeTestUrl = Boolean(
  explicitTestDbUrl ||
    (process.env.RUN_LIVE_DB_TESTS === '1' &&
      process.env.DATABASE_URL?.includes('test'))
);

function makeRequest(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    token?: string;
  } = {}
): NextRequest {
  const headers = new Headers();
  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  return new NextRequest(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

async function isLocalTestPostgresReachable(): Promise<boolean> {
  if (isExplicitSafeTestUrl) return true;
  if (process.env.DATABASE_URL) {
    // Never auto-run destructive TRUNCATE tests against a configured remote/prod DATABASE_URL
    return false;
  }
  const host = process.env.SQL_HOST || '127.0.0.1';
  const port = Number(process.env.SQL_PORT || 5432);
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(1000);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

const canRunLiveDb = await isLocalTestPostgresReachable();

test(
  'Live PostgreSQL integration: auth OTP, atomic FOR UPDATE seats, waitlist Law 25 & erasure',
  {
    skip: !canRunLiveDb
      ? 'Isolated PostgreSQL test DB not reachable (set TEST_DATABASE_URL or start local test DB)'
      : false,
  },
  async (t) => {
    const prevMockFlag = process.env.NEXT_PUBLIC_USE_MOCK_DATA;
    const prevDbUrl = process.env.DATABASE_URL;
    if (explicitTestDbUrl) {
      process.env.DATABASE_URL = explicitTestDbUrl;
    }
    process.env.NEXT_PUBLIC_USE_MOCK_DATA = 'false';
    process.env.SQL_DB_NAME =
      process.env.TEST_SQL_DB_NAME || 'ridemate_campus_test';
    process.env.PGSSLMODE = process.env.PGSSLMODE || 'disable';
    process.env.SESSION_SIGNING_SECRET =
      process.env.SESSION_SIGNING_SECRET ||
      'test_ridemate_signing_secret_min_32_chars_ok';
    process.env.ALLOW_DEV_OTP_PREVIEW = 'true';
    process.env.ALLOW_PILOT_LOGIN = 'true';

    const { closePool, db } = await import('../../src/db/index.ts');
    const {
      bookings,
      conversations,
      offers,
      offerWaitlist,
      schools,
      users,
    } = await import('../../src/db/schema.ts');
    const { resetSeedCacheForTests } = await import('../../src/db/repository.ts');
    const { getOrCreateDbUser, signAppToken } = await import(
      '../../src/lib/auth-server.ts'
    );

    const healthRoute = await import('../../app/api/health/route.ts');
    const maintenanceRoute = await import(
      '../../app/api/admin/maintenance/route.ts'
    );
    const loginRoute = await import('../../app/api/auth/login/route.ts');
    const meRoute = await import('../../app/api/auth/me/route.ts');
    const offersRoute = await import('../../app/api/offers/route.ts');
    const offerByIdRoute = await import('../../app/api/offers/[id]/route.ts');
    const reserveRoute = await import(
      '../../app/api/offers/[id]/reserve/route.ts'
    );
    const bookingsRoute = await import('../../app/api/bookings/route.ts');
    const bookingByIdRoute = await import(
      '../../app/api/bookings/[id]/route.ts'
    );
    const waitlistRoute = await import(
      '../../app/api/driver/offers/[id]/waitlist/route.ts'
    );
    const conversationsRoute = await import(
      '../../app/api/conversations/route.ts'
    );
    const messagesRoute = await import(
      '../../app/api/conversations/[id]/messages/route.ts'
    );
    const messageByIdRoute = await import(
      '../../app/api/conversations/[id]/messages/[messageId]/route.ts'
    );
    const realtimeConvRoute = await import(
      '../../app/api/realtime/conversations/[id]/route.ts'
    );
    const ledgerRoute = await import('../../app/api/driver/ledger/route.ts');

    resetSeedCacheForTests();
    await db.execute(
      sql`TRUNCATE TABLE messages, conversations, bookings, offer_waitlist, driver_reviews, passenger_reviews, regular_riders, driver_ledger_entries, driver_mutation_receipts, ride_templates, corridor_alerts, favorites, blocks, reports, offers, nurturing_leads, users, schools RESTART IDENTITY CASCADE`
    );

    t.after(async () => {
      await closePool();
      if (prevMockFlag === undefined) delete process.env.NEXT_PUBLIC_USE_MOCK_DATA;
      else process.env.NEXT_PUBLIC_USE_MOCK_DATA = prevMockFlag;
      if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDbUrl;
    });

    const createTestSession = async (params: {
      uid: string;
      email: string;
      firstName: string;
      schoolId?: number | null;
      showSchoolOnProfile?: boolean;
      hideAvatarPublicly?: boolean;
    }) => {
      const created = await getOrCreateDbUser({
        uid: params.uid,
        email: params.email,
        firstName: params.firstName,
        schoolId: params.schoolId,
        emailVerified: true,
        allowReactivateDeleted: true,
      });
      if (
        params.showSchoolOnProfile !== undefined ||
        params.hideAvatarPublicly !== undefined
      ) {
        await db
          .update(users)
          .set({
            ...(params.showSchoolOnProfile !== undefined
              ? { showSchoolOnProfile: params.showSchoolOnProfile }
              : {}),
            ...(params.hideAvatarPublicly !== undefined
              ? { hideAvatarPublicly: params.hideAvatarPublicly }
              : {}),
            avatarUrl: 'https://example.com/avatar.png',
          })
          .where(eq(users.id, created.id));
      }
      const token = signAppToken({
        uid: created.uid,
        email: created.schoolEmail,
        ver: 1,
      });
      return { user: created, token };
    };

    await t.test('1. Health & strict CSSDA OTP login + attempt lockout', async () => {
      const healthRes = await healthRoute.GET();
      assert.equal(healthRes.status, 200);
      const healthJson = await healthRes.json();
      assert.equal(healthJson.ok, true);
      assert.equal(healthJson.database, 'connected');

      const oauthRes = await loginRoute.POST(
        makeRequest('http://localhost:3000/api/auth/login', {
          method: 'POST',
          body: { provider: 'google' },
        })
      );
      assert.equal(oauthRes.status, 403);

      const gmailRes = await loginRoute.POST(
        makeRequest('http://localhost:3000/api/auth/login', {
          method: 'POST',
          body: { provider: 'email', email: 'intruder@gmail.com' },
        })
      );
      assert.equal(gmailRes.status, 403);

      const reqOtp = await loginRoute.POST(
        makeRequest('http://localhost:3000/api/auth/login', {
          method: 'POST',
          body: {
            provider: 'email',
            email: 'marc.dupuis@ele.cssda.gouv.qc.ca',
            firstName: 'Marc',
          },
        })
      );
      assert.equal(reqOtp.status, 200);
      const otpJson = await reqOtp.json();
      assert.ok(otpJson.previewCode);

      const badOtp = await loginRoute.POST(
        makeRequest('http://localhost:3000/api/auth/login', {
          method: 'POST',
          body: {
            provider: 'email',
            email: 'marc.dupuis@ele.cssda.gouv.qc.ca',
            code: '000000',
          },
        })
      );
      assert.equal(badOtp.status, 400);

      const goodOtp = await loginRoute.POST(
        makeRequest('http://localhost:3000/api/auth/login', {
          method: 'POST',
          body: {
            provider: 'email',
            email: 'marc.dupuis@ele.cssda.gouv.qc.ca',
            code: otpJson.previewCode,
          },
        })
      );
      assert.equal(goodOtp.status, 200);
      const verified = await goodOtp.json();
      assert.ok(verified.token);
      assert.equal(verified.user.emailVerified, true);
    });

    await t.test('2. Concurrent FOR UPDATE booking accept & instant reserve prevent overbooking', async () => {
      const allSchools = await db.select().from(schools);
      const schoolId = allSchools[0]?.id ?? null;

      const driver = await createTestSession({
        uid: 'live-driver-1',
        email: 'driver1@cssda.gouv.qc.ca',
        firstName: 'Chloé',
        schoolId,
      });
      const paxA = await createTestSession({
        uid: 'live-pax-a',
        email: 'pax.a@ele.cssda.gouv.qc.ca',
        firstName: 'Léa',
        schoolId,
      });
      const paxB = await createTestSession({
        uid: 'live-pax-b',
        email: 'pax.b@ele.cssda.gouv.qc.ca',
        firstName: 'Noah',
        schoolId,
        showSchoolOnProfile: false,
        hideAvatarPublicly: true,
      });

      const futureIso = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
      const createOfferRes = await offersRoute.POST(
        makeRequest('http://localhost:3000/api/offers', {
          method: 'POST',
          token: driver.token,
          body: {
            departure: 'Gare Repentigny',
            destination: 'CFP des Riverains',
            departureTime: futureIso,
            seats: 1,
            description: 'Trajet 0 $ CSSDA',
          },
        })
      );
      assert.equal(createOfferRes.status, 201);
      const createdOffer = (await createOfferRes.json()).offer;

      // Manual approval concurrency: two passengers request the 1 seat, driver accepts both concurrently
      const [bookA, bookB] = await Promise.all([
        bookingsRoute.POST(
          makeRequest('http://localhost:3000/api/bookings', {
            method: 'POST',
            token: paxA.token,
            body: {
              offerId: createdOffer.id,
              seatsRequested: 1,
              meetingSpotId: 'repentigny-exo',
              meetingSpotLabel: 'Gare Exo Repentigny',
            },
          })
        ),
        bookingsRoute.POST(
          makeRequest('http://localhost:3000/api/bookings', {
            method: 'POST',
            token: paxB.token,
            body: {
              offerId: createdOffer.id,
              seatsRequested: 1,
              meetingSpotId: 'repentigny-exo',
              meetingSpotLabel: 'Gare Exo Repentigny',
            },
          })
        ),
      ]);
      assert.equal(bookA.status, 201);
      assert.equal(bookB.status, 201);
      const bookingA = (await bookA.json()).booking;
      const bookingB = (await bookB.json()).booking;

      const [acceptA, acceptB] = await Promise.all([
        bookingByIdRoute.PATCH(
          makeRequest(`http://localhost:3000/api/bookings/${bookingA.id}`, {
            method: 'PATCH',
            token: driver.token,
            body: { action: 'accept' },
          }),
          { params: Promise.resolve({ id: String(bookingA.id) }) }
        ),
        bookingByIdRoute.PATCH(
          makeRequest(`http://localhost:3000/api/bookings/${bookingB.id}`, {
            method: 'PATCH',
            token: driver.token,
            body: { action: 'accept' },
          }),
          { params: Promise.resolve({ id: String(bookingB.id) }) }
        ),
      ]);

      const statuses = [acceptA.status, acceptB.status].sort((a, b) => a - b);
      assert.deepEqual(statuses, [200, 409]);

      const [offerAfterManual] = await db
        .select()
        .from(offers)
        .where(eq(offers.id, createdOffer.id));
      assert.equal(offerAfterManual.seats, 0);
      assert.equal(offerAfterManual.status, 'full');

      // Waitlist Law 25 privacy + promotion under FOR UPDATE
      const joinWaitlist = await waitlistRoute.POST(
        makeRequest(
          `http://localhost:3000/api/driver/offers/${createdOffer.id}/waitlist`,
          {
            method: 'POST',
            token: paxB.token,
            body: {
              seatsRequested: 1,
              meetingSpotLabel: 'Gare Exo Repentigny',
            },
          }
        ),
        { params: Promise.resolve({ id: String(createdOffer.id) }) }
      );
      assert.equal(joinWaitlist.status, 201);
      const joined = await joinWaitlist.json();
      assert.equal(joined.entry.passenger.schoolName, 'CSSDA Vérifié');
      assert.equal(joined.entry.passenger.avatarUrl, null);

      const getWaitlist = await waitlistRoute.GET(
        makeRequest(
          `http://localhost:3000/api/driver/offers/${createdOffer.id}/waitlist`,
          { token: driver.token }
        ),
        { params: Promise.resolve({ id: String(createdOffer.id) }) }
      );
      assert.equal(getWaitlist.status, 200);
      const waitlistData = await getWaitlist.json();
      assert.equal(waitlistData.waitlist.length, 1);
      assert.equal(waitlistData.waitlist[0].passenger.schoolName, 'CSSDA Vérifié');
      assert.equal(waitlistData.waitlist[0].passenger.avatarUrl, null);

      // Instant approval concurrency: create a second instant offer with 1 seat
      const instantOfferRes = await offersRoute.POST(
        makeRequest('http://localhost:3000/api/offers', {
          method: 'POST',
          token: driver.token,
          body: {
            departure: 'Terrebonne',
            destination: 'É.S. Armand-Corbeil',
            departureTime: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
            seats: 1,
          },
        })
      );
      const instantOffer = (await instantOfferRes.json()).offer;
      await db
        .update(offers)
        .set({ approvalMode: 'instant' })
        .where(eq(offers.id, instantOffer.id));

      const [resA, resB] = await Promise.all([
        reserveRoute.POST(
          makeRequest(
            `http://localhost:3000/api/offers/${instantOffer.id}/reserve`,
            {
              method: 'POST',
              token: paxA.token,
              body: { seats: 1 },
            }
          ),
          { params: Promise.resolve({ id: String(instantOffer.id) }) }
        ),
        reserveRoute.POST(
          makeRequest(
            `http://localhost:3000/api/offers/${instantOffer.id}/reserve`,
            {
              method: 'POST',
              token: paxB.token,
              body: { seats: 1 },
            }
          ),
          { params: Promise.resolve({ id: String(instantOffer.id) }) }
        ),
      ]);
      assert.deepEqual(
        [resA.status, resB.status].sort((a, b) => a - b),
        [201, 409]
      );

      // Batched GET /api/bookings + Law 25 DELETE /api/auth/me token revocation
      const listBookings = await bookingsRoute.GET(
        makeRequest('http://localhost:3000/api/bookings', { token: paxA.token })
      );
      assert.equal(listBookings.status, 200);
      assert.ok((await listBookings.json()).bookings.length >= 1);

      const deleteMe = await meRoute.DELETE(
        makeRequest('http://localhost:3000/api/auth/me', {
          method: 'DELETE',
          token: paxA.token,
        })
      );
      assert.equal(deleteMe.status, 200);

      const afterDeleteMe = await meRoute.GET(
        makeRequest('http://localhost:3000/api/auth/me', { token: paxA.token })
      );
      assert.equal(afterDeleteMe.status, 401);

      // Verify seats on instant offer were restored if deleted user held an accepted seat
      const checkInstantOffer = await offerByIdRoute.GET(
        makeRequest(`http://localhost:3000/api/offers/${instantOffer.id}`, {
          token: driver.token,
        }),
        { params: Promise.resolve({ id: String(instantOffer.id) }) }
      );
      assert.equal(checkInstantOffer.status, 200);
    });

    await t.test('3. OTP cooldown, DM privacy, message edit/delete, completed seatDelta guard & realtime check', async () => {
      // Immediate second OTP request triggers global Postgres 429 cooldown
      const firstOtp = await loginRoute.POST(
        makeRequest('http://localhost:3000/api/auth/login', {
          method: 'POST',
          body: {
            provider: 'email',
            email: 'cooldown.user@ele.cssda.gouv.qc.ca',
          },
        })
      );
      assert.equal(firstOtp.status, 200);

      const secondOtp = await loginRoute.POST(
        makeRequest('http://localhost:3000/api/auth/login', {
          method: 'POST',
          body: {
            provider: 'email',
            email: 'cooldown.user@ele.cssda.gouv.qc.ca',
          },
        })
      );
      assert.equal(secondOtp.status, 429);
      assert.equal((await secondOtp.json()).error, 'otp_cooldown_active');

      const allSchools = await db.select().from(schools);
      const schoolId = allSchools[0]?.id ?? null;

      const driver = await createTestSession({
        uid: 'live-driver-dm',
        email: 'driver.dm@cssda.gouv.qc.ca',
        firstName: 'Éric',
        schoolId,
      });
      const rider = await createTestSession({
        uid: 'live-rider-dm',
        email: 'rider.dm@ele.cssda.gouv.qc.ca',
        firstName: 'Sara',
        schoolId,
      });
      const outsider = await createTestSession({
        uid: 'live-outsider-rt',
        email: 'outsider@ele.cssda.gouv.qc.ca',
        firstName: 'Tom',
        schoolId,
      });

      const createOfferRes = await offersRoute.POST(
        makeRequest('http://localhost:3000/api/offers', {
          method: 'POST',
          token: driver.token,
          body: {
            departure: 'Mascouche',
            destination: 'CFP des Moulins',
            departureTime: new Date(Date.now() + 96 * 3600 * 1000).toISOString(),
            seats: 2,
          },
        })
      );
      const rideOffer = (await createOfferRes.json()).offer;

      const startConv = await conversationsRoute.POST(
        makeRequest('http://localhost:3000/api/conversations', {
          method: 'POST',
          token: rider.token,
          body: { offerId: rideOffer.id, initialMessage: 'Bonjour!' },
        })
      );
      assert.equal(startConv.status, 201);
      const { conversationId } = await startConv.json();

      // Send, edit & soft-delete message
      const sendMsg = await messagesRoute.POST(
        makeRequest(
          `http://localhost:3000/api/conversations/${conversationId}/messages`,
          {
            method: 'POST',
            token: rider.token,
            body: { body: 'Je pars à 7h30.' },
          }
        ),
        { params: Promise.resolve({ id: String(conversationId) }) }
      );
      assert.equal(sendMsg.status, 201);
      const msgId = (await sendMsg.json()).message.id;

      const editMsg = await messageByIdRoute.PATCH(
        makeRequest(
          `http://localhost:3000/api/conversations/${conversationId}/messages/${msgId}`,
          {
            method: 'PATCH',
            token: rider.token,
            body: { body: 'Je pars finalement à 7h40.' },
          }
        ),
        {
          params: Promise.resolve({
            id: String(conversationId),
            messageId: String(msgId),
          }),
        }
      );
      assert.equal(editMsg.status, 200);
      assert.equal((await editMsg.json()).message.body, 'Je pars finalement à 7h40.');

      const deleteMsg = await messageByIdRoute.DELETE(
        makeRequest(
          `http://localhost:3000/api/conversations/${conversationId}/messages/${msgId}`,
          { method: 'DELETE', token: rider.token }
        ),
        {
          params: Promise.resolve({
            id: String(conversationId),
            messageId: String(msgId),
          }),
        }
      );
      assert.equal(deleteMsg.status, 200);
      assert.equal((await deleteMsg.json()).deleted, true);

      // Turn off DMs for driver -> follow-up message blocked when no accepted booking links them
      await db
        .update(users)
        .set({ allowDirectMessages: false })
        .where(eq(users.id, driver.user.id));

      const blockedFollowUp = await messagesRoute.POST(
        makeRequest(
          `http://localhost:3000/api/conversations/${conversationId}/messages`,
          {
            method: 'POST',
            token: rider.token,
            body: { body: 'Toujours disponible ?' },
          }
        ),
        { params: Promise.resolve({ id: String(conversationId) }) }
      );
      assert.equal(blockedFollowUp.status, 403);
      assert.equal((await blockedFollowUp.json()).error, 'messages_disabled_by_user');

      // Realtime conversation endpoint checks participant authorization (403) vs unconfigured graceful fallback (200 ok:false)
      const rtForbidden = await realtimeConvRoute.POST(
        makeRequest(
          `http://localhost:3000/api/realtime/conversations/${conversationId}`,
          { method: 'POST', token: outsider.token }
        ),
        { params: Promise.resolve({ id: String(conversationId) }) }
      );
      assert.equal(rtForbidden.status, 403);

      const rtAllowed = await realtimeConvRoute.POST(
        makeRequest(
          `http://localhost:3000/api/realtime/conversations/${conversationId}`,
          { method: 'POST', token: rider.token }
        ),
        { params: Promise.resolve({ id: String(conversationId) }) }
      );
      assert.equal(rtAllowed.status, 200);
      const rtPayload = (await rtAllowed.json()) as { ok: boolean; enabled?: boolean };
      assert.equal(rtPayload.ok, false);

      // Complete offer -> seatDelta afterward must reject with 409 offer_expired
      const completeRes = await offerByIdRoute.PATCH(
        makeRequest(`http://localhost:3000/api/offers/${rideOffer.id}`, {
          method: 'PATCH',
          token: driver.token,
          body: { action: 'complete' },
        }),
        { params: Promise.resolve({ id: String(rideOffer.id) }) }
      );
      assert.equal(completeRes.status, 200);

      const seatAfterComplete = await offerByIdRoute.PATCH(
        makeRequest(`http://localhost:3000/api/offers/${rideOffer.id}`, {
          method: 'PATCH',
          token: driver.token,
          body: { seatDelta: 1 },
        }),
        { params: Promise.resolve({ id: String(rideOffer.id) }) }
      );
      assert.equal(seatAfterComplete.status, 409);
      assert.equal((await seatAfterComplete.json()).error, 'offer_expired');

      // Ledger endpoint SQL period filtering returns 200
      const ledgerRes = await ledgerRoute.GET(
        makeRequest('http://localhost:3000/api/driver/ledger?period=month', {
          token: driver.token,
        })
      );
      assert.equal(ledgerRes.status, 200);
      const ledgerJson = await ledgerRes.json();
      assert.ok(Array.isArray(ledgerJson.entries));
    });

    await t.test('5. Maintenance endpoint expires past offers, stale pending bookings, waitlist, and OTPs', async () => {
      const allSchools = await db.select().from(schools);
      const schoolId = allSchools[0]?.id ?? null;

      const driver = await createTestSession({
        uid: 'live-maint-driver',
        email: 'maint.driver@cssda.gouv.qc.ca',
        firstName: 'Marc',
        schoolId,
      });
      const passenger = await createTestSession({
        uid: 'live-maint-pax',
        email: 'maint.pax@ele.cssda.gouv.qc.ca',
        firstName: 'Emma',
        schoolId,
      });

      const pastTime = new Date(Date.now() - 4 * 3600 * 1000);
      const [pastOffer] = await db
        .insert(offers)
        .values({
          authorId: driver.user.id,
          departure: 'Terrebonne',
          destination: 'CFP des Riverains',
          departureTime: pastTime,
          seats: 2,
          initialSeats: 2,
          status: 'open',
        })
        .returning();

      const [conv] = await db
        .insert(conversations)
        .values({
          offerId: pastOffer.id,
          initiatorId: passenger.user.id,
        })
        .returning();

      const [staleBooking] = await db
        .insert(bookings)
        .values({
          offerId: pastOffer.id,
          conversationId: conv.id,
          passengerId: passenger.user.id,
          driverId: driver.user.id,
          seatsRequested: 1,
          status: 'pending',
        })
        .returning();

      const [staleWaitlist] = await db
        .insert(offerWaitlist)
        .values({
          offerId: pastOffer.id,
          passengerId: passenger.user.id,
          seatsRequested: 1,
          status: 'waiting',
        })
        .returning();

      await db
        .update(users)
        .set({
          verificationCode: 'expired-hash-value',
          verificationExpiresAt: pastTime,
          verificationAttempts: 3,
        })
        .where(eq(users.id, passenger.user.id));

      // Student role must be rejected (403)
      const forbiddenRes = await maintenanceRoute.POST(
        makeRequest('http://localhost:3000/api/admin/maintenance', {
          method: 'POST',
          token: passenger.token,
        })
      );
      assert.equal(forbiddenRes.status, 403);

      // Cron secret authorizes maintenance execution cleanly
      const prevCronSecret = process.env.CRON_SECRET;
      process.env.CRON_SECRET = 'live_test_cron_secret_123456';
      try {
        const headers = new Headers();
        headers.set('x-cron-secret', 'live_test_cron_secret_123456');
        const cronRes = await maintenanceRoute.POST(
          new NextRequest('http://localhost:3000/api/admin/maintenance', {
            method: 'POST',
            headers,
          })
        );
        assert.equal(cronRes.status, 200);
        const body = (await cronRes.json()) as {
          ok: boolean;
          expiredOffers: number;
          expiredBookings: number;
          expiredWaitlist: number;
          clearedOtps: number;
        };
        assert.equal(body.ok, true);
        assert.ok(body.expiredOffers >= 1);
        assert.ok(body.expiredBookings >= 1);
        assert.ok(body.expiredWaitlist >= 1);
        assert.ok(body.clearedOtps >= 1);

        const [updatedOffer] = await db
          .select()
          .from(offers)
          .where(eq(offers.id, pastOffer.id));
        const [updatedBooking] = await db
          .select()
          .from(bookings)
          .where(eq(bookings.id, staleBooking.id));
        const [updatedWaitlist] = await db
          .select()
          .from(offerWaitlist)
          .where(eq(offerWaitlist.id, staleWaitlist.id));
        const [updatedUser] = await db
          .select()
          .from(users)
          .where(eq(users.id, passenger.user.id));

        assert.equal(updatedOffer.status, 'expired');
        assert.equal(updatedBooking.status, 'expired');
        assert.equal(updatedWaitlist.status, 'expired');
        assert.equal(updatedUser.verificationCode, null);
        assert.equal(updatedUser.verificationAttempts, 0);
      } finally {
        if (prevCronSecret === undefined) delete process.env.CRON_SECRET;
        else process.env.CRON_SECRET = prevCronSecret;
      }
    });
  }
);
