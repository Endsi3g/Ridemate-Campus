import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAuthenticatedTestUser,
  makeJsonRequest,
  resetTestDatabase,
} from './helpers.ts';

test('Backend Integration Suite (PostgreSQL Docker + Next.js Route Handlers)', async (t) => {
  await resetTestDatabase();

  const { closePool, db } = await import('../../src/db/index.ts');
  const { offers } = await import('../../src/db/schema.ts');
  const { middleware } = await import('../../middleware.ts');

  const healthRoute = await import('../../app/api/health/route.ts');
  const openApiRoute = await import('../../app/api/openapi.json/route.ts');
  const loginRoute = await import('../../app/api/auth/login/route.ts');
  const verifyRoute = await import('../../app/api/auth/school-verify/route.ts');
  const meRoute = await import('../../app/api/auth/me/route.ts');
  const meExportRoute = await import('../../app/api/auth/me/export/route.ts');
  const schoolsRoute = await import('../../app/api/schools/route.ts');
  const schoolsVerifyRoute = await import('../../app/api/schools/verify/route.ts');
  const offersRoute = await import('../../app/api/offers/route.ts');
  const offerByIdRoute = await import('../../app/api/offers/[id]/route.ts');
  const reserveRoute = await import(
    '../../app/api/offers/[id]/reserve/route.ts'
  );
  const favoritesRoute = await import('../../app/api/favorites/route.ts');
  const blocksRoute = await import('../../app/api/blocks/route.ts');
  const conversationsRoute = await import('../../app/api/conversations/route.ts');
  const messagesRoute = await import(
    '../../app/api/conversations/[id]/messages/route.ts'
  );
  const reportsRoute = await import('../../app/api/reports/route.ts');
  const nurturingRoute = await import('../../app/api/nurturing/route.ts');
  const routesGetRoute = await import('../../app/api/routes/route.ts');
  const routesPlanRoute = await import('../../app/api/routes/plan/route.ts');
  const groundingSchoolRoute = await import(
    '../../app/api/grounding/school/route.ts'
  );

  t.after(async () => {
    await closePool();
  });

  await t.test('1. Health, OpenAPI spec and CORS preflight middleware', async () => {
    const healthRes = await healthRoute.GET(
      makeJsonRequest('http://localhost:3000/api/health')
    );
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('Cache-Control'), 'no-store');
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.status, 'healthy');
    assert.equal(healthJson.db, 'connected');
    assert.equal(typeof healthJson.dbLatencyMs, 'number');
    assert.equal(typeof healthJson.uptimeSeconds, 'number');

    const specRes = await openApiRoute.GET(
      makeJsonRequest('http://localhost:3000/api/openapi.json')
    );
    assert.equal(specRes.status, 200);
    assert.ok(specRes.headers.get('Cache-Control')?.includes('s-maxage=300'));
    const specJson = await specRes.json();
    assert.equal(specJson.openapi, '3.1.0');
    assert.ok(specJson.paths['/api/auth/login']);
    assert.ok(specJson.paths['/api/offers']);

    const preflightRes = middleware(
      makeJsonRequest('http://localhost:3000/api/offers', {
        method: 'OPTIONS',
        headers: { Origin: 'http://localhost:5173' },
      })
    );
    assert.equal(preflightRes.status, 204);
    assert.equal(
      preflightRes.headers.get('Access-Control-Allow-Origin'),
      '*'
    );
    assert.ok(preflightRes.headers.get('X-Request-ID'));

    const apiMiddlewareRes = middleware(
      makeJsonRequest('http://localhost:3000/api/offers', {
        headers: { Origin: 'http://localhost:5173' },
      })
    );
    assert.equal(apiMiddlewareRes.status, 200);
    assert.ok(apiMiddlewareRes.headers.get('X-Request-ID'));
    assert.ok(apiMiddlewareRes.headers.get('X-RateLimit-Remaining'));
  });

  await t.test('2. Auth flows: /api/auth/login (pilot + email OTP), /api/auth/school-verify, /api/auth/me', async () => {
    // Unauthenticated /me returns 401
    const unauthMe = await meRoute.GET(
      makeJsonRequest('http://localhost:3000/api/auth/me')
    );
    assert.equal(unauthMe.status, 401);

    // Pilot login returns { token, user, blockedUsers }
    const pilotRes = await loginRoute.POST(
      makeJsonRequest('http://localhost:3000/api/auth/login', {
        method: 'POST',
        body: { provider: 'pilot' },
      })
    );
    assert.equal(pilotRes.status, 200);
    const pilotData = await pilotRes.json();
    assert.ok(pilotData.token.startsWith('rm_'));
    assert.equal(pilotData.user.firstName, 'Alex');
    assert.ok(Array.isArray(pilotData.blockedUsers));

    // Non-CSSDA emails must be rejected with 403 on both /api/auth/login and /api/auth/school-verify
    const gmailRejectLogin = await loginRoute.POST(
      makeJsonRequest('http://localhost:3000/api/auth/login', {
        method: 'POST',
        body: { provider: 'email', email: 'stranger@gmail.com' },
      })
    );
    assert.equal(gmailRejectLogin.status, 403);
    assert.equal((await gmailRejectLogin.json()).error, 'cssda_email_required');

    const uniRejectVerify = await verifyRoute.POST(
      makeJsonRequest('http://localhost:3000/api/auth/school-verify', {
        method: 'POST',
        body: { action: 'request', email: 'student@umontreal.ca' },
      })
    );
    assert.equal(uniRejectVerify.status, 403);
    assert.equal((await uniRejectVerify.json()).error, 'cssda_email_required');

    // Email OTP flow via /api/auth/login (CSSDA @ele.cssda.ca)
    const reqOtpRes = await loginRoute.POST(
      makeJsonRequest('http://localhost:3000/api/auth/login', {
        method: 'POST',
        body: {
          provider: 'email',
          email: 'nadia.bouchard@ele.cssda.ca',
          firstName: 'Nadia',
          commuteRole: 'driver',
        },
      })
    );
    assert.equal(reqOtpRes.status, 200);
    const reqOtpData = await reqOtpRes.json();
    assert.equal(reqOtpData.codeSent, true);
    assert.equal(reqOtpData.isCampusDomain, true);
    assert.ok(typeof reqOtpData.previewCode === 'string');

    // Wrong OTP fails
    const badOtpRes = await loginRoute.POST(
      makeJsonRequest('http://localhost:3000/api/auth/login', {
        method: 'POST',
        body: {
          provider: 'email',
          email: 'nadia.bouchard@ele.cssda.ca',
          code: '000000',
        },
      })
    );
    assert.equal(badOtpRes.status, 400);

    // Correct OTP succeeds
    const confirmOtpRes = await loginRoute.POST(
      makeJsonRequest('http://localhost:3000/api/auth/login', {
        method: 'POST',
        body: {
          provider: 'email',
          email: 'nadia.bouchard@ele.cssda.ca',
          code: reqOtpData.previewCode,
        },
      })
    );
    assert.equal(confirmOtpRes.status, 200);
    const confirmData = await confirmOtpRes.json();
    assert.ok(confirmData.token.startsWith('rm_'));
    assert.equal(confirmData.user.firstName, 'Nadia');

    // Backward-compatible /api/auth/school-verify pilot + request/verify flow works (@ele.gouv.qc.ca)
    const legacyPilotRes = await verifyRoute.POST(
      makeJsonRequest('http://localhost:3000/api/auth/school-verify', {
        method: 'POST',
        body: { action: 'pilot' },
      })
    );
    assert.equal(legacyPilotRes.status, 200);

    const legacyReqRes = await verifyRoute.POST(
      makeJsonRequest('http://localhost:3000/api/auth/school-verify', {
        method: 'POST',
        body: {
          action: 'request',
          email: 'alex.pilote@ele.gouv.qc.ca',
          firstName: 'Alex',
        },
      })
    );
    assert.equal(legacyReqRes.status, 200);
    const legacyReqData = await legacyReqRes.json();
    assert.ok(typeof legacyReqData.previewCode === 'string');

    const legacyVerifyRes = await verifyRoute.POST(
      makeJsonRequest('http://localhost:3000/api/auth/school-verify', {
        method: 'POST',
        body: {
          action: 'verify',
          email: 'alex.pilote@ele.gouv.qc.ca',
          code: legacyReqData.previewCode,
        },
      })
    );
    assert.equal(legacyVerifyRes.status, 200);
    const legacyVerifyData = await legacyVerifyRes.json();
    assert.ok(legacyVerifyData.token.startsWith('rm_'));

    // PATCH /api/auth/me validates invalid schoolId
    const badSchoolPatch = await meRoute.PATCH(
      makeJsonRequest('http://localhost:3000/api/auth/me', {
        method: 'PATCH',
        token: confirmData.token,
        body: { schoolId: 999999 },
      })
    );
    assert.equal(badSchoolPatch.status, 400);

    // PATCH /api/auth/me updates profile & privacy settings cleanly
    const goodPatch = await meRoute.PATCH(
      makeJsonRequest('http://localhost:3000/api/auth/me', {
        method: 'PATCH',
        token: confirmData.token,
        body: {
          firstName: 'Nadia B.',
          commuteRole: 'both',
          showSchoolOnProfile: false,
          sameSchoolOnly: true,
        },
      })
    );
    assert.equal(goodPatch.status, 200);
    const patchedJson = await goodPatch.json();
    assert.equal(patchedJson.user.firstName, 'Nadia B.');
    assert.equal(patchedJson.user.showSchoolOnProfile, false);
    assert.equal(patchedJson.user.sameSchoolOnly, true);

    // Law 25 JSON data export
    const exportRes = await meExportRoute.GET(
      makeJsonRequest('http://localhost:3000/api/auth/me/export', {
        token: confirmData.token,
      })
    );
    assert.equal(exportRes.status, 200);
    assert.ok(
      exportRes.headers
        .get('Content-Disposition')
        ?.includes('ridemate-mes-donnees.json')
    );
    const exportJson = await exportRes.json();
    assert.equal(exportJson.profile.firstName, 'Nadia B.');
    assert.equal(exportJson.privacySettings.showSchoolOnProfile, false);
    assert.equal(exportJson.privacySettings.sameSchoolOnly, true);
  });

  await t.test('3. Schools: GET/POST /api/schools, /api/schools/verify, /api/grounding/school', async () => {
    const { token } = await createAuthenticatedTestUser({
      uid: 'test-school-user',
      email: 'marc@ele.cssda.ca',
      firstName: 'Marc',
    });

    const listRes = await schoolsRoute.GET(
      makeJsonRequest('http://localhost:3000/api/schools')
    );
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.schools.length, 20);
    assert.ok(Array.isArray(listJson.categories));
    assert.equal(listJson.categories.length, 3);
    assert.equal(listJson.categories[0].key, 'secondary');
    assert.equal(listJson.categories[0].schools.length, 15);
    assert.equal(listJson.categories[1].key, 'cfp');
    assert.equal(listJson.categories[1].schools.length, 3);
    assert.equal(listJson.categories[2].key, 'cea');
    assert.equal(listJson.categories[2].schools.length, 2);
    assert.ok(
      listJson.schools.some(
        (s: { name: string }) => s.name === 'École secondaire Jean-Baptiste-Meilleur'
      )
    );
    assert.ok(
      listJson.schools.some((s: { name: string }) => s.name === 'CFP des Moulins')
    );
    assert.equal(
      listJson.schools.some(
        (s: { name: string }) => s.name === 'Université de Montréal'
      ),
      false
    );

    const cfpRes = await schoolsRoute.GET(
      makeJsonRequest('http://localhost:3000/api/schools?category=cfp')
    );
    assert.equal(cfpRes.status, 200);
    const cfpJson = await cfpRes.json();
    assert.equal(cfpJson.schools.length, 3);
    assert.ok(
      cfpJson.schools.every(
        (s: { category: string }) => s.category === 'cfp'
      )
    );

    const enSchoolsRes = await schoolsRoute.GET(
      makeJsonRequest('http://localhost:3000/api/schools?locale=en')
    );
    assert.equal(enSchoolsRes.status, 200);
    const enSchoolsJson = await enSchoolsRes.json();
    assert.ok(
      enSchoolsJson.schools.some(
        (s: { name: string }) => s.name === 'Armand-Corbeil Secondary School'
      )
    );
    assert.equal(enSchoolsJson.categories[0].label, 'High Schools');

    // Custom school addition is disabled (CSSDA-only directory)
    const blockedCreateRes = await schoolsRoute.POST(
      makeJsonRequest('http://localhost:3000/api/schools', {
        method: 'POST',
        token,
        body: {
          name: 'Cégep du Vieux Montréal',
          campusLocation: 'Montréal, QC',
        },
      })
    );
    assert.equal(blockedCreateRes.status, 403);
    assert.equal((await blockedCreateRes.json()).error, 'school_creation_disabled');

    const blockedRegisterRes = await schoolsVerifyRoute.POST(
      makeJsonRequest('http://localhost:3000/api/schools/verify', {
        method: 'POST',
        body: {
          action: 'register',
          name: 'École Imaginaire Zorglub 999',
          formattedAddress: 'Terrebonne, QC',
        },
      })
    );
    assert.equal(blockedRegisterRes.status, 403);
    assert.equal((await blockedRegisterRes.json()).error, 'school_creation_disabled');

    const verifySearchRes = await schoolsVerifyRoute.POST(
      makeJsonRequest('http://localhost:3000/api/schools/verify', {
        method: 'POST',
        body: { action: 'search', query: 'Armand-Corbeil' },
      })
    );
    assert.equal(verifySearchRes.status, 200);
    const searchJson = await verifySearchRes.json();
    assert.equal(searchJson.existingMatches.length, 1);
    assert.equal(searchJson.candidates.length, 0);

    const groundingRes = await groundingSchoolRoute.POST(
      makeJsonRequest('http://localhost:3000/api/grounding/school', {
        method: 'POST',
        body: { query: 'Jean-Baptiste-Meilleur' },
      })
    );
    assert.equal(groundingRes.status, 200);
    const groundingJson = await groundingRes.json();
    assert.equal(groundingJson.verified, true);
  });

  await t.test('4. Offers CRUD, validation, auto-expiration and authorization', async () => {
    const driver = await createAuthenticatedTestUser({
      uid: 'test-driver-1',
      email: 'driver1@ele.cssda.ca',
      firstName: 'Youssef',
    });
    const passenger = await createAuthenticatedTestUser({
      uid: 'test-passenger-1',
      email: 'pass1@ele.gouv.qc.ca',
      firstName: 'Clara',
    });

    // Reject oversized/invalid photo
    const badPhotoRes = await offersRoute.POST(
      makeJsonRequest('http://localhost:3000/api/offers', {
        method: 'POST',
        token: driver.token,
        body: {
          departure: 'Métro Longueuil',
          destination: 'Pavillon Roger-Gaudry',
          departureTime: new Date(Date.now() + 86_400_000).toISOString(),
          seats: 3,
          photoUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
        },
      })
    );
    assert.equal(badPhotoRes.status, 400);

    // Create valid offer
    const futureTime = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const createRes = await offersRoute.POST(
      makeJsonRequest('http://localhost:3000/api/offers', {
        method: 'POST',
        token: driver.token,
        body: {
          departure: 'Métro Longueuil',
          destination: 'UdeM Roger-Gaudry',
          departureTime: futureTime,
          seats: 3,
          description: 'Trajet calme par Jacques-Cartier',
          vehicleModel: 'Toyota Corolla 2022',
          ridePreferences: ['non_fumeur', 'bagages'],
        },
      })
    );
    assert.equal(createRes.status, 201);
    const { offer } = await createRes.json();
    assert.equal(offer.status, 'open');

    // Insert an expired offer directly in DB to verify auto-expiration
    await db.insert(offers).values({
      authorId: driver.user.id,
      departure: 'Past Departure',
      destination: 'Past Campus',
      departureTime: new Date(Date.now() - 3_600_000),
      seats: 2,
      status: 'open',
    });

    const publicRes = await offersRoute.GET(
      makeJsonRequest('http://localhost:3000/api/offers?departure=Longueuil')
    );
    assert.equal(publicRes.status, 200);
    const publicJson = await publicRes.json();
    assert.ok(publicJson.offers.some((o: { id: number }) => o.id === offer.id));
    assert.equal(
      publicJson.offers.some(
        (o: { departure: string }) => o.departure === 'Past Departure'
      ),
      false
    );

    // Cursor-based pagination on public offers
    const page1Res = await offersRoute.GET(
      makeJsonRequest('http://localhost:3000/api/offers?limit=2')
    );
    assert.equal(page1Res.status, 200);
    const page1Json = await page1Res.json();
    assert.equal(page1Json.offers.length, 2);
    assert.equal(page1Json.hasMore, true);
    assert.equal(typeof page1Json.nextCursor, 'number');

    const page2Res = await offersRoute.GET(
      makeJsonRequest(
        `http://localhost:3000/api/offers?limit=2&cursor=${page1Json.nextCursor}`
      )
    );
    assert.equal(page2Res.status, 200);
    const page2Json = await page2Res.json();
    assert.equal(page2Json.offers.length, 2);
    assert.notEqual(page2Json.offers[0].id, page1Json.offers[0].id);
    assert.notEqual(page2Json.offers[0].id, page1Json.offers[1].id);

    // Non-author cannot PATCH offer
    const forbiddenPatch = await offerByIdRoute.PATCH(
      makeJsonRequest(`http://localhost:3000/api/offers/${offer.id}`, {
        method: 'PATCH',
        token: passenger.token,
        body: { status: 'full' },
      }),
      { params: Promise.resolve({ id: String(offer.id) }) }
    );
    assert.equal(forbiddenPatch.status, 403);

    // Author can toggle status
    const okPatch = await offerByIdRoute.PATCH(
      makeJsonRequest(`http://localhost:3000/api/offers/${offer.id}`, {
        method: 'PATCH',
        token: driver.token,
        body: { status: 'full' },
      }),
      { params: Promise.resolve({ id: String(offer.id) }) }
    );
    assert.equal(okPatch.status, 200);
    assert.equal((await okPatch.json()).offer.status, 'full');

    // Reopen before testing reservations, privacy, favorites & messaging
    await offerByIdRoute.PATCH(
      makeJsonRequest(`http://localhost:3000/api/offers/${offer.id}`, {
        method: 'PATCH',
        token: driver.token,
        body: { status: 'open' },
      }),
      { params: Promise.resolve({ id: String(offer.id) }) }
    );

    // Seat reservation + atomic decrement + cancellation
    const reserveRes = await reserveRoute.POST(
      makeJsonRequest(`http://localhost:3000/api/offers/${offer.id}/reserve`, {
        method: 'POST',
        token: passenger.token,
        body: { seats: 1 },
      }),
      { params: Promise.resolve({ id: String(offer.id) }) }
    );
    assert.equal(reserveRes.status, 201);
    const reserveJson = await reserveRes.json();
    assert.equal(reserveJson.reserved, true);
    assert.equal(reserveJson.seatsRemaining, 2);

    const checkReserve = await reserveRoute.GET(
      makeJsonRequest(`http://localhost:3000/api/offers/${offer.id}/reserve`, {
        token: passenger.token,
      }),
      { params: Promise.resolve({ id: String(offer.id) }) }
    );
    assert.equal((await checkReserve.json()).reserved, true);

    const cancelReserve = await reserveRoute.DELETE(
      makeJsonRequest(`http://localhost:3000/api/offers/${offer.id}/reserve`, {
        method: 'DELETE',
        token: passenger.token,
      }),
      { params: Promise.resolve({ id: String(offer.id) }) }
    );
    assert.equal(cancelReserve.status, 200);
    assert.equal((await cancelReserve.json()).seatsRemaining, 3);

    // Privacy controls: hide school & pause incoming DMs, then restore
    await meRoute.PATCH(
      makeJsonRequest('http://localhost:3000/api/auth/me', {
        method: 'PATCH',
        token: driver.token,
        body: { showSchoolOnProfile: false, allowDirectMessages: false },
      })
    );
    const hiddenDetailRes = await offerByIdRoute.GET(
      makeJsonRequest(`http://localhost:3000/api/offers/${offer.id}`, {
        token: passenger.token,
      }),
      { params: Promise.resolve({ id: String(offer.id) }) }
    );
    const hiddenDetailJson = await hiddenDetailRes.json();
    assert.equal(hiddenDetailJson.offer.author.schoolName, 'CSSDA Vérifié');

    const blockedConvByPrivacy = await conversationsRoute.POST(
      makeJsonRequest('http://localhost:3000/api/conversations', {
        method: 'POST',
        token: passenger.token,
        body: { offerId: offer.id, initialMessage: 'Bonjour!' },
      })
    );
    assert.equal(blockedConvByPrivacy.status, 403);
    assert.equal(
      (await blockedConvByPrivacy.json()).error,
      'messages_disabled_by_user'
    );

    await meRoute.PATCH(
      makeJsonRequest('http://localhost:3000/api/auth/me', {
        method: 'PATCH',
        token: driver.token,
        body: { showSchoolOnProfile: true, allowDirectMessages: true },
      })
    );

    // Favorites flow
    const favAdd = await favoritesRoute.POST(
      makeJsonRequest('http://localhost:3000/api/favorites', {
        method: 'POST',
        token: passenger.token,
        body: { offerId: offer.id },
      })
    );
    assert.equal(favAdd.status, 201);

    const favList = await favoritesRoute.GET(
      makeJsonRequest('http://localhost:3000/api/favorites', {
        token: passenger.token,
      })
    );
    assert.equal(favList.status, 200);
    assert.deepEqual((await favList.json()).favoriteIds, [offer.id]);

    const favDel = await favoritesRoute.DELETE(
      makeJsonRequest(
        `http://localhost:3000/api/favorites?offerId=${offer.id}`,
        { method: 'DELETE', token: passenger.token }
      )
    );
    assert.equal(favDel.status, 200);

    // Conversations & messages flow
    const selfContact = await conversationsRoute.POST(
      makeJsonRequest('http://localhost:3000/api/conversations', {
        method: 'POST',
        token: driver.token,
        body: { offerId: offer.id, initialMessage: 'Test' },
      })
    );
    assert.equal(selfContact.status, 403);

    const startConv = await conversationsRoute.POST(
      makeJsonRequest('http://localhost:3000/api/conversations', {
        method: 'POST',
        token: passenger.token,
        body: { offerId: offer.id, initialMessage: 'Bonjour, 1 place svp?' },
      })
    );
    assert.equal(startConv.status, 201);
    const { conversationId } = await startConv.json();

    const listConvs = await conversationsRoute.GET(
      makeJsonRequest('http://localhost:3000/api/conversations', {
        token: driver.token,
      })
    );
    assert.equal(listConvs.status, 200);
    const convsJson = await listConvs.json();
    assert.equal(convsJson.conversations.length, 1);
    assert.equal(
      convsJson.conversations[0].lastMessage.body,
      'Bonjour, 1 place svp?'
    );

    const sendMsg = await messagesRoute.POST(
      makeJsonRequest(
        `http://localhost:3000/api/conversations/${conversationId}/messages`,
        {
          method: 'POST',
          token: driver.token,
          body: { body: 'Oui avec plaisir!' },
        }
      ),
      { params: Promise.resolve({ id: String(conversationId) }) }
    );
    assert.equal(sendMsg.status, 201);

    // Blocking hides offer & blocks messaging
    const blockRes = await blocksRoute.POST(
      makeJsonRequest('http://localhost:3000/api/blocks', {
        method: 'POST',
        token: driver.token,
        body: { blockedId: passenger.user.id },
      })
    );
    assert.equal(blockRes.status, 201);

    const blockedOfferGet = await offerByIdRoute.GET(
      makeJsonRequest(`http://localhost:3000/api/offers/${offer.id}`, {
        token: passenger.token,
      }),
      { params: Promise.resolve({ id: String(offer.id) }) }
    );
    assert.equal(blockedOfferGet.status, 404);

    const blockedMsgPost = await messagesRoute.POST(
      makeJsonRequest(
        `http://localhost:3000/api/conversations/${conversationId}/messages`,
        {
          method: 'POST',
          token: passenger.token,
          body: { body: 'Blocked message' },
        }
      ),
      { params: Promise.resolve({ id: String(conversationId) }) }
    );
    assert.equal(blockedMsgPost.status, 403);

    const blocksList = await blocksRoute.GET(
      makeJsonRequest('http://localhost:3000/api/blocks', {
        token: driver.token,
      })
    );
    assert.equal((await blocksList.json()).blockedUsers.length, 1);

    await blocksRoute.DELETE(
      makeJsonRequest(
        `http://localhost:3000/api/blocks?blockedId=${passenger.user.id}`,
        { method: 'DELETE', token: driver.token }
      )
    );

    // Reports & admin moderation
    const reportCreate = await reportsRoute.POST(
      makeJsonRequest('http://localhost:3000/api/reports', {
        method: 'POST',
        token: passenger.token,
        body: {
          targetType: 'offer',
          targetId: offer.id,
          reason: 'inaccurate_info',
          details: 'Horaire imprécis',
        },
      })
    );
    assert.equal(reportCreate.status, 201);
    const reportJson = await reportCreate.json();
    assert.ok(reportJson.caseReference.startsWith(`RM-OFF-${offer.id}-`));

    const nonAdminReports = await reportsRoute.GET(
      makeJsonRequest('http://localhost:3000/api/reports', {
        token: passenger.token,
      })
    );
    assert.equal(nonAdminReports.status, 403);

    const admin = await createAuthenticatedTestUser({
      uid: 'test-admin-1',
      email: 'kbelceus776@gmail.com',
      firstName: 'Admin',
      role: 'admin',
    });
    const adminReports = await reportsRoute.GET(
      makeJsonRequest('http://localhost:3000/api/reports', {
        token: admin.token,
      })
    );
    assert.equal(adminReports.status, 200);
    assert.equal((await adminReports.json()).reports.length, 1);

    const resolveReport = await reportsRoute.PATCH(
      makeJsonRequest('http://localhost:3000/api/reports', {
        method: 'PATCH',
        token: admin.token,
        body: { id: reportJson.report.id, status: 'resolved' },
      })
    );
    assert.equal(resolveReport.status, 200);
    assert.equal((await resolveReport.json()).report.status, 'resolved');

    // Soft-delete offer & Law 25 user deletion
    const delOffer = await offerByIdRoute.DELETE(
      makeJsonRequest(`http://localhost:3000/api/offers/${offer.id}`, {
        method: 'DELETE',
        token: driver.token,
      }),
      { params: Promise.resolve({ id: String(offer.id) }) }
    );
    assert.equal(delOffer.status, 200);

    const delAccount = await meRoute.DELETE(
      makeJsonRequest('http://localhost:3000/api/auth/me', {
        method: 'DELETE',
        token: driver.token,
      })
    );
    assert.equal(delAccount.status, 200);

    // Deleted user's old token must be rejected
    const afterDeleteMe = await meRoute.GET(
      makeJsonRequest('http://localhost:3000/api/auth/me', {
        token: driver.token,
      })
    );
    assert.equal(afterDeleteMe.status, 401);
  });

  await t.test('5. Nurturing and Routing (/api/routes & /api/routes/plan)', async () => {
    const nurturingReject = await nurturingRoute.POST(
      makeJsonRequest('http://localhost:3000/api/nurturing', {
        method: 'POST',
        body: {
          email: 'outsider@gmail.com',
          firstName: 'Bob',
        },
      })
    );
    assert.equal(nurturingReject.status, 403);

    const nurturingPost = await nurturingRoute.POST(
      makeJsonRequest('http://localhost:3000/api/nurturing', {
        method: 'POST',
        body: {
          email: 'lead@ele.gouv.qc.ca',
          firstName: 'Léa',
          schoolName: 'École secondaire Jean-Baptiste-Meilleur',
          commuteRole: 'passenger',
          locale: 'fr',
        },
      })
    );
    assert.equal(nurturingPost.status, 201);
    const nurturingJson = await nurturingPost.json();
    assert.equal(nurturingJson.sequence.length, 4);

    // GET /api/routes validation
    const badRoute = await routesGetRoute.GET(
      makeJsonRequest('http://localhost:3000/api/routes?originLat=45.5')
    );
    assert.equal(badRoute.status, 400);

    const goodRouteGet = await routesGetRoute.GET(
      makeJsonRequest(
        'http://localhost:3000/api/routes?originLat=45.5252&originLng=-73.5219&destLat=45.5017&destLng=-73.6157'
      )
    );
    assert.equal(goodRouteGet.status, 200);
    const routeGetJson = await goodRouteGet.json();
    assert.ok(routeGetJson.route.distanceKm > 0);
    assert.ok(routeGetJson.route.durationMinutes > 0);

    const goodRoutePost = await routesPlanRoute.POST(
      makeJsonRequest('http://localhost:3000/api/routes/plan', {
        method: 'POST',
        body: {
          originLabel: 'Métro Longueuil',
          destinationLabel: 'UdeM Roger-Gaudry',
        },
      })
    );
    assert.equal(goodRoutePost.status, 200);
    const routePostJson = await goodRoutePost.json();
    assert.ok(routePostJson.route.distanceKm > 0);
  });
});
