import { NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { nurturingLeads, schools, users } from '../db/schema.ts';
import {
  attachSessionCookie,
  generateSecureOtpCode,
  getOrCreateDbUser,
  hashOtpCode,
  signAppToken,
  verifyOtpCodeHash,
} from './auth-server.ts';
import { getBlockedUsersDetails } from '../db/repository.ts';
import {
  CSSDA_ALLOWED_DOMAINS,
  isAuthorizedSchoolEmail,
  isCssdaEmail,
  isValidEmailAddress,
  normalizeEmail,
} from '../../lib/ridemate-rules.ts';
import { apiError } from './api-utils.ts';
import { isPilotLoginAllowed } from './env.ts';
import { sendTransactionalEmail } from './mailer.ts';

const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_MS = 15 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 45 * 1000;

/**
 * Authenticates the seeded CSSDA pilot student account when pilot login is enabled.
 */
export async function executePilotLogin(options: {
  requestId: string;
  includeBlockedUsers?: boolean;
}): Promise<NextResponse> {
  if (!isPilotLoginAllowed()) {
    return apiError('pilot_login_disabled', 403, {
      message: 'Pilot login is disabled in production.',
      requestId: options.requestId,
    });
  }

  const pilotEmail = 'alex.roy@ele.cssda.gouv.qc.ca';
  const pilotUid = 'pilot-student-alex';
  const allSchools = await db.select().from(schools);
  const riverains = allSchools.find((s) =>
    s.name.toLowerCase().includes('riverains')
  );
  const user = await getOrCreateDbUser({
    uid: pilotUid,
    email: pilotEmail,
    firstName: 'Alex',
    lastName: 'Roy',
    schoolId: riverains?.id ?? allSchools[0]?.id ?? null,
    authProvider: 'pilot',
    commuteRole: 'both',
    nurturingOptIn: true,
    emailVerified: true,
  });
  const [row] = await db
    .select({ tokenVersion: users.tokenVersion })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);

  const token = signAppToken({
    uid: user.uid,
    email: user.schoolEmail,
    ver: row?.tokenVersion ?? 1,
  });

  const payload: Record<string, unknown> = { token, user };
  if (options.includeBlockedUsers) {
    payload.blockedUsers = await getBlockedUsersDetails(user.id);
  }
  const res = NextResponse.json(payload);
  attachSessionCookie(res, token);
  return res;
}

/**
 * Validates that a raw email belongs to an authorized CSSDA domain.
 */
export function validateCssdaEmailInput(
  rawEmail: string,
  requestId: string
): { ok: true; email: string; isCampusDomain: boolean } | { ok: false; response: NextResponse } {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmailAddress(email)) {
    return { ok: false, response: apiError('invalid_email', 400, { requestId }) };
  }
  if (!isCssdaEmail(email)) {
    return {
      ok: false,
      response: apiError('cssda_domain_required', 403, {
        message:
          'Accès réservé aux membres du CSSDA (@ele.cssda.gouv.qc.ca ou @cssda.gouv.qc.ca).',
        requestId,
      }),
    };
  }
  const domainCheck = isAuthorizedSchoolEmail(email, CSSDA_ALLOWED_DOMAINS);
  return { ok: true, email, isCampusDomain: domainCheck.valid };
}

/**
 * Issues a fresh 6-digit OTP challenge for a validated CSSDA address.
 */
