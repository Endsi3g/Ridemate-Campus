import test from 'node:test';
import assert from 'node:assert/strict';
import { isTransientDbError, withDbRetry } from './index.ts';

test('isTransientDbError detects Cloud SQL scale-to-zero codes and network patterns', () => {
  assert.equal(isTransientDbError({ code: '57P01' }), true);
  assert.equal(isTransientDbError({ code: '08006' }), true);
  assert.equal(
    isTransientDbError({ message: 'Connection terminated unexpectedly' }),
    true
  );
  assert.equal(
    isTransientDbError({ cause: { message: 'read ECONNRESET' } }),
    true
  );
  assert.equal(isTransientDbError({ code: '23505', message: 'duplicate key' }), false);
  assert.equal(isTransientDbError(null), false);
});

test('withDbRetry retries transient failures and succeeds once connection recovers', async () => {
  let attempts = 0;
  const result = await withDbRetry(async () => {
    attempts += 1;
    if (attempts < 3) {
      const err = new Error('Connection terminated unexpectedly') as Error & {
        code?: string;
      };
      err.code = '57P01';
      throw err;
    }
    return 'recovered';
  }, 2);

  assert.equal(result, 'recovered');
  assert.equal(attempts, 3);
});

test('withDbRetry does not retry non-transient application or constraint errors', async () => {
  let attempts = 0;
  await assert.rejects(
    () =>
      withDbRetry(async () => {
        attempts += 1;
        const err = new Error('duplicate key value') as Error & { code?: string };
        err.code = '23505';
        throw err;
      }, 2),
    /duplicate key value/
  );
  assert.equal(attempts, 1);
});
