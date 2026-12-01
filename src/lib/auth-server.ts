import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getAdminAuth } from './firebase-admin.ts';
import { db } from '../db/index.ts';
import { schools, users } from '../db/schema.ts';
import {
  isAuthorizedSchoolEmail,
  normalizeEmail,
} from '../../lib/ridemate-rules.ts';
import { getAdminEmails } from './env.ts';
import { logger } from './logger.ts';

export const SESSION_COOKIE_NAME = 'rm_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const globalForAuth = globalThis as unknown as {
  __ridemateSessionSecret?: string;
};

function getSigningSecret(): string {
  const configured = process.env.SESSION_SIGNING_SECRET?.trim();
  if (configured) {
    if (process.env.NODE_ENV === 'production' && configured.length < 32) {
      throw new Error(
        'SESSION_SIGNING_SECRET must be at least 32 characters in production.'
      );
    }
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'SESSION_SIGNING_SECRET is required in production. Generate with: openssl rand -hex 32'
    );
  }
  if (!globalForAuth.__ridemateSessionSecret) {
    globalForAuth.__ridemateSessionSecret = crypto
      .randomBytes(32)
      .toString('hex');
  }
  return globalForAuth.__ridemateSessionSecret;
}

export interface AuthenticatedUser {
  id: number;
  uid: string;
  schoolEmail: string;
  firstName: string;
  schoolId: number | null;
  schoolName: string | null;
  role: 'student' | 'admin';
  authProvider: 'google' | 'apple' | 'email' | 'pilot';
  avatarUrl: string | null;
  commuteRole: 'driver' | 'passenger' | 'both';
  nurturingOptIn: boolean;
  emailVerified: boolean;
  vehicleModel: string;
  vehicleColor: string;
  defaultSeats: number;
  preferredAmenities: string[];
  bio: string;
  memberSince: string;
}

export function generateSecureOtpCode(): string {
  return String(crypto.randomInt(100_000, 1_000_000));
}

