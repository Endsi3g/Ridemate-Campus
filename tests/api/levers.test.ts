import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRateLimit,
  getRateLimitHeaders,
  resetRateLimitStoreForTests,
} from '../../src/lib/rate-limiter.ts';
import {
  createBlockSchema,
  createReportSchema,
  parseJsonBody,
} from '../../src/lib/validate.ts';
import { paginateByCursor } from '../../src/db/repository.ts';

test('Levier 1: sliding-window rate limiter blocks after max and resets', () => {
  resetRateLimitStoreForTests();
  const prevDisable = process.env.DISABLE_RATE_LIMIT;
  delete process.env.DISABLE_RATE_LIMIT;

  try {
    const r1 = checkRateLimit('user-1', 'otp', { max: 2, windowMs: 60_000 });
    const r2 = checkRateLimit('user-1', 'otp', { max: 2, windowMs: 60_000 });
    const r3 = checkRateLimit('user-1', 'otp', { max: 2, windowMs: 60_000 });

    assert.equal(r1.ok, true);
    assert.equal(r1.remaining, 1);
    assert.equal(r2.ok, true);
    assert.equal(r2.remaining, 0);
    assert.equal(r3.ok, false);
    assert.equal(r3.remaining, 0);

    const headers = getRateLimitHeaders(r3);
    assert.equal(headers['X-RateLimit-Remaining'], '0');
    assert.ok(Number(headers['Retry-After']) >= 1);

    // Separate key has independent quota
    const other = checkRateLimit('user-2', 'otp', { max: 2, windowMs: 60_000 });
    assert.equal(other.ok, true);
  } finally {
    resetRateLimitStoreForTests();
    if (prevDisable !== undefined) {
      process.env.DISABLE_RATE_LIMIT = prevDisable;
    }
  }
});

test('Levier 2: Zod parseJsonBody handles malformed JSON and invalid fields uniformly', async () => {
  const badJsonReq = new Request('http://localhost:3000/api/blocks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid-json',
  });
  const badJsonRes = await parseJsonBody(badJsonReq, createBlockSchema);
  assert.equal(badJsonRes.ok, false);
  if (!badJsonRes.ok) {
    assert.equal(badJsonRes.response.status, 400);
  }

  const invalidFieldReq = new Request('http://localhost:3000/api/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetType: 'invalid_type', targetId: -5 }),
  });
  const invalidFieldRes = await parseJsonBody(invalidFieldReq, createReportSchema);
  assert.equal(invalidFieldRes.ok, false);
  if (!invalidFieldRes.ok) {
    assert.equal(invalidFieldRes.response.status, 400);
    const body = await invalidFieldRes.response.json();
    assert.equal(body.error, 'Validation failed');
    assert.ok(body.errors.targetType);
    assert.ok(body.errors.targetId);
  }

  const validReq = new Request('http://localhost:3000/api/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetId: 12, details: '  test detail  ' }),
  });
  const validRes = await parseJsonBody(validReq, createReportSchema);
  assert.equal(validRes.ok, true);
  if (validRes.ok) {
    assert.equal(validRes.data.targetType, 'offer');
    assert.equal(validRes.data.reason, 'other');
    assert.equal(validRes.data.targetId, 12);
    assert.equal(validRes.data.details, 'test detail');
  }
});

test('Levier 3: paginateByCursor slices pages and yields nextCursor accurately', () => {
  const items = [
    { id: 10 },
    { id: 20 },
    { id: 30 },
    { id: 40 },
    { id: 50 },
  ];

  const page1 = paginateByCursor(items, { limit: 2 });
  assert.deepEqual(page1.items, [{ id: 10 }, { id: 20 }]);
  assert.equal(page1.nextCursor, 20);
  assert.equal(page1.hasMore, true);

  const page2 = paginateByCursor(items, { cursor: page1.nextCursor, limit: 2 });
  assert.deepEqual(page2.items, [{ id: 30 }, { id: 40 }]);
  assert.equal(page2.nextCursor, 40);
  assert.equal(page2.hasMore, true);

  const page3 = paginateByCursor(items, { cursor: page2.nextCursor, limit: 2 });
  assert.deepEqual(page3.items, [{ id: 50 }]);
  assert.equal(page3.nextCursor, null);
  assert.equal(page3.hasMore, false);
});
