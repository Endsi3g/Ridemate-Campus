import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db, withDbRetry } from '../db/index.ts';
import { schools, users } from '../db/schema.ts';
import {
  isAcceptedMemberEmail,
  isAuthorizedSchoolEmail,
  normalizeEmail,
} from '../../lib/ridemate-rules.ts';
import type {
  AccountApprovalStatus,
  DriverApprovalStatus,
  FavoriteCorridor,
  TrunkCapacity,
  VehicleBodyType,
  VehiclePowertrain,
} from '../../components/types';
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
  lastName: string;
  schoolId: number | null;
  schoolName: string | null;
  role: 'student' | 'admin';
  authProvider: 'google' | 'apple' | 'email' | 'pilot';
  avatarUrl: string | null;
  bannerUrl: string | null;
  commuteRole: 'driver' | 'passenger' | 'both';
  nurturingOptIn: boolean;
  showSchoolOnProfile: boolean;
  allowDirectMessages: boolean;
  sameSchoolOnly: boolean;
  hideAvatarPublicly: boolean;
  emailVerified: boolean;
  accountApprovalStatus: AccountApprovalStatus;
  driverApprovalStatus: DriverApprovalStatus;
  approvalReviewedAt: string | null;
  approvalNote: string;
  vehicleModel: string;
  vehicleColor: string;
  vehicleBodyType: VehicleBodyType;
  vehiclePowertrain: VehiclePowertrain;
  fuelLPer100Km: number;
  winterTiresEquipped: boolean;
  trunkCapacity: TrunkCapacity;
  licensePlate: string;
  revealFullPlateAtPickup: boolean;
  driverAttestationAcceptedAt: string | null;
  favoriteCorridors: FavoriteCorridor[];
  defaultSeats: number;
  preferredAmenities: string[];
  bio: string;
  memberSince: string;
}

