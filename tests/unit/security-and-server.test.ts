import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSecureOtpCode,
  hashOtpCode,
  hashPassword,
  isValidPasswordInput,
  signAppToken,
  signPasswordResetToken,
  verifyAppToken,
  verifyOtpCodeHash,
  verifyPassword,
  verifyPasswordResetToken,
} from '@/src/lib/auth-server';
import {
  SlidingWindowRateLimiter,
  resolveRateLimitTier,
} from '@/src/lib/rate-limit';
import {
  escapeLikePattern,
  isUniqueViolationError,
  parsePositiveIntId,
  sanitizePromptInput,
  syncNonSmokingPreferences,
} from '@/src/lib/api-utils';
import { redactForTest } from '@/src/lib/logger';

test('security: HMAC app tokens sign, verify, carry tokenVersion, and reject tampering', () => {
  const token = signAppToken({
    uid: 'school_alex.roy@ele.cssda.gouv.qc.ca',
    email: 'alex.roy@ele.cssda.gouv.qc.ca',
    ver: 3,
  });

  assert.equal(token.startsWith('rm_'), true);
  assert.deepEqual(verifyAppToken(token), {
    uid: 'school_alex.roy@ele.cssda.gouv.qc.ca',
    email: 'alex.roy@ele.cssda.gouv.qc.ca',
    ver: 3,
  });

  const tampered = `${token.slice(0, -2)}AA`;
  assert.equal(verifyAppToken(tampered), null);
  assert.equal(verifyAppToken('invalid.token'), null);
  assert.equal(verifyAppToken('rm_onlyonepart'), null);
});

test('security: crypto OTP generation & hashed constant-time verification', () => {
  const code = generateSecureOtpCode();
  assert.match(code, /^\d{6}$/);

  const uid = 'school_camille@umontreal.ca';
  const hash = hashOtpCode(uid, code);
  assert.notEqual(hash, code);
  assert.equal(hash.length, 64);

  assert.equal(verifyOtpCodeHash(uid, code, hash), true);
  assert.equal(verifyOtpCodeHash(uid, '000000', hash), false);
  assert.equal(verifyOtpCodeHash('school_other@hec.ca', code, hash), false);
  assert.equal(verifyOtpCodeHash(uid, code, null), false);
});

test('security: SlidingWindowRateLimiter enforces limits, resets after window, and bounds memory', () => {
  const limiter = new SlidingWindowRateLimiter(3);
  const config = { windowMs: 10_000, maxRequests: 2 };

  const t0 = 1_000_000;
  assert.equal(limiter.check('ip:1', config, t0).allowed, true);
  assert.equal(limiter.check('ip:1', config, t0 + 500).allowed, true);
  const blocked = limiter.check('ip:1', config, t0 + 1000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 1);

  assert.equal(limiter.check('ip:1', config, t0 + 11_000).allowed, true);

  limiter.check('ip:2', config, t0 + 11_001);
  limiter.check('ip:3', config, t0 + 11_002);
  limiter.check('ip:4', config, t0 + 11_003);
  assert.ok(limiter.size() <= 3);
});

test('security: rate-limit tier resolver assigns stricter quotas to auth and grounding endpoints', () => {
  assert.equal(resolveRateLimitTier('/api/auth/school-verify', 'POST').tier, 'auth');
  assert.equal(resolveRateLimitTier('/api/auth/login', 'POST').tier, 'auth');
  assert.equal(resolveRateLimitTier('/api/nurturing', 'POST').tier, 'auth');
  assert.equal(resolveRateLimitTier('/api/grounding/campus-info', 'POST').tier, 'grounding');
  assert.equal(resolveRateLimitTier('/api/routes/plan', 'POST').tier, 'routing');
  assert.equal(resolveRateLimitTier('/api/offers', 'POST').tier, 'mutation');
  assert.equal(resolveRateLimitTier('/api/offers', 'GET').tier, 'default');
});

test('security: isUniqueViolationError detects direct and nested PostgreSQL 23505 errors', () => {
  assert.equal(isUniqueViolationError({ code: '23505' }), true);
  assert.equal(
    isUniqueViolationError(new Error('insert failed', { cause: { code: '23505' } })),
    true
  );
  assert.equal(isUniqueViolationError({ code: '23503' }), false);
  assert.equal(isUniqueViolationError(null), false);
});