export async function issueEmailOtpChallenge(params: {
  email: string;
  isCampusDomain: boolean;
  firstName?: string;
  lastName?: string;
  schoolId?: number | null;
  commuteRole?: 'driver' | 'passenger' | 'both';
  nurturingOptIn?: boolean;
  locale?: 'fr' | 'en';
}): Promise<NextResponse> {
  const uid = `school_${params.email}`;
  const allSchools = await db.select().from(schools);
  const existingByUid = await db
    .select()
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);

  if (existingByUid.length > 0 && !existingByUid[0].deletedAt) {
    const existingRow = existingByUid[0];
    if (existingRow.verificationCode && existingRow.verificationExpiresAt) {
      const issuedAtMs = existingRow.verificationExpiresAt.getTime() - OTP_TTL_MS;
      const elapsedMs = Date.now() - issuedAtMs;
      if (elapsedMs >= 0 && elapsedMs < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000)
        );
        return NextResponse.json(
          {
            error: 'otp_cooldown_active',
            message: `Veuillez patienter ${retryAfterSeconds} s avant de demander un nouveau code.`,
            retryAfterSeconds,
          },
          {
            status: 429,
            headers: {
              'Retry-After': String(retryAfterSeconds),
              'Cache-Control': 'no-store',
            },
          }
        );
      }
    }
  }

  const code = generateSecureOtpCode();
  const hashedCode = hashOtpCode(uid, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  if (existingByUid.length > 0 && !existingByUid[0].deletedAt) {
    // Security: NEVER overwrite an existing user's profile fields before OTP ownership is confirmed
    await db
      .update(users)
      .set({
        verificationCode: hashedCode,
        verificationExpiresAt: expiresAt,
        verificationAttempts: 0,
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid));
  } else {
    const firstName =
      (params.firstName ?? '').trim() ||
      params.email.split('@')[0].split('.')[0].replace(/[^a-zA-ZÀ-ÿ-]/g, '') ||
      'Étudiant';
    const requestedSchoolId =
      params.schoolId && allSchools.some((s) => s.id === params.schoolId)
        ? params.schoolId
        : allSchools[0]?.id ?? null;
    const commuteRole = params.commuteRole ?? 'both';
    const nurturingOptIn = params.nurturingOptIn ?? true;
    const locale = params.locale ?? 'fr';

    await getOrCreateDbUser({
      uid,
      email: params.email,
      firstName,
      lastName: params.lastName,
      schoolId: requestedSchoolId,
      authProvider: 'email',
      commuteRole,
      nurturingOptIn,
      emailVerified: false,
    });

    await db
      .update(users)
      .set({
        verificationCode: hashedCode,
        verificationExpiresAt: expiresAt,
        verificationAttempts: 0,
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid));

    if (nurturingOptIn) {
      const matchedSchool = allSchools.find((s) => s.id === requestedSchoolId);
      await db
        .insert(nurturingLeads)
        .values({
          email: params.email,
          firstName,
          schoolName: matchedSchool?.name ?? 'Campus',
          commuteRole,
          locale,
          sequenceStep: 1,
        })
        .onConflictDoNothing();
    }
  }

  const locale = params.locale ?? 'fr';
  const mailResult = await sendTransactionalEmail({
    to: params.email,
    subject:
      locale === 'en'
        ? 'Your RideMate Campus verification code'
        : 'Votre code de vérification RideMate Campus',
    text:
      locale === 'en'
        ? `Your 6-digit verification code is ${code}. It expires in 15 minutes.`
        : `Votre code de vérification à 6 chiffres est ${code}. Il expire dans 15 minutes.`,
  });

  const exposePreview =
    (process.env.NODE_ENV !== 'production' ||
      process.env.ALLOW_DEV_OTP_PREVIEW === 'true') &&
    !mailResult.delivered;

  return NextResponse.json({
    ok: true,
    codeSent: true,
    isCampusDomain: params.isCampusDomain,
    ...(exposePreview ? { previewCode: code } : {}),
  });
}

/**
 * Verifies an OTP challenge with atomic attempt counting and issues a signed session.
 */
export async function verifyEmailOtpChallenge(params: {
  email: string;
  rawCode: string;
  requestId: string;
  includeBlockedUsers?: boolean;
}): Promise<NextResponse> {
  const uid = `school_${params.email}`;
  const code = params.rawCode.trim();
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);

  if (existing.length === 0 || existing[0].deletedAt) {
    return apiError('invalid_code', 400, { requestId: params.requestId });
  }
  const row = existing[0];

  if (row.verificationAttempts >= MAX_OTP_ATTEMPTS) {
    return apiError('too_many_attempts', 429, {
      message: 'Too many invalid attempts. Request a new verification code.',
      requestId: params.requestId,
    });
  }

  const notExpired =
    Boolean(row.verificationExpiresAt) &&
    row.verificationExpiresAt!.getTime() > Date.now();
  const matches = verifyOtpCodeHash(uid, code, row.verificationCode);

  if (!matches || !notExpired) {
    const [bumped] = await db
      .update(users)
      .set({
        verificationAttempts: sql`${users.verificationAttempts} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, row.id))
      .returning({ verificationAttempts: users.verificationAttempts });

    if ((bumped?.verificationAttempts ?? row.verificationAttempts + 1) >= MAX_OTP_ATTEMPTS) {
      await db
        .update(users)
        .set({ verificationCode: null, verificationExpiresAt: null })
        .where(eq(users.id, row.id));
    }
    return apiError('invalid_code', 400, { requestId: params.requestId });
  }

  const [updated] = await db
    .update(users)
    .set({
      emailVerified: true,
      verificationCode: null,
      verificationExpiresAt: null,
      verificationAttempts: 0,
      updatedAt: new Date(),
    })
    .where(eq(users.id, row.id))
    .returning();

  const verifiedUser = await getOrCreateDbUser({
    uid: updated.uid,
    email: updated.schoolEmail,
    firstName: updated.firstName,
    lastName: updated.lastName,
    schoolId: updated.schoolId,
    authProvider: 'email',
    emailVerified: true,
  });

  const token = signAppToken({
    uid: verifiedUser.uid,
    email: verifiedUser.schoolEmail,
    ver: updated.tokenVersion,
  });

  const payload: Record<string, unknown> = { token, user: verifiedUser };
  if (params.includeBlockedUsers) {
    payload.blockedUsers = await getBlockedUsersDetails(verifiedUser.id);
  }
  const res = NextResponse.json(payload);
  attachSessionCookie(res, token);
  return res;
}
