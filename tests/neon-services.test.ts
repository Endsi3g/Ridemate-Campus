import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScopedStorageKey,
  getStorageBucketName,
  hasValidImageSignature,
  isAllowedImageMimeType,
  isNeonStorageConfigured,
  isStorageKeyOwnedBy,
  isValidStorageKey,
  parseImageDataUrl,
  sanitizeOwnerSegment,
} from '../src/lib/neon-storage.ts';
import { isNeonAiGatewayConfigured } from '../src/lib/gemini.ts';
import { isNeonFunctionConfigured } from '../src/lib/neon-functions.ts';
import { isNeonRealtimeConfigured } from '../src/lib/neon-realtime.ts';

function withClearedEnv<T>(keys: string[], fn: () => T): T {
  const backup: Record<string, string | undefined> = {};
  for (const key of keys) {
    backup[key] = process.env[key];
    delete process.env[key];
  }
  try {
    return fn();
  } finally {
    for (const key of keys) {
      if (backup[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = backup[key];
      }
    }
  }
}

test('Neon storage key generation sanitizes uid and enforces ownership', () => {
  assert.equal(sanitizeOwnerSegment('pilot:student/123'), 'pilot_student_123');
  assert.equal(isAllowedImageMimeType('image/jpeg'), true);
  assert.equal(isAllowedImageMimeType('image/png'), true);
  assert.equal(isAllowedImageMimeType('image/webp'), true);
  assert.equal(isAllowedImageMimeType('image/svg+xml'), false);

  const key = buildScopedStorageKey('offer', 'student:abc', 'image/png');
  assert.match(key, /^offer\/student_abc\/\d+-[a-z0-9]+\.png$/);
  assert.equal(isValidStorageKey(key), true);
  assert.equal(isStorageKeyOwnedBy(key, 'student:abc'), true);
  assert.equal(isStorageKeyOwnedBy(key, 'other-student'), false);
});

test('Neon storage rejects path traversal and malformed keys', () => {
  assert.equal(isValidStorageKey('../secrets/file.png'), false);
  assert.equal(isValidStorageKey('offer/user/../other.png'), false);
  assert.equal(isValidStorageKey('offer//user/file.png'), false);
  assert.equal(isValidStorageKey('unknown/user/file.png'), false);
  assert.equal(isStorageKeyOwnedBy('../secrets/file.png', 'user'), false);
});

test('parseImageDataUrl validates allowed image payloads', () => {
  const onePixelPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const parsed = parseImageDataUrl(onePixelPng);
  assert.ok(parsed);
  assert.equal(parsed.contentType, 'image/png');
  assert.ok(parsed.bytes.byteLength > 20);

  assert.equal(parseImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(parseImageDataUrl('not-a-data-url'), null);
  assert.equal(
    parseImageDataUrl('data:image/png;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='),
    null
  );
  assert.equal(
    hasValidImageSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'),
    true
  );
  assert.equal(
    hasValidImageSignature(new Uint8Array([0x3c, 0x73, 0x76, 0x67]), 'image/jpeg'),
    false
  );
});

test('Neon configuration detectors return false cleanly when env vars are absent', () => {
  withClearedEnv(
    [
      'NEON_AI_GATEWAY_BASE_URL',
      'NEON_AI_GATEWAY_TOKEN',
      'AWS_ACCESS_KEY_ID',
      'AWS_SECRET_ACCESS_KEY',
      'AWS_ENDPOINT_URL_S3',
      'NEON_STORAGE_BUCKET',
      'NEON_REALTIME_URL',
      'NEXT_PUBLIC_NEON_REALTIME_URL',
      'NEON_REALTIME_SECRET',
      'NEON_BRANCH_ID',
      'NEON_FUNCTION_HOST_SUFFIX',
      'NEON_HELLO_FUNCTION_URL',
    ],
    () => {
      assert.equal(isNeonAiGatewayConfigured(), false);
      assert.equal(isNeonStorageConfigured(), false);
      assert.equal(isNeonRealtimeConfigured(), false);
      assert.equal(isNeonFunctionConfigured(), false);
      assert.equal(getStorageBucketName(), 'uploads');
    }
  );
});