export function hashOtpCode(uid: string, code: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${uid}:${code.trim()}`)
    .digest('hex');
}

export function verifyOtpCodeHash(
  uid: string,
  code: string,
  storedHash: string | null
): boolean {
  if (!storedHash || !code.trim()) return false;
  const candidate = hashOtpCode(uid, code);
  const a = Buffer.from(candidate);
  const b = Buffer.from(storedHash);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signAppToken(payload: {
  uid: string;
  email: string;
  ver?: number;
}): string {
  const data = Buffer.from(
    JSON.stringify({
      uid: payload.uid,
      email: payload.email,
      ver: payload.ver ?? 1,
      exp: Date.now() + SESSION_TTL_SECONDS * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(data)
    .digest('base64url');
  return `rm_${data}.${sig}`;
}

export function verifyAppToken(
  token: string
): { uid: string; email: string; ver: number } | null {
  if (!token.startsWith('rm_')) return null;
  const raw = token.slice(3);
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  let expectedSig: string;
  try {
    expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(data)
      .digest('base64url');
  } catch {
    return null;
  }
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    if (typeof parsed.uid !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }
    const ver = typeof parsed.ver === 'number' ? parsed.ver : 1;
    return { uid: parsed.uid, email: parsed.email, ver };
  } catch {
    return null;
  }
}

export function attachSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

function mapUserRowToAuthenticated(
  userRow: typeof users.$inferSelect,
  schoolName: string | null,
  adminEmails: string[]
): AuthenticatedUser {
  const isAdmin =
    userRow.role === 'admin' ||
    adminEmails.includes(normalizeEmail(userRow.schoolEmail));
  return {
    id: userRow.id,
    uid: userRow.uid,
    schoolEmail: userRow.schoolEmail,
    firstName: userRow.firstName,
    schoolId: userRow.schoolId,
    schoolName,
    role: isAdmin ? 'admin' : 'student',
    authProvider:
      (userRow.authProvider as AuthenticatedUser['authProvider']) || 'email',
    avatarUrl: userRow.avatarUrl ?? null,
    commuteRole:
      (userRow.commuteRole as AuthenticatedUser['commuteRole']) || 'both',
    nurturingOptIn: userRow.nurturingOptIn,
    emailVerified: userRow.emailVerified,
    vehicleModel: userRow.vehicleModel || '',
    vehicleColor: userRow.vehicleColor || '',
    defaultSeats: userRow.defaultSeats ?? 3,
    preferredAmenities: userRow.preferredAmenities
      ? userRow.preferredAmenities.split(',').filter(Boolean)
      : [],
    bio: userRow.bio || '',
    memberSince: userRow.createdAt.toISOString(),
  };
}

export async function getActiveDbUserByUid(
  uid: string,
  expectedTokenVersion?: number
): Promise<AuthenticatedUser | null> {
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);

  if (existing.length === 0) return null;
  const userRow = existing[0];
  // Never resurrect soft-deleted (Law 25 erased) accounts!
  if (userRow.deletedAt) return null;
  if (
    expectedTokenVersion !== undefined &&
    userRow.tokenVersion !== expectedTokenVersion
  ) {
    return null;
  }

  const schoolRow = userRow.schoolId
    ? (
        await db
          .select()
          .from(schools)
          .where(eq(schools.id, userRow.schoolId))
          .limit(1)
      )[0]
    : null;

  return mapUserRowToAuthenticated(
    userRow,
    schoolRow?.name ?? null,
    getAdminEmails()
  );
}

export async function getOrCreateDbUser(params: {
  uid: string;
  email: string;
  firstName?: string;
  schoolId?: number | null;
  emailVerified?: boolean;
  authProvider?: 'google' | 'apple' | 'email' | 'pilot';
  avatarUrl?: string | null;
  commuteRole?: 'driver' | 'passenger' | 'both';
  nurturingOptIn?: boolean;
}): Promise<AuthenticatedUser> {
  const normalized = normalizeEmail(params.email);
  const adminEmails = getAdminEmails();
  const isAdmin = adminEmails.includes(normalized);
  const domainCheck = isAuthorizedSchoolEmail(normalized);

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.uid, params.uid))
    .limit(1);

  if (existing.length > 0 && !existing[0].deletedAt) {
    const userRow = existing[0];
    const schoolRow = userRow.schoolId
      ? (
          await db
            .select()
            .from(schools)
            .where(eq(schools.id, userRow.schoolId))
            .limit(1)
        )[0]
      : null;
    return mapUserRowToAuthenticated(
      userRow,
      schoolRow?.name ?? null,
      adminEmails
    );
  }

  let defaultSchoolId = params.schoolId ?? null;
  if (!defaultSchoolId) {
    const allSchools = await db.select().from(schools);
    if (allSchools.length > 0) {
      const matched = allSchools.find((s) =>
        s.emailDomains
          .split(',')
          .some(
            (d) =>
              d.trim() &&
              domainCheck.domain?.endsWith(d.trim().toLowerCase())
          )
      );
      defaultSchoolId = matched ? matched.id : allSchools[0].id;
    }
  }

  const fallbackFirstName =
    (params.firstName || '').trim() ||
    normalized.split('@')[0].split('.')[0].replace(/[^a-zA-ZÀ-ÿ-]/g, '') ||
    'Étudiant';
  const formattedFirstName =
    fallbackFirstName.charAt(0).toUpperCase() + fallbackFirstName.slice(1);

  const [upserted] = await db
    .insert(users)
    .values({
      uid: params.uid,
      schoolEmail: normalized,
      firstName: formattedFirstName,
      schoolId: defaultSchoolId,
      role: isAdmin ? 'admin' : 'student',
      authProvider: params.authProvider ?? 'email',
      avatarUrl: params.avatarUrl ?? null,
      commuteRole: params.commuteRole ?? 'both',
      nurturingOptIn: params.nurturingOptIn ?? true,
      emailVerified: params.emailVerified ?? false,
      tokenVersion: 1,
      deletedAt: null,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        schoolEmail: normalized,
        firstName: formattedFirstName,
        schoolId: defaultSchoolId,
        deletedAt: null,
        updatedAt: new Date(),
      },
    })
    .returning();

  const schoolRow = upserted.schoolId
    ? (
        await db
          .select()
          .from(schools)
          .where(eq(schools.id, upserted.schoolId))
          .limit(1)
      )[0]
    : null;

  return mapUserRowToAuthenticated(
    upserted,
    schoolRow?.name ?? null,
    adminEmails
  );
}

function extractRequestToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) return bearer;
  }
  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value?.trim();
  return cookieToken || null;
}

export async function resolveAuthFromRequest(
  req: NextRequest
): Promise<AuthenticatedUser | null> {
  const token = extractRequestToken(req);
  if (!token) return null;

  // 1. Check HMAC-signed email/pilot session token (never resurrects deleted accounts)
  if (token.startsWith('rm_')) {
    const verified = verifyAppToken(token);
    if (!verified) return null;
    try {
      return await getActiveDbUserByUid(verified.uid, verified.ver);
    } catch (err) {
      logger.error('Failed to resolve app session user', { error: err });
      return null;
    }
  }

  // 2. Verify Firebase Auth ID Token (Google or Apple Sign-In) via Firebase Admin SDK
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    const hasRealEmail =
      typeof decoded.email === 'string' && decoded.email.includes('@');
    const email = hasRealEmail
      ? decoded.email!
      : `${decoded.uid}@unverified.invalid`;
    const firstName = decoded.name ? decoded.name.split(' ')[0] : undefined;
    const domainCheck = hasRealEmail
      ? isAuthorizedSchoolEmail(email)
      : { valid: false, domain: null };
    const signInProvider = decoded.firebase?.sign_in_provider ?? '';
    const authProvider: AuthenticatedUser['authProvider'] =
      signInProvider.includes('apple')
        ? 'apple'
        : signInProvider.includes('google')
          ? 'google'
          : 'email';

    // Refuse to resurrect an explicitly deleted account
    const existing = await db
      .select({ deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);
    if (existing.length > 0 && existing[0].deletedAt) {
      return null;
    }

    return await getOrCreateDbUser({
      uid: decoded.uid,
      email,
      firstName,
      authProvider,
      avatarUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
      emailVerified:
        hasRealEmail && (domainCheck.valid || Boolean(decoded.email_verified)),
    });
  } catch (err) {
    logger.warn('Firebase token verification failed', { error: err });
    return null;
  }
}