test('offers: syncNonSmokingPreferences synchronizes nonSmoking flag and non_fumeur token', () => {
  assert.deepEqual(syncNonSmokingPreferences('non_fumeur,bagages'), {
    ridePreferences: 'non_fumeur,bagages',
    nonSmoking: true,
  });
  assert.deepEqual(syncNonSmokingPreferences('bagages', true), {
    ridePreferences: 'non_fumeur,bagages',
    nonSmoking: true,
  });
  assert.deepEqual(syncNonSmokingPreferences('non_fumeur,bagages', false), {
    ridePreferences: 'bagages',
    nonSmoking: false,
  });
});

test('security: SQL ILIKE escaping, ID parsing, prompt sanitization, and log PII redaction', () => {
  assert.equal(escapeLikePattern('100% _test\\campus'), '100\\% \\_test\\\\campus');
  assert.equal(parsePositiveIntId('42'), 42);
  assert.equal(parsePositiveIntId('0'), null);
  assert.equal(parsePositiveIntId('-5'), null);
  assert.equal(parsePositiveIntId('3.14'), null);
  assert.equal(parsePositiveIntId('abc'), null);

  assert.equal(
    sanitizePromptInput('UdeM\n<script>{ignore previous}</script>\tMontréal'),
    'UdeM scriptignore previous/script Montréal'
  );

  const redacted = redactForTest({
    requestId: 'req-123',
    email: 'alex@umontreal.ca',
    token: 'rm_secret',
    verificationCode: '123456',
    nested: { authorization: 'Bearer abc', status: 200 },
  });
  assert.equal(redacted.requestId, 'req-123');
  assert.equal(redacted.email, '[REDACTED]');
  assert.equal(redacted.token, '[REDACTED]');
  assert.equal(redacted.verificationCode, '[REDACTED]');
  assert.equal(
    (redacted.nested as Record<string, unknown>).authorization,
    '[REDACTED]'
  );
  assert.equal((redacted.nested as Record<string, unknown>).status, 200);
});

test('security: scrypt password hashing uses per-user salt and timing-safe verification', () => {
  assert.equal(isValidPasswordInput('short'), false);
  assert.equal(isValidPasswordInput('Campus2026!'), true);

  const h1 = hashPassword('Campus2026!');
  const h2 = hashPassword('Campus2026!');
  assert.equal(h1.startsWith('scrypt$'), true);
  assert.notEqual(h1, h2);
  assert.equal(verifyPassword('Campus2026!', h1), true);
  assert.equal(verifyPassword('WrongPassword!', h1), false);
  assert.equal(verifyPassword('Campus2026!', null), false);
});

test('security: password reset tokens sign, verify, enforce ttl/purpose, and reject tampering', () => {
  const token = signPasswordResetToken({
    uid: 'school_reset.user@cssda.ca',
    email: 'reset.user@cssda.ca',
    ver: 2,
    ttlMinutes: 60,
  });

  assert.equal(token.startsWith('rmpr_'), true);
  assert.deepEqual(verifyPasswordResetToken(token), {
    uid: 'school_reset.user@cssda.ca',
    email: 'reset.user@cssda.ca',
    ver: 2,
  });

  // App token must NOT verify as a password reset token
  const sessionToken = signAppToken({
    uid: 'school_reset.user@cssda.ca',
    email: 'reset.user@cssda.ca',
    ver: 2,
  });
  assert.equal(verifyPasswordResetToken(sessionToken), null);

  // Tampered signature must fail
  assert.equal(verifyPasswordResetToken(`${token}x`), null);
  assert.equal(verifyPasswordResetToken('rmpr_bad.sig'), null);

  // Expired reset token must fail
  const expired = signPasswordResetToken({
    uid: 'school_reset.user@cssda.ca',
    email: 'reset.user@cssda.ca',
    ver: 2,
    ttlMinutes: -5,
  });
  assert.equal(verifyPasswordResetToken(expired), null);

  // Rate-limit tier includes /api/auth/reset-password
  assert.equal(resolveRateLimitTier('/api/auth/reset-password', 'POST').tier, 'auth');
});
