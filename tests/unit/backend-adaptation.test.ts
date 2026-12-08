import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSchoolCategoryLabel,
  groupSchoolsByCategory,
  localizeSchoolName,
  normalizeSchoolCategory,
} from '@/lib/ridemate-rules';
import { SEED_SCHOOLS } from '@/lib/mock/seed-data';
import {
  paginateByCursor,
  sanitizePublicParticipant,
} from '../../src/db/repository.ts';
import { getOpenApiSpec } from '../../src/lib/openapi-spec.ts';
import { applyCorsHeaders, resolveCorsOrigin } from '../../middleware.ts';

test('groupSchoolsByCategory accurately classifies all 20 SEED_SCHOOLS into secondary, cfp, and cea', () => {
  const groupsFr = groupSchoolsByCategory(SEED_SCHOOLS, 'fr');
  const keys = groupsFr.map((g) => g.key);
  assert.deepEqual(keys, ['secondary', 'cfp', 'cea']);

  const secondary = groupsFr.find((g) => g.key === 'secondary');
  const cfp = groupsFr.find((g) => g.key === 'cfp');
  const cea = groupsFr.find((g) => g.key === 'cea');

  assert.equal(secondary?.schools.length, 14);
  assert.equal(cfp?.schools.length, 4); // 3 CFP + SAE des Affluents
  assert.equal(cea?.schools.length, 2); // 2 FGA/CEA
  assert.equal(
    (secondary?.schools.length ?? 0) +
      (cfp?.schools.length ?? 0) +
      (cea?.schools.length ?? 0),
    20
  );

  assert.equal(
    normalizeSchoolCategory('training_center', 'CFP des Riverains (CFPR)'),
    'cfp'
  );
  assert.equal(
    normalizeSchoolCategory('training_center', "Centre L'Avenir — Éducation des adultes"),
    'cea'
  );
  assert.equal(getSchoolCategoryLabel('cfp', 'en'), 'Vocational Training Centers (CFP)');
  assert.equal(
    localizeSchoolName('École secondaire Armand-Corbeil', 'en'),
    'Armand-Corbeil Secondary School'
  );
  assert.equal(
    localizeSchoolName('CFP des Moulins — Édifice des Industries', 'en'),
    'Des Moulins Vocational Training Center (CFP) — Industries Building'
  );
});

test('paginateByCursor slices ordered items deterministically and clamps limits (1..50)', () => {
  const items = Array.from({ length: 12 }, (_, idx) => ({ id: idx + 1 }));

  const page1 = paginateByCursor(items, { limit: 5 });
  assert.deepEqual(
    page1.items.map((x) => x.id),
    [1, 2, 3, 4, 5]
  );
  assert.equal(page1.nextCursor, 5);
  assert.equal(page1.hasMore, true);

  const page2 = paginateByCursor(items, { cursor: page1.nextCursor, limit: 5 });
  assert.deepEqual(
    page2.items.map((x) => x.id),
    [6, 7, 8, 9, 10]
  );
  assert.equal(page2.nextCursor, 10);
  assert.equal(page2.hasMore, true);

  const page3 = paginateByCursor(items, { cursor: page2.nextCursor, limit: 5 });
  assert.deepEqual(
    page3.items.map((x) => x.id),
    [11, 12]
  );
  assert.equal(page3.nextCursor, null);
  assert.equal(page3.hasMore, false);

  const clamped = paginateByCursor(items, { limit: 500 });
  assert.equal(clamped.items.length, 12);
});

test('resolveCorsOrigin and applyCorsHeaders handle wildcard and explicit origins safely', () => {
  const prev = process.env.CORS_ALLOWED_ORIGINS;
  try {
    process.env.CORS_ALLOWED_ORIGINS = '*';
    assert.equal(resolveCorsOrigin('https://app.example.com'), '*');
    const wildHeaders = new Headers();
    applyCorsHeaders(wildHeaders, '*');
    assert.equal(wildHeaders.get('Access-Control-Allow-Origin'), '*');
    assert.equal(wildHeaders.get('Access-Control-Allow-Credentials'), null);

    process.env.CORS_ALLOWED_ORIGINS = 'https://cssda.example.ca,https://admin.example.ca';
    assert.equal(resolveCorsOrigin('https://cssda.example.ca'), 'https://cssda.example.ca');
    assert.equal(resolveCorsOrigin('https://evil.example'), 'https://cssda.example.ca');

    const explicitHeaders = new Headers();
    applyCorsHeaders(explicitHeaders, 'https://cssda.example.ca');
    assert.equal(explicitHeaders.get('Access-Control-Allow-Origin'), 'https://cssda.example.ca');
    assert.equal(explicitHeaders.get('Access-Control-Allow-Credentials'), 'true');
    assert.equal(explicitHeaders.get('Vary'), 'Origin');
  } finally {
    process.env.CORS_ALLOWED_ORIGINS = prev;
  }
});

test('getOpenApiSpec produces a valid OpenAPI 3.1.0 specification covering unified routes', () => {
  const spec = getOpenApiSpec('https://ridemate.example');
  assert.equal(spec.openapi, '3.1.0');
  assert.equal(spec.servers[0].url, 'https://ridemate.example');
  assert.ok(spec.components.securitySchemes.cookieAuth);
  assert.ok(spec.components.securitySchemes.bearerAuth);

  const requiredPaths = [
    '/api/health',
    '/api/openapi.json',
    '/api/auth/login',
    '/api/auth/logout',
    '/api/auth/me',
    '/api/bookings',
    '/api/offers/{id}/reserve',
    '/api/schools',
    '/api/routes',
    '/api/routes/plan',
    '/api/realtime/offers',
    '/api/realtime/conversations/{id}',
  ] as const;

  for (const p of requiredPaths) {
    assert.ok(p in spec.paths, `Expected OpenAPI path ${p}`);
  }
});

test('sanitizePublicParticipant enforces Law 25 school and avatar redaction', () => {
  const hidden = sanitizePublicParticipant(
    {
      id: 7,
      firstName: 'Camille',
      emailVerified: true,
      showSchoolOnProfile: false,
      hideAvatarPublicly: true,
      avatarUrl: 'https://example.com/avatar.png',
    },
    { name: 'CFP des Riverains (CFPR)' }
  );
  assert.equal(hidden.schoolName, 'CSSDA Vérifié');
  assert.equal(hidden.avatarUrl, null);

  const visible = sanitizePublicParticipant(
    {
      id: 8,
      firstName: 'Alex',
      emailVerified: true,
      showSchoolOnProfile: true,
      hideAvatarPublicly: false,
      avatarUrl: 'https://example.com/alex.png',
    },
    { name: 'CFP des Riverains (CFPR)' }
  );
  assert.equal(visible.schoolName, 'CFP des Riverains (CFPR)');
  assert.equal(visible.avatarUrl, 'https://example.com/alex.png');
});
