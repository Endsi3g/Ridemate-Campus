import test from 'node:test';
import assert from 'node:assert/strict';
import { HttpApiClient } from '@/lib/api/http-client';
import { ApiError } from '@/lib/api/types';

interface RecordedCall {
  url: string;
  method: string;
  credentials?: RequestCredentials;
  body?: unknown;
}

const originalFetch = globalThis.fetch;

function mockFetchQueue(
  handler: (call: RecordedCall) => { status?: number; json: unknown }
) {
  const calls: RecordedCall[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();
    const body =
      typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const record: RecordedCall = {
      url,
      method,
      credentials: init?.credentials,
      body,
    };
    calls.push(record);
    const res = handler(record);
    return new Response(JSON.stringify(res.json), {
      status: res.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
  return calls;
}

test('HttpApiClient restores cookie session on getSession() and sends credentials: same-origin', async () => {
  try {
    const calls = mockFetchQueue((call) => {
      if (call.url === '/api/schools') {
        return { json: { schools: [{ id: 1, name: 'UdeM' }] } };
      }
      if (call.url === '/api/auth/me') {
        return {
          json: {
            user: { id: 10, firstName: 'Alex', role: 'student' },
            schools: [{ id: 1, name: 'UdeM' }],
            blockedUsers: [],
          },
        };
      }
      return { status: 404, json: { error: 'not_found' } };
    });

    const client = new HttpApiClient();
    const session = await client.getSession();

    assert.equal(session.user?.firstName, 'Alex');
    assert.equal(session.token, 'cookie-session');
    assert.equal(calls[0].credentials, 'same-origin');
    assert.equal(calls[1].url, '/api/auth/me');
    assert.equal(calls[1].credentials, 'same-origin');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('HttpApiClient wires bookings, atomic seatDelta, offer completion, read receipts, corridor alerts, Law 25 export, and logout', async () => {
  try {
    const calls = mockFetchQueue((call) => {
      if (call.url === '/api/bookings' && call.method === 'POST') {
        return {
          status: 201,
          json: {
            conversationId: 77,
            booking: { id: 501, status: 'pending', seatsRequested: 1 },
          },
        };
      }
      if (call.url === '/api/bookings/501' && call.method === 'PATCH') {
        return {
          json: {
            booking: { id: 501, status: 'accepted' },
            offer: { id: 1, seats: 2, status: 'open' },
          },
        };
      }
      if (call.url === '/api/offers/1' && call.method === 'PATCH') {
        return { json: { offer: { id: 1, seats: 3, status: 'open' } } };
      }
      if (call.url === '/api/conversations/77/read' && call.method === 'POST') {
        return { json: { readAt: new Date().toISOString() } };
      }
      if (call.url === '/api/corridor-alerts' && call.method === 'POST') {
        return {
          status: 201,
          json: {
            alert: {
              id: '9',
              origin: 'Longueuil',
              destination: 'UdeM',
              createdAt: new Date().toISOString(),
            },
          },
        };
      }
      if (call.url === '/api/auth/me/export' && call.method === 'GET') {
        return { json: { schemaVersion: 'ridemate-law25-export-v1' } };
      }
      if (call.url === '/api/auth/logout' && call.method === 'POST') {
        return { json: { signedOut: true } };
      }
      return { status: 404, json: { error: 'not_found' } };
    });

    const client = new HttpApiClient();

    const booked = await client.createBookingRequest({
      offerId: 1,
      seatsRequested: 1,
      meetingSpotId: 'main-dropoff',
      meetingSpotLabel: 'Métro Longueuil',
      note: 'Merci !',
    });
    assert.equal(booked.conversationId, 77);
    assert.equal(booked.booking.id, 501);

    const accepted = await client.transitionBooking(501, 'accept');
    assert.equal(accepted.booking.status, 'accepted');

    await client.adjustOfferSeats(1, 1);
    assert.deepEqual(calls.find((c) => c.url === '/api/offers/1')?.body, {
      seatDelta: 1,
    });

    await client.markOfferCompleted(1);
    const completeCall = calls.filter((c) => c.url === '/api/offers/1')[1];
    assert.deepEqual(completeCall.body, { action: 'complete' });

    await client.markConversationRead(77);
    assert.equal(
      calls.some((c) => c.url === '/api/conversations/77/read'),
      true
    );

    const alert = await client.createCorridorAlert({
      origin: 'Longueuil',
      destination: 'UdeM',
    });
    assert.equal(alert.id, '9');

    const exported = await client.exportPersonalData();
    assert.equal(exported.schemaVersion, 'ridemate-law25-export-v1');

    await client.signOut();
    assert.equal(calls.some((c) => c.url === '/api/auth/logout'), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('HttpApiClient maps 429 responses to typed ApiError with code and status', async () => {
  try {
    mockFetchQueue(() => ({
      status: 429,
      json: {
        error: 'rate_limit_exceeded',
        message: 'Too many requests',
      },
    }));

    const client = new HttpApiClient();
    let caught: unknown;
    try {
      await client.listSchools();
    } catch (err) {
      caught = err;
    }

    assert.ok(caught instanceof ApiError);
    assert.equal(caught.status, 429);
    assert.equal(caught.code, 'rate_limit_exceeded');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('HttpApiClient forwards Law 25 privacy booleans and sameSchool=1 query parameter', async () => {
  try {
    const calls = mockFetchQueue((call) => {
      if (call.url === '/api/auth/me' && call.method === 'PATCH') {
        return {
          json: {
            user: {
              id: 10,
              firstName: 'Alex',
              showSchoolOnProfile: false,
              allowDirectMessages: false,
              sameSchoolOnly: true,
              hideAvatarPublicly: true,
            },
          },
        };
      }
      if (call.url.startsWith('/api/offers?') && call.method === 'GET') {
        return { json: { offers: [] } };
      }
      return { status: 404, json: { error: 'not_found' } };
    });

    const client = new HttpApiClient();
    const updated = await client.updateProfile({
      showSchoolOnProfile: false,
      allowDirectMessages: false,
      sameSchoolOnly: true,
      hideAvatarPublicly: true,
    });
    assert.equal(updated.user.showSchoolOnProfile, false);
    assert.equal(updated.user.sameSchoolOnly, true);

    const patchCall = calls.find(
      (c) => c.url === '/api/auth/me' && c.method === 'PATCH'
    );
    assert.deepEqual(patchCall?.body, {
      showSchoolOnProfile: false,
      allowDirectMessages: false,
      sameSchoolOnly: true,
      hideAvatarPublicly: true,
    });

    await client.listPublicOffers({ sameSchoolOnly: true });
    assert.equal(
      calls.some((c) => c.url.includes('sameSchool=1')),
      true
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('HttpApiClient wires editMessage, deleteMessage, and leaveOfferWaitlist', async () => {
  try {
    const calls = mockFetchQueue((call) => {
      if (
        call.url === '/api/conversations/42/messages/99' &&
        call.method === 'PATCH'
      ) {
        return {
          json: {
            message: {
              id: 99,
              conversationId: 42,
              senderId: 10,
              senderFirstName: 'Alex',
              body: 'Message corrigé',
              emailNotified: false,
              editedAt: '2026-12-03T18:00:00.000Z',
              deletedAt: null,
              sentAt: '2026-12-03T17:55:00.000Z',
            },
          },
        };
      }
      if (
        call.url === '/api/conversations/42/messages/99' &&
        call.method === 'DELETE'
      ) {
        return {
          json: {
            deleted: true,
            message: {
              id: 99,
              conversationId: 42,
              senderId: 10,
              senderFirstName: 'Alex',
              body: '',
              emailNotified: false,
              editedAt: '2026-12-03T18:00:00.000Z',
              deletedAt: '2026-12-03T18:01:00.000Z',
              sentAt: '2026-12-03T17:55:00.000Z',
            },
          },
        };
      }
      if (
        call.url === '/api/driver/offers/77/waitlist' &&
        call.method === 'DELETE'
      ) {
        return { json: { left: true } };
      }
      return { status: 404, json: { error: 'not_found' } };
    });

    const client = new HttpApiClient();
    const edited = await client.editMessage(42, 99, 'Message corrigé');
    assert.equal(edited.message.body, 'Message corrigé');
    assert.ok(edited.message.editedAt);

    const deleted = await client.deleteMessage(42, 99);
    assert.equal(deleted.deleted, true);
    assert.ok(deleted.message.deletedAt);

    const left = await client.leaveOfferWaitlist(77);
    assert.equal(left.left, true);
    assert.equal(calls.length, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('HttpApiClient parses retryAfterSeconds on 429 otp_cooldown_active and handles realtime chat endpoint', async () => {
  try {
    mockFetchQueue((call) => {
      if (call.url === '/api/auth/school-verify' && call.method === 'POST') {
        return {
          status: 429,
          json: {
            error: 'otp_cooldown_active',
            message: 'Veuillez patienter 38 s avant de demander un nouveau code.',
            retryAfterSeconds: 38,
          },
        };
      }
      if (call.url === '/api/realtime/conversations/12' && call.method === 'POST') {
        return {
          status: 200,
          json: {
            ok: true,
            url: 'wss://realtime.example.neon.tech',
            sealed: { token: 'sealed-chat-12' },
          },
        };
      }
      if (call.url === '/api/realtime/conversations/13' && call.method === 'POST') {
        return {
          status: 503,
          json: { error: 'realtime_unconfigured' },
        };
      }
      return { status: 404, json: { error: 'not_found' } };
    });

    const client = new HttpApiClient();
    let caught: unknown;
    try {
      await client.requestEmailVerification({ email: 'alex.roy@ele.cssda.ca' });
    } catch (err) {
      caught = err;
    }
    assert.ok(caught instanceof ApiError);
    assert.equal(caught.status, 429);
    assert.equal(caught.code, 'otp_cooldown_active');
    assert.equal(caught.retryAfterSeconds, 38);

    const liveSub = await client.getRealtimeConversationSubscription(12);
    assert.deepEqual(liveSub, {
      url: 'wss://realtime.example.neon.tech',
      sealed: { token: 'sealed-chat-12' },
    });

    const unconfiguredSub = await client.getRealtimeConversationSubscription(13);
    assert.equal(unconfiguredSub, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
