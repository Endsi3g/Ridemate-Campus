import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getAdminAuth } from './firebase-admin.ts';
import { db, withDbRetry } from '../db/index.ts';
import { schools, users } from '../db/schema.ts';
import {
  ADMIN_EMAILS,
  isAuthorizedSchoolEmail,
  normalizeEmail,
} from '../../lib/ridemate-rules.ts';

const globalForAuth = globalThis as unknown as {
  __ridemateSessionSecret?: string;
};

export function getSigningSecret(): string {
  if (process.env.SESSION_SIGNING_SECRET) {
    return process.env.SESSION_SIGNING_SECRET;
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
  showSchoolOnProfile: boolean;
  allowDirectMessages: boolean;
  sameSchoolOnly: boolean;
  hideAvatarPublicly: boolean;
  emailVerified: boolean;
}

export function signAppToken(payload: { uid: string; email: string }): string {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(data)
    .digest('base64url');
  return `rm_${data}.${sig}`;
}

export function verifyAppToken(
  token: string
): { uid: string; email: string } | null {
  if (!token.startsWith('rm_')) return null;
  const raw = token.slice(3);
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(data)
    .digest('base64url');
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
    return { uid: parsed.uid, email: parsed.email };
  } catch {
    return null;
  }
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
  allowReactivateDeleted?: boolean;
}): Promise<AuthenticatedUser> {
  return withDbRetry(async () => {
    const normalized = normalizeEmail(params.email);
    const isAdmin = ADMIN_EMAILS.includes(normalized);
    const domainCheck = isAuthorizedSchoolEmail(normalized);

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

    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid))
      .limit(1);

    if (existing.length > 0 && existing[0].deletedAt && !params.allowReactivateDeleted) {
      throw new Error('ACCOUNT_DELETED');
    }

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

      return {
        id: userRow.id,
        uid: userRow.uid,
        schoolEmail: userRow.schoolEmail,
        firstName: userRow.firstName,
        schoolId: userRow.schoolId,
        schoolName: schoolRow?.name ?? null,
        role: userRow.role === 'admin' || isAdmin ? 'admin' : 'student',
        authProvider:
          (userRow.authProvider as AuthenticatedUser['authProvider']) || 'email',
        avatarUrl: userRow.avatarUrl ?? null,
        commuteRole:
          (userRow.commuteRole as AuthenticatedUser['commuteRole']) || 'both',
        nurturingOptIn: userRow.nurturingOptIn,
        showSchoolOnProfile: userRow.showSchoolOnProfile,
        allowDirectMessages: userRow.allowDirectMessages,
        sameSchoolOnly: userRow.sameSchoolOnly,
        hideAvatarPublicly: userRow.hideAvatarPublicly,
        emailVerified: userRow.emailVerified,
      };
    }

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
        emailVerified: params.emailVerified ?? domainCheck.valid,
        deletedAt: null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          schoolEmail: normalized,
          firstName: formattedFirstName,
          schoolId: defaultSchoolId,
          deletedAt: null,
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

    return {
      id: upserted.id,
      uid: upserted.uid,
      schoolEmail: upserted.schoolEmail,
      firstName: upserted.firstName,
      schoolId: upserted.schoolId,
      schoolName: schoolRow?.name ?? null,
      role: upserted.role === 'admin' || isAdmin ? 'admin' : 'student',
      authProvider:
        (upserted.authProvider as AuthenticatedUser['authProvider']) || 'email',
      avatarUrl: upserted.avatarUrl ?? null,
      commuteRole:
        (upserted.commuteRole as AuthenticatedUser['commuteRole']) || 'both',
      nurturingOptIn: upserted.nurturingOptIn,
      showSchoolOnProfile: upserted.showSchoolOnProfile,
      allowDirectMessages: upserted.allowDirectMessages,
      sameSchoolOnly: upserted.sameSchoolOnly,
      hideAvatarPublicly: upserted.hideAvatarPublicly,
      emailVerified: upserted.emailVerified,
    };
  });
}

export async function resolveAuthFromRequest(
  req: NextRequest
): Promise<AuthenticatedUser | null> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  // 1. Check HMAC-signed email/pilot session token
  if (token.startsWith('rm_')) {
    const verified = verifyAppToken(token);
    if (!verified) return null;
    if (!isAuthorizedSchoolEmail(verified.email).valid) return null;
    try {
      return await getOrCreateDbUser({
        uid: verified.uid,
        email: verified.email,
        allowReactivateDeleted: false,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_DELETED') {
        return null;
      }
      console.error('Failed to resolve app session user:', err);
      return null;
    }
  }

  // 2. Verify Firebase Auth ID Token (Google or Apple Sign-In) via Firebase Admin SDK
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    const email = decoded.email || '';
    const domainCheck = isAuthorizedSchoolEmail(email);
    if (!email || !domainCheck.valid) {
      return null;
    }
    const firstName = decoded.name ? decoded.name.split(' ')[0] : undefined;
    const signInProvider = decoded.firebase?.sign_in_provider ?? '';
    const authProvider: AuthenticatedUser['authProvider'] =
      signInProvider.includes('apple')
        ? 'apple'
        : signInProvider.includes('google')
          ? 'google'
          : 'email';
    return await getOrCreateDbUser({
      uid: decoded.uid,
      email,
      firstName,
      authProvider,
      avatarUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
      emailVerified: domainCheck.valid || Boolean(decoded.email_verified),
      allowReactivateDeleted: false,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ACCOUNT_DELETED') {
      return null;
    }
    console.error('Firebase token verification failed:', err);
    return null;
  }
}
