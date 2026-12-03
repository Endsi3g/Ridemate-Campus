import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

// Isolate integration tests in the dedicated test database
process.env.SQL_DB_NAME = process.env.TEST_SQL_DB_NAME || 'ridemate_campus_test';
process.env.SESSION_SIGNING_SECRET =
  process.env.SESSION_SIGNING_SECRET || 'test_ridemate_signing_secret';
process.env.ALLOW_DEV_OTP_PREVIEW = 'true';

import { NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';

export async function resetTestDatabase() {
  const { db } = await import('../../src/db/index.ts');
  const { resetSeedCacheForTests } = await import('../../src/db/repository.ts');
  resetSeedCacheForTests();
  await db.execute(
    sql`TRUNCATE TABLE messages, conversations, favorites, blocks, reports, offers, nurturing_leads, users, schools RESTART IDENTITY CASCADE`
  );
}

export function makeJsonRequest(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'OPTIONS';
    body?: unknown;
    token?: string;
    headers?: Record<string, string>;
  } = {}
): NextRequest {
  const headers = new Headers(options.headers ?? {});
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

export async function createAuthenticatedTestUser(params: {
  uid: string;
  email: string;
  firstName: string;
  role?: 'student' | 'admin';
}) {
  const { ensureSeedData } = await import('../../src/db/repository.ts');
  const { getOrCreateDbUser, signAppToken } = await import(
    '../../src/lib/auth-server.ts'
  );
  const { db } = await import('../../src/db/index.ts');
  const { users } = await import('../../src/db/schema.ts');
  const { eq } = await import('drizzle-orm');

  await ensureSeedData();
  const user = await getOrCreateDbUser({
    uid: params.uid,
    email: params.email,
    firstName: params.firstName,
    emailVerified: true,
    allowReactivateDeleted: true,
  });
  if (params.role === 'admin' && user.role !== 'admin') {
    await db.update(users).set({ role: 'admin' }).where(eq(users.id, user.id));
    user.role = 'admin';
  }
  const token = signAppToken({ uid: user.uid, email: user.schoolEmail });
  return { user, token };
}
