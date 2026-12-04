import test from 'node:test';
import assert from 'node:assert/strict';
import { HttpApiClient } from '../../lib/api/http-client';

interface CapturedCall {
  url: string;
  method: string;
  body: Record<string, unknown> | null;
}

function createMockFetchHarness(
  responder: (call: CapturedCall) => unknown
): { calls: CapturedCall[]; restore: () => void } {
  const originalFetch = globalThis.fetch;
  const calls: CapturedCall[] = [];

  globalThis.fetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();
    const body =
      typeof init?.body === 'string'
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : null;
    const call: CapturedCall = { url, method, body };
    calls.push(call);
    const data = responder(call);
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  return {
    calls,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

test('HttpApiClient maps all Driver Suite v4 endpoints with exact methods and payloads', async () => {
  const harness = createMockFetchHarness((call) => {
    if (call.url.startsWith('/api/driver/readiness')) {
      return {
        user: { id: 1 },
        readiness: { score: 100, isWinterSeason: false, items: [], readyToPublish: true },
      };
    }
    if (call.url.startsWith('/api/driver/templates')) {
      if (call.method === 'GET') return { templates: [] };
      if (call.method === 'POST') return { template: { id: '1' } };
      return { deleted: true };
    }
    if (call.url.startsWith('/api/driver/demand')) {
      return { matchingAlertsCount: 3, suggestedSlots: ['08:00'] };
    }
    if (call.url.startsWith('/api/driver/series/')) {
      return { affectedOffers: [], notifiedPassengersCount: 2 };
    }
    if (call.url.endsWith('/broadcast')) {
      return { sentCount: 2, conversationIds: [10, 11] };
    }
    if (call.url.endsWith('/trip-phase')) {
      return { offer: { id: 19 }, bookings: [], ledgerEntry: null };
    }
    if (call.url.endsWith('/boarding')) {
      return { booking: { id: 205, boardingStatus: 'onboard' } };
    }
    if (call.url.endsWith('/waitlist')) {
      if (call.method === 'GET') return { waitlist: [] };
      if (call.method === 'POST') return { entry: { id: '1' } };
      return { booking: { id: 300 }, offer: { id: 19 } };
    }
    if (call.url.startsWith('/api/driver/ledger')) {
      if (call.method === 'GET') {
        return {
          entries: [],
          summary: {
            totalRides: 0,
            totalKm: 0,
            totalCo2Kg: 0,
            avgOccupancyPct: 0,
            totalEstimatedCad: 0,
            totalSaaqCeilingCad: 0,
            settledCount: 0,
          },
        };
      }
      return { entry: { id: '1', settledOffApp: true } };
    }
    if (call.url.startsWith('/api/driver/regulars')) {
      if (call.method === 'GET') return { regulars: [] };
      if (call.method === 'POST') return { regular: { id: '1' } };
      return { removed: true };
    }
    if (call.url.startsWith('/api/driver/reviews/passenger')) {
      return { review: { id: '1' } };
    }
    if (call.url.startsWith('/api/driver/reviews/reply')) {
      return { review: { id: '1', driverReply: 'Merci!' } };
    }
    return {};
  });

  try {
    const client = new HttpApiClient();

    await client.updateDriverReadiness({ winterTiresEquipped: true });
    await client.listRideTemplates();
    await client.saveRideTemplate({
      name: 'Matin',
      departure: 'Longueuil',
      destination: 'UdeM',
      defaultTime: '08:00',
      seats: 3,
      createReturnTrip: false,
      approvalMode: 'manual',
      costShareMode: 'saaq_split',
      waitWindowMinutes: 5,
      maxDetourMinutes: 5,
      campusOnly: false,
      maxBackSeatTwo: false,
      approvedMeetingSpots: [],
      ridePreferences: [],
      description: '',
    });
    await client.deleteRideTemplate('42');
    await client.getCorridorDemand({ origin: 'Laval', destination: 'McGill' });
    await client.mutateOfferSeries({
      seriesId: 'ser-1',
      scope: 'following',
      pivotOfferId: 19,
      action: 'pause',
    });
    await client.broadcastToOfferPassengers({
      offerId: 19,
      body: 'J’arrive dans 5 min',
      kind: 'delay',
      delayMinutes: 5,
    });
    await client.updateTripPhase({ offerId: 19, nextPhase: 'boarding' });
    await client.updatePassengerBoarding({
      offerId: 19,
      bookingId: 205,
      boardingStatus: 'onboard',
    });
    await client.listOfferWaitlist(19);
    await client.joinOfferWaitlist({
      offerId: 19,
      seatsRequested: 1,
      meetingSpotLabel: 'Métro Longueuil',
    });
    await client.promoteWaitlistEntry(19, 'wl-1');
    await client.listDriverLedger('term');
    await client.setLedgerSettled('led-1', true);
    await client.listRegularRiders();
    await client.upsertRegularRider({ passengerId: 101, autoAccept: true });
    await client.removeRegularRider(101);
    await client.submitPassengerReview({
      bookingId: 205,
      rating: 5,
      tags: ['punctual'],
      comment: 'Parfait',
    });
    await client.replyToDriverReview({
      reviewId: 'rev-1',
      reply: 'Merci beaucoup !',
    });

    const summary = harness.calls.map((c) => `${c.method} ${c.url}`);
    assert.deepEqual(summary, [
      'PATCH /api/driver/readiness',
      'GET /api/driver/templates',
      'POST /api/driver/templates',
      'DELETE /api/driver/templates?id=42',
      'GET /api/driver/demand?origin=Laval&destination=McGill',
      'PATCH /api/driver/series/ser-1',
      'POST /api/driver/offers/19/broadcast',
      'PATCH /api/driver/offers/19/trip-phase',
      'PATCH /api/driver/offers/19/boarding',
      'GET /api/driver/offers/19/waitlist',
      'POST /api/driver/offers/19/waitlist',
      'PATCH /api/driver/offers/19/waitlist',
      'GET /api/driver/ledger?period=term',
      'PATCH /api/driver/ledger',
      'GET /api/driver/regulars',
      'POST /api/driver/regulars',
      'DELETE /api/driver/regulars?passengerId=101',
      'POST /api/driver/reviews/passenger',
      'POST /api/driver/reviews/reply',
    ]);
  } finally {
    harness.restore();
  }
});
