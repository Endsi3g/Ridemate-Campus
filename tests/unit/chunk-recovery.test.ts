import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attemptStaleAssetReload,
  CHUNK_RECOVERY_INIT_SCRIPT,
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_STORAGE_KEY,
  isStaleAssetError,
} from '../../lib/chunk-recovery';
import { buildContentSecurityPolicy } from '../../middleware';

test('isStaleAssetError detects dynamic import and chunk 404 failures accurately', () => {
  assert.equal(
    isStaleAssetError(
      new TypeError(
        'Failed to fetch dynamically imported module: https://example.workers.dev/_next/static/chunks/DWfh1r4J.js'
      )
    ),
    true
  );
  assert.equal(isStaleAssetError(new Error('Importing a module script failed.')), true);
  assert.equal(isStaleAssetError({ name: 'ChunkLoadError', message: 'Loading chunk 12 failed.' }), true);
  assert.equal(isStaleAssetError(new Error('Loading CSS chunk peXe1mVi failed.')), true);

  assert.equal(isStaleAssetError(new Error('Network timeout')), false);
  assert.equal(isStaleAssetError(new Error('cssda_domain_required')), false);
  assert.equal(isStaleAssetError(null), false);
});

test('attemptStaleAssetReload throttles to 1 reload per 15s window and skips offline state', () => {
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  let reloads = 0;
  const reload = () => {
    reloads += 1;
  };

  // Offline: never reload
  assert.equal(
    attemptStaleAssetReload({ storage, nowMs: 100_000, isOnline: false, reload }),
    false
  );
  assert.equal(reloads, 0);

  // First online stale-asset error triggers reload
  assert.equal(
    attemptStaleAssetReload({ storage, nowMs: 100_000, isOnline: true, reload }),
    true
  );
  assert.equal(reloads, 1);
  assert.equal(mem.get(CHUNK_RELOAD_STORAGE_KEY), '100000');

  // Second error within 15s cooldown is blocked (prevents infinite reload loop)
  assert.equal(
    attemptStaleAssetReload({
      storage,
      nowMs: 100_000 + CHUNK_RELOAD_COOLDOWN_MS - 1,
      isOnline: true,
      reload,
    }),
    false
  );
  assert.equal(reloads, 1);

  // After cooldown window elapses, reload is allowed again
  assert.equal(
    attemptStaleAssetReload({
      storage,
      nowMs: 100_000 + CHUNK_RELOAD_COOLDOWN_MS,
      isOnline: true,
      reload,
    }),
    true
  );
  assert.equal(reloads, 2);
});

test('CHUNK_RECOVERY_INIT_SCRIPT listens for vite:preloadError and /_next/static/ errors', () => {
  assert.ok(CHUNK_RECOVERY_INIT_SCRIPT.includes('vite:preloadError'));
  assert.ok(CHUNK_RECOVERY_INIT_SCRIPT.includes('/_next/static/'));
  assert.ok(CHUNK_RECOVERY_INIT_SCRIPT.includes('unhandledrejection'));
});

test('buildContentSecurityPolicy allows Neon & Supabase endpoints and removes legacy Firebase origins', async () => {
  const { isNeonDatabaseUrl, isSupabaseDatabaseUrl } = await import(
    '../../src/db/index'
  );
  const prodCsp = buildContentSecurityPolicy(false);
  assert.ok(prodCsp.includes('wss://*.neon.tech'));
  assert.ok(prodCsp.includes('https://*.neon.tech'));
  assert.ok(prodCsp.includes('wss://*.supabase.co'));
  assert.ok(prodCsp.includes('https://*.supabase.co'));
  assert.ok(prodCsp.includes("font-src 'self' https://fonts.gstatic.com data:"));
  assert.equal(prodCsp.includes('firebaseio.com'), false);
  assert.equal(prodCsp.includes('identitytoolkit.googleapis.com'), false);
  assert.equal(prodCsp.includes('apis.google.com'), false);
  assert.equal(prodCsp.includes('perplexity.ai'), false);

  assert.equal(
    isNeonDatabaseUrl('postgresql://u:p@ep-cool-pooler.us-east-2.aws.neon.tech/neondb'),
    true
  );
  assert.equal(
    isSupabaseDatabaseUrl('postgresql://postgres.ref:pw@aws-0-ca-central-1.pooler.supabase.com:6543/postgres'),
    true
  );
  assert.equal(isNeonDatabaseUrl('postgresql://postgres:pw@localhost:5432/db'), false);
  assert.equal(isSupabaseDatabaseUrl('postgresql://postgres:pw@localhost:5432/db'), false);
});