export function isValidPasswordInput(password: string): boolean {
  return password.length >= 8 && password.length <= 128;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(
  password: string,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash || !password) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  try {
    const candidate = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexDigest, 'hex');
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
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

/**
 * Constant-time comparison between a caller-supplied cron secret and CRON_SECRET.
 */
export function matchesCronSecret(
  provided: string | null | undefined,
  expected = process.env.CRON_SECRET
): boolean {
  const cleanExpected = expected?.trim() ?? '';
  const cleanProvided = provided?.trim() ?? '';
  if (!cleanExpected || !cleanProvided) return false;
  const a = Buffer.from(cleanExpected, 'utf8');
  const b = Buffer.from(cleanProvided, 'utf8');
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

export function signPasswordResetToken(payload: {
  uid: string;
  email: string;
  ver: number;
  ttlMinutes?: number;
}): string {
  const ttlMs = (payload.ttlMinutes ?? 30) * 60_000;
  const data = Buffer.from(
    JSON.stringify({
      purpose: 'password_reset',
      uid: payload.uid,
      email: payload.email,
      ver: payload.ver,
      exp: Date.now() + ttlMs,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`pr_${data}`)
    .digest('base64url');
  return `rmpr_${data}.${sig}`;
}

export function verifyPasswordResetToken(
  token: string
): { uid: string; email: string; ver: number } | null {
  if (!token.startsWith('rmpr_')) return null;
  const raw = token.slice(5);
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  let expectedSig: string;
  try {
    expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(`pr_${data}`)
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
    if (parsed.purpose !== 'password_reset') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    if (typeof parsed.uid !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }
    if (typeof parsed.ver !== 'number') return null;
    return { uid: parsed.uid, email: parsed.email, ver: parsed.ver };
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
    lastName: userRow.lastName || '',
    schoolId: userRow.schoolId,
    schoolName,
    role: isAdmin ? 'admin' : 'student',
    authProvider:
      (userRow.authProvider as AuthenticatedUser['authProvider']) || 'email',
    avatarUrl: userRow.avatarUrl ?? null,
    bannerUrl: userRow.bannerUrl ?? null,
    commuteRole:
      (userRow.commuteRole as AuthenticatedUser['commuteRole']) || 'both',
    nurturingOptIn: userRow.nurturingOptIn,
    showSchoolOnProfile: userRow.showSchoolOnProfile ?? true,
    allowDirectMessages: userRow.allowDirectMessages ?? true,
    sameSchoolOnly: userRow.sameSchoolOnly ?? false,
    hideAvatarPublicly: userRow.hideAvatarPublicly ?? false,
    emailVerified: userRow.emailVerified,
    accountApprovalStatus: isAdmin
      ? 'approved'
      : ((userRow.accountApprovalStatus as AccountApprovalStatus) || 'approved'),
    driverApprovalStatus: isAdmin
      ? 'approved'
      : ((userRow.driverApprovalStatus as DriverApprovalStatus) || 'approved'),
    approvalReviewedAt: userRow.approvalReviewedAt
      ? userRow.approvalReviewedAt.toISOString()
      : null,
    approvalNote: userRow.approvalNote || '',
    vehicleModel: userRow.vehicleModel || '',
    vehicleColor: userRow.vehicleColor || '',
    vehicleBodyType:
      (userRow.vehicleBodyType as VehicleBodyType) || 'sedan',
    vehiclePowertrain:
      (userRow.vehiclePowertrain as VehiclePowertrain) || 'gas',
    fuelLPer100Km: userRow.fuelLPer100Km ?? 8.2,
    winterTiresEquipped: userRow.winterTiresEquipped ?? false,
    trunkCapacity: (userRow.trunkCapacity as TrunkCapacity) || 'medium',
    licensePlate: userRow.licensePlate || '',
    revealFullPlateAtPickup: userRow.revealFullPlateAtPickup ?? false,
    driverAttestationAcceptedAt: userRow.driverAttestationAcceptedAt
      ? userRow.driverAttestationAcceptedAt.toISOString()
      : null,
    favoriteCorridors: Array.isArray(userRow.favoriteCorridors)
      ? userRow.favoriteCorridors
      : [],
    defaultSeats: userRow.defaultSeats ?? 3,
    preferredAmenities: userRow.preferredAmenities
      ? userRow.preferredAmenities.split(',').filter(Boolean)
      : [],
    bio: userRow.bio || '',
    memberSince: userRow.createdAt.toISOString(),
  };
}

async function loadSchoolName(
  schoolId: number | null | undefined
): Promise<string | null> {
  if (!schoolId) return null;
  const rows = await withDbRetry(() =>
    db
      .select({ name: schools.name })
      .from(schools)
      .where(eq(schools.id, schoolId))
      .limit(1)
  );
  return rows[0]?.name ?? null;
}

export async function getActiveDbUserByUid(
  uid: string,
  expectedTokenVersion?: number
): Promise<AuthenticatedUser | null> {
  const existing = await withDbRetry(() =>
    db.select().from(users).where(eq(users.uid, uid)).limit(1)
  );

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

  const schoolName = await loadSchoolName(userRow.schoolId);
  return mapUserRowToAuthenticated(userRow, schoolName, getAdminEmails());
}

export async function getOrCreateDbUser(params: {
  uid: string;
  email: string;
  firstName?: string;
  lastName?: string;
  schoolId?: number | null;
  emailVerified?: boolean;
  authProvider?: 'google' | 'apple' | 'email' | 'pilot';
  avatarUrl?: string | null;
  commuteRole?: 'driver' | 'passenger' | 'both';
  role?: 'student' | 'admin';
  nurturingOptIn?: boolean;
  allowReactivateDeleted?: boolean;
  accountApprovalStatus?: AccountApprovalStatus;
  driverApprovalStatus?: DriverApprovalStatus;
  approvalReviewedAt?: Date | null;
  approvalNote?: string;
}): Promise<AuthenticatedUser> {
  const normalized = normalizeEmail(params.email);
  const adminEmails = getAdminEmails();
  const isAdmin = params.role === 'admin' || adminEmails.includes(normalized);
  const resolvedAccountStatus: AccountApprovalStatus = isAdmin
    ? 'approved'
    : (params.accountApprovalStatus ?? 'approved');
  const resolvedDriverStatus: DriverApprovalStatus = isAdmin
    ? 'approved'
    : (params.driverApprovalStatus ?? 'approved');
  const resolvedApprovalReviewedAt =
    params.approvalReviewedAt ?? null;
  const resolvedApprovalNote = params.approvalNote ?? '';
  const domainCheck = isAuthorizedSchoolEmail(normalized);

  const existing = await withDbRetry(() =>
    db.select().from(users).where(eq(users.uid, params.uid)).limit(1)
  );

  if (existing.length > 0 && existing[0].deletedAt && params.allowReactivateDeleted === false) {
    throw new Error('ACCOUNT_DELETED');
  }

  if (existing.length > 0 && !existing[0].deletedAt) {
    const userRow = existing[0];
    const schoolName = await loadSchoolName(userRow.schoolId);
    return mapUserRowToAuthenticated(userRow, schoolName, adminEmails);
  }

  let defaultSchoolId = params.schoolId ?? null;
  if (!defaultSchoolId) {
    const allSchools = await withDbRetry(() => db.select().from(schools));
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

  const emailParts = normalized.split('@')[0].split('.');
  const fallbackFirstName =
    (params.firstName || '').trim() ||
    (emailParts[0] || '').replace(/[^a-zA-ZÀ-ÿ-]/g, '') ||
    'Étudiant';
  const formattedFirstName =
    fallbackFirstName.charAt(0).toUpperCase() + fallbackFirstName.slice(1);
  const rawLastName =
    (params.lastName || '').trim() ||
    (emailParts.length > 1 ? emailParts.slice(1).join(' ') : '').replace(
      /[^a-zA-ZÀ-ÿ\s-]/g,
      ''
    );
  const formattedLastName = rawLastName
    ? rawLastName.charAt(0).toUpperCase() + rawLastName.slice(1)
    : '';

  const [upserted] = await withDbRetry(() =>
    db
      .insert(users)
      .values({
        uid: params.uid,
        schoolEmail: normalized,
        firstName: formattedFirstName,
        lastName: formattedLastName,
        schoolId: defaultSchoolId,
        role: isAdmin ? 'admin' : 'student',
        authProvider: params.authProvider ?? 'email',
        avatarUrl: params.avatarUrl ?? null,
        commuteRole: params.commuteRole ?? 'both',
        nurturingOptIn: params.nurturingOptIn ?? true,
        emailVerified: params.emailVerified ?? false,
        accountApprovalStatus: resolvedAccountStatus,
        driverApprovalStatus: resolvedDriverStatus,
        approvalReviewedAt: resolvedApprovalReviewedAt,
        approvalNote: resolvedApprovalNote,
        tokenVersion: 1,
        deletedAt: null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          schoolEmail: normalized,
          firstName: formattedFirstName,
          lastName: formattedLastName,
          schoolId: defaultSchoolId,
          emailVerified: params.emailVerified ?? false,
          accountApprovalStatus: resolvedAccountStatus,
          driverApprovalStatus: resolvedDriverStatus,
          approvalReviewedAt: resolvedApprovalReviewedAt,
          approvalNote: resolvedApprovalNote,
          tokenVersion: sql`${users.tokenVersion} + 1`,
          deletedAt: null,
          updatedAt: new Date(),
        },
      })
      .returning()
  );

  const schoolName = await loadSchoolName(upserted.schoolId);
  return mapUserRowToAuthenticated(upserted, schoolName, adminEmails);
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

  // Strictly enforce HMAC-signed CSSDA session tokens (no third-party Google/Apple OAuth)
  if (!token.startsWith('rm_')) {
    return null;
  }

  const verified = verifyAppToken(token);
  if (!verified || !isAcceptedMemberEmail(verified.email)) {
    return null;
  }

  try {
    const user = await getActiveDbUserByUid(verified.uid, verified.ver);
    if (!user || !isAcceptedMemberEmail(user.schoolEmail)) {
      return null;
    }
    return user;
  } catch (err) {
    logger.error('Failed to resolve app session user', { error: err });
    return null;
  }
}
