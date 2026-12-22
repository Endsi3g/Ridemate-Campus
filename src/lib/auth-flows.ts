import { NextResponse } from 'next/server';
import { and, asc, eq, isNull, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { nurturingLeads, schools, users } from '../db/schema.ts';
import {
  attachSessionCookie,
  generateSecureOtpCode,
  getOrCreateDbUser,
  hashOtpCode,
  hashPassword,
  isValidPasswordInput,
  signAppToken,
  signPasswordResetToken,
  verifyOtpCodeHash,
  verifyPassword,
  verifyPasswordResetToken,
} from './auth-server.ts';
import { getBlockedUsersDetails } from '../db/repository.ts';
import {
  CSSDA_ALLOWED_DOMAINS,
  isAcceptedMemberEmail,
  isAuthorizedSchoolEmail,
  isValidEmailAddress,
  normalizeEmail,
} from '../../lib/ridemate-rules.ts';
import { apiError } from './api-utils.ts';
import { getAdminEmails, getPublicAppUrl, isPilotLoginAllowed } from './env.ts';
import { isEmailProviderConfigured, sendTransactionalEmail } from './mailer.ts';

const MAX_OTP_ATTEMPTS = 5;
const MAX_PASSWORD_ATTEMPTS = 8;
const PASSWORD_LOCK_MS = 15 * 60 * 1000;
const OTP_TTL_MS = 15 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 45 * 1000;

function deriveDefaultFirstName(email: string, provided?: string): string {
  const trimmed = (provided ?? '').trim();
  if (trimmed.length >= 2) return trimmed.slice(0, 60);
  const rawToken = email
    .split('@')[0]
    .split(/[._-]+/)[0]
    .replace(/[^a-zA-ZÀ-ÿ-]/g, '');
  if (rawToken.length >= 2) {
    return rawToken.charAt(0).toUpperCase() + rawToken.slice(1, 60);
  }
  return 'Membre';
}

/**
 * Authenticates the seeded CSSDA pilot student account when pilot login is enabled.
 */
export async function executePilotLogin(options: {
  requestId: string;
  role?: 'student' | 'admin';
  includeBlockedUsers?: boolean;
}): Promise<NextResponse> {
  if (!isPilotLoginAllowed()) {
    return apiError('pilot_login_disabled', 403, {
      message: 'Pilot login is disabled in production.',
      requestId: options.requestId,
    });
  }

  const allSchools = await db.select().from(schools);
  const riverains = allSchools.find((s) =>
    s.name.toLowerCase().includes('riverains')
  );
  const jbm = allSchools.find((s) =>
    s.name.toLowerCase().includes('jean-baptiste-meilleur')
  );

  const isAdminLogin = options.role === 'admin';
  if (
    isAdminLogin &&
    process.env.NODE_ENV === 'production' &&
    process.env.ALLOW_PILOT_ADMIN_LOGIN !== 'true'
  ) {
    return apiError('pilot_admin_login_disabled', 403, {
      message: 'Pilot admin login is disabled in production.',
      requestId: options.requestId,
    });
  }
  const pilotEmail = isAdminLogin
    ? 'admin@cssda.gouv.qc.ca'
    : 'alex.roy@ele.cssda.gouv.qc.ca';
  const pilotUid = isAdminLogin
    ? 'pilot-admin-moderation'
    : 'pilot-student-alex';

  const user = await getOrCreateDbUser({
    uid: pilotUid,
    email: pilotEmail,
    firstName: isAdminLogin ? 'Équipe' : 'Alex',
    lastName: isAdminLogin ? 'CSSDA' : 'Roy',
    schoolId:
      (isAdminLogin ? jbm?.id : riverains?.id) ?? allSchools[0]?.id ?? null,
    authProvider: 'pilot',
    role: isAdminLogin ? 'admin' : 'student',
    commuteRole: 'both',
    nurturingOptIn: !isAdminLogin,
    emailVerified: true,
    accountApprovalStatus: 'approved',
    driverApprovalStatus: 'approved',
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
 * Authenticates or registers a CSSDA user directly with email + password (no OTP required).
 */
export async function authenticateWithPassword(params: {
  email: string;
  password: string;
  registrationMode: 'signin' | 'signup' | 'setup_password';
  firstName?: string;
  lastName?: string;
  schoolId?: number | null;
  commuteRole?: 'driver' | 'passenger' | 'both';
  nurturingOptIn?: boolean;
  locale?: 'fr' | 'en';
  requestId: string;
  includeBlockedUsers?: boolean;
}): Promise<NextResponse> {
  if (!isValidPasswordInput(params.password)) {
    return apiError('invalid_password_format', 400, {
      message: 'Password must be between 8 and 128 characters.',
      requestId: params.requestId,
    });
  }

  const uid = `school_${params.email}`;

  if (params.registrationMode === 'signup') {
    const firstNameClean = deriveDefaultFirstName(params.email, params.firstName);

    const allSchools = await db.select().from(schools);
    const existingRows = await db
      .select()
      .from(users)
      .where(
        and(
          isNull(users.deletedAt),
          or(eq(users.uid, uid), eq(users.schoolEmail, params.email))
        )
      )
      .orderBy(asc(users.id))
      .limit(1);

    const existing = existingRows[0] ?? null;
    if (existing) {
      if (existing.passwordHash) {
        return apiError('email_already_registered', 409, {
          message: 'An account already exists for this CSSDA email.',
          requestId: params.requestId,
        });
      }
      if (
        existing.role === 'admin' ||
        getAdminEmails().includes(params.email)
      ) {
        return apiError('email_already_registered', 409, {
          message: 'Use password sign-in for administrator accounts.',
          requestId: params.requestId,
        });
      }

      const [claimed] = await db
        .update(users)
        .set({
          passwordHash: hashPassword(params.password),
          emailVerified: true,
          verificationAttempts: 0,
          verificationExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();

      const hydrated = await getOrCreateDbUser({
        uid: claimed.uid,
        email: claimed.schoolEmail,
        firstName: claimed.firstName,
        lastName: claimed.lastName,
        schoolId: claimed.schoolId,
        authProvider: 'email',
        emailVerified: true,
      });
      const token = signAppToken({
        uid: hydrated.uid,
        email: hydrated.schoolEmail,
        ver: claimed.tokenVersion,
      });
      const payload: Record<string, unknown> = { token, user: hydrated };
      if (params.includeBlockedUsers) {
        payload.blockedUsers = await getBlockedUsersDetails(hydrated.id);
      }
      const res = NextResponse.json(payload, { status: 201 });
      attachSessionCookie(res, token);
      return res;
    }

    const requestedSchoolId =
      params.schoolId && allSchools.some((s) => s.id === params.schoolId)
        ? params.schoolId
        : allSchools[0]?.id ?? null;
    const commuteRole = params.commuteRole ?? 'both';
    const nurturingOptIn = params.nurturingOptIn ?? true;
    const locale = params.locale ?? 'fr';
    const isAdmin = getAdminEmails().includes(params.email);

    const createdUser = await getOrCreateDbUser({
      uid,
      email: params.email,
      firstName: firstNameClean,
      lastName: params.lastName?.trim() || '',
      schoolId: requestedSchoolId,
      authProvider: 'email',
      role: isAdmin ? 'admin' : 'student',
      commuteRole,
      nurturingOptIn,
      emailVerified: true,
      accountApprovalStatus: isAdmin ? 'approved' : 'pending',
      driverApprovalStatus: isAdmin
        ? 'approved'
        : commuteRole === 'passenger'
          ? 'none'
          : 'pending',
    });

    await db
      .update(users)
      .set({
        passwordHash: hashPassword(params.password),
        emailVerified: true,
        verificationAttempts: 0,
        verificationExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, createdUser.id));

    if (nurturingOptIn) {
      const matchedSchool = allSchools.find((s) => s.id === requestedSchoolId);
      await db
        .insert(nurturingLeads)
        .values({
          email: params.email,
          firstName: firstNameClean,
          schoolName: matchedSchool?.name ?? 'Campus',
          commuteRole,
          locale,
          sequenceStep: 1,
        })
        .onConflictDoNothing();
    }

    const token = signAppToken({
      uid: createdUser.uid,
      email: createdUser.schoolEmail,
      ver: 1,
    });
    const payload: Record<string, unknown> = { token, user: createdUser };
    if (params.includeBlockedUsers) {
      payload.blockedUsers = [];
    }
    const res = NextResponse.json(payload, { status: 201 });
    attachSessionCookie(res, token);
    return res;
  }

  // Sign in or first-time password setup for legacy pre-password accounts
  const txResult = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(users)
      .where(
        and(
          isNull(users.deletedAt),
          or(eq(users.uid, uid), eq(users.schoolEmail, params.email))
        )
      )
      .orderBy(asc(users.id))
      .for('update')
      .limit(1);

    if (rows.length === 0) {
      return { ok: false as const, kind: 'invalid_credentials' as const };
    }
    const row = rows[0];

    if (
      row.verificationAttempts >= MAX_PASSWORD_ATTEMPTS &&
      row.verificationExpiresAt &&
      row.verificationExpiresAt.getTime() > Date.now()
    ) {
      return { ok: false as const, kind: 'too_many_attempts' as const };
    }

    if (!row.passwordHash) {
      if (params.registrationMode === 'setup_password') {
        const [updated] = await tx
          .update(users)
          .set({
            passwordHash: hashPassword(params.password),
            emailVerified: true,
            verificationAttempts: 0,
            verificationExpiresAt: null,
            updatedAt: new Date(),
          })
          .where(eq(users.id, row.id))
          .returning();
        return { ok: true as const, updated };
      }
      return { ok: false as const, kind: 'password_setup_required' as const };
    }

    if (!verifyPassword(params.password, row.passwordHash)) {
      const nextAttempts =
        row.verificationExpiresAt && row.verificationExpiresAt.getTime() <= Date.now()
          ? 1
          : row.verificationAttempts + 1;
      await tx
        .update(users)
        .set({
          verificationAttempts: nextAttempts,
          verificationExpiresAt:
            nextAttempts >= MAX_PASSWORD_ATTEMPTS
              ? new Date(Date.now() + PASSWORD_LOCK_MS)
              : row.verificationExpiresAt,
          updatedAt: new Date(),
        })
        .where(eq(users.id, row.id));
      return { ok: false as const, kind: 'invalid_credentials' as const };
    }

    const [updated] = await tx
      .update(users)
      .set({
        emailVerified: true,
        verificationAttempts: 0,
        verificationExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, row.id))
      .returning();

    return { ok: true as const, updated };
  });

  if (!txResult.ok) {
    if (txResult.kind === 'too_many_attempts') {
      return apiError('too_many_attempts', 429, {
        message: 'Too many failed sign-in attempts. Please wait 15 minutes.',
        requestId: params.requestId,
      });
    }
    if (txResult.kind === 'password_setup_required') {
      return apiError('password_setup_required', 409, {
        message: 'First password setup required for this account.',
        requestId: params.requestId,
      });
    }
    return apiError('invalid_credentials', 401, {
      message: 'Invalid CSSDA email or password.',
      requestId: params.requestId,
    });
  }

  const updated = txResult.updated;
  const user = await getOrCreateDbUser({
    uid: updated.uid,
    email: updated.schoolEmail,
    firstName: updated.firstName,
    lastName: updated.lastName,
    schoolId: updated.schoolId,
    authProvider: 'email',
    emailVerified: true,
  });

  const token = signAppToken({
    uid: user.uid,
    email: user.schoolEmail,
    ver: updated.tokenVersion,
  });

  const payload: Record<string, unknown> = { token, user };
  if (params.includeBlockedUsers) {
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
  if (!isAcceptedMemberEmail(email)) {
    return {
      ok: false,
      response: apiError('cssda_domain_required', 403, {
        message:
          'Accès réservé aux membres du CSSDA (@ele.cssda.ca, @cssda.ca, @ele.cssda.gouv.qc.ca ou @cssda.gouv.qc.ca).',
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
  registrationMode?: 'signin' | 'signup';
  locale?: 'fr' | 'en';
}): Promise<NextResponse> {
  const uid = `school_${params.email}`;
  const allSchools = await db.select().from(schools);
  const existingByEmailOrUid = await db
    .select()
    .from(users)
    .where(
      and(
        isNull(users.deletedAt),
        or(eq(users.uid, uid), eq(users.schoolEmail, params.email))
      )
    )
    .orderBy(asc(users.id))
    .limit(1);

  const existingRow = existingByEmailOrUid[0] ?? null;

  if (existingRow) {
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

  const targetUid = existingRow?.uid ?? uid;
  const code = generateSecureOtpCode();
  const hashedCode = hashOtpCode(targetUid, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  if (existingRow) {
    // Security: NEVER overwrite an existing user's profile fields before OTP ownership is confirmed
    await db
      .update(users)
      .set({
        verificationCode: hashedCode,
        verificationExpiresAt: expiresAt,
        verificationAttempts: 0,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existingRow.id));
  } else {
    const firstName = deriveDefaultFirstName(params.email, params.firstName);
    const requestedSchoolId =
      params.schoolId && allSchools.some((s) => s.id === params.schoolId)
        ? params.schoolId
        : allSchools[0]?.id ?? null;
    const commuteRole = params.commuteRole ?? 'both';
    const nurturingOptIn = params.nurturingOptIn ?? true;
    const locale = params.locale ?? 'fr';

    const isAdmin = getAdminEmails().includes(params.email);

    await getOrCreateDbUser({
      uid,
      email: params.email,
      firstName,
      lastName: params.lastName,
      schoolId: requestedSchoolId,
      authProvider: 'email',
      role: isAdmin ? 'admin' : 'student',
      commuteRole,
      nurturingOptIn,
      emailVerified: false,
      accountApprovalStatus: isAdmin ? 'approved' : 'pending',
      driverApprovalStatus: isAdmin
        ? 'approved'
        : commuteRole === 'passenger'
          ? 'none'
          : 'pending',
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
  }

  const locale = params.locale ?? 'fr';
  const subject =
    locale === 'en'
      ? `RideMate CSSDA · Verification code: ${code}`
      : `RideMate CSSDA · Code de vérification : ${code}`;
  const text =
    locale === 'en'
      ? `Your 6-digit RideMate CSSDA verification code is ${code}. It expires in 15 minutes. Never share this code.`
      : `Votre code de vérification RideMate CSSDA à 6 chiffres est ${code}. Il expire dans 15 minutes. Ne partagez jamais ce code.`;
  const html =
    locale === 'en'
      ? `<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0F172A;background:#F7F8FA;"><div style="background:#FFFFFF;border:1px solid #E2E5EB;border-radius:16px;padding:24px;"><p style="margin:0 0 8px;font-size:12px;font-weight:600;color:#2563EB;text-transform:uppercase;letter-spacing:.06em;">RideMate CSSDA</p><h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;">Your sign-in verification code</h1><p style="margin:0 0 20px;font-size:14px;color:#5B6577;line-height:1.6;">Enter this 6-digit code in RideMate CSSDA to sign in. It expires in 15 minutes.</p><div style="text-align:center;background:#EEF0F4;border-radius:12px;padding:16px;font-family:monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:#0F172A;">${code}</div><p style="margin:18px 0 0;font-size:12px;color:#5B6577;">If you did not request this code, you can safely ignore this email.</p></div></div>`
      : `<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0F172A;background:#F7F8FA;"><div style="background:#FFFFFF;border:1px solid #E2E5EB;border-radius:16px;padding:24px;"><p style="margin:0 0 8px;font-size:12px;font-weight:600;color:#2563EB;text-transform:uppercase;letter-spacing:.06em;">RideMate CSSDA</p><h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;">Votre code de connexion</h1><p style="margin:0 0 20px;font-size:14px;color:#5B6577;line-height:1.6;">Saisissez ce code à 6 chiffres dans RideMate CSSDA pour vous connecter. Il expire dans 15 minutes.</p><div style="text-align:center;background:#EEF0F4;border-radius:12px;padding:16px;font-family:monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:#0F172A;">${code}</div><p style="margin:18px 0 0;font-size:12px;color:#5B6577;">Si vous n’avez pas demandé ce code, vous pouvez simplement ignorer ce courriel.</p></div></div>`;

  const mailResult = await sendTransactionalEmail({
    to: params.email,
    subject,
    text,
    html,
  });

  const allowDevPreview =
    process.env.ALLOW_DEV_OTP_PREVIEW === 'true' ||
    process.env.NODE_ENV === 'test';

  if (!mailResult.delivered && !allowDevPreview) {
    // Clear un-delivered challenge so the 45s resend cooldown does not lock retries
    await db
      .update(users)
      .set({ verificationCode: null, verificationExpiresAt: null })
      .where(eq(users.uid, uid));
    return apiError('email_delivery_unavailable', 503, {
      message:
        locale === 'en'
          ? 'Email delivery is not configured on this server yet (RESEND_API_KEY missing). Use the separate Demo account button below to explore.'
          : 'L’envoi de courriel n’est pas encore configuré sur ce serveur (clé RESEND_API_KEY manquante). Utilisez le bouton Compte démo ci-dessous pour explorer.',
    });
  }

  const exposePreview = allowDevPreview && !mailResult.delivered;

  return NextResponse.json({
    ok: true,
    codeSent: true,
    delivered: mailResult.delivered,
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
  const txVerdict = await db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(users)
      .where(
        and(
          isNull(users.deletedAt),
          or(eq(users.uid, uid), eq(users.schoolEmail, params.email))
        )
      )
      .orderBy(asc(users.id))
      .for('update')
      .limit(1);

    if (existing.length === 0) {
      return { ok: false as const, kind: 'invalid_code' as const };
    }
    const row = existing[0];

    if (row.verificationAttempts >= MAX_OTP_ATTEMPTS) {
      return { ok: false as const, kind: 'too_many_attempts' as const };
    }

    const notExpired =
      Boolean(row.verificationExpiresAt) &&
      row.verificationExpiresAt!.getTime() > Date.now();
    const matches = verifyOtpCodeHash(row.uid, code, row.verificationCode);

    if (!matches || !notExpired) {
      const nextAttempts = row.verificationAttempts + 1;
      await tx
        .update(users)
        .set({
          verificationAttempts: nextAttempts,
          ...(nextAttempts >= MAX_OTP_ATTEMPTS
            ? { verificationCode: null, verificationExpiresAt: null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, row.id));
      return { ok: false as const, kind: 'invalid_code' as const };
    }

    const [updated] = await tx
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

    if (updated.nurturingOptIn) {
      const allSchools = await tx.select().from(schools);
      const matchedSchool = allSchools.find((s) => s.id === updated.schoolId);
      await tx
        .insert(nurturingLeads)
        .values({
          email: updated.schoolEmail,
          firstName: updated.firstName,
          schoolName: matchedSchool?.name ?? 'Campus',
          commuteRole:
            (updated.commuteRole as 'passenger' | 'driver' | 'both') ?? 'both',
          locale: 'fr',
          sequenceStep: 1,
        })
        .onConflictDoNothing();
    }

    return { ok: true as const, updated };
  });

  if (!txVerdict.ok) {
    if (txVerdict.kind === 'too_many_attempts') {
      return apiError('too_many_attempts', 429, {
        message: 'Too many invalid attempts. Request a new verification code.',
        requestId: params.requestId,
      });
    }
    return apiError('invalid_code', 400, { requestId: params.requestId });
  }
  const updated = txVerdict.updated;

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

/**
 * Inspects a password reset link token or email account status (e.g. admin-cleared reset).
 */
export async function inspectPasswordReset(params: {
  email?: string;
  token?: string;
}): Promise<NextResponse> {
  const emailProviderConfigured = isEmailProviderConfigured();
  const rawToken = params.token?.trim() ?? '';

  if (rawToken) {
    const verified = verifyPasswordResetToken(rawToken);
    if (!verified) {
      return NextResponse.json({
        valid: false,
        mode: 'token',
        reason: 'invalid_reset_token',
        setupRequired: false,
        emailProviderConfigured,
      });
    }

    const [row] = await db
      .select({
        id: users.id,
        schoolEmail: users.schoolEmail,
        tokenVersion: users.tokenVersion,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(and(isNull(users.deletedAt), eq(users.uid, verified.uid)))
      .limit(1);

    if (!row || row.tokenVersion !== verified.ver) {
      return NextResponse.json({
        valid: false,
        mode: 'token',
        reason: 'invalid_reset_token',
        setupRequired: false,
        emailProviderConfigured,
      });
    }

    return NextResponse.json({
      valid: true,
      mode: 'token',
      email: row.schoolEmail,
      setupRequired: !row.passwordHash,
      emailProviderConfigured,
    });
  }

  const normalized = params.email ? normalizeEmail(params.email) : '';
  if (!normalized || !isValidEmailAddress(normalized)) {
    return NextResponse.json({
      valid: false,
      mode: 'code',
      setupRequired: false,
      emailProviderConfigured,
    });
  }

  const uid = `school_${normalized}`;
  const [row] = await db
    .select({
      schoolEmail: users.schoolEmail,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(
      and(
        isNull(users.deletedAt),
        or(eq(users.uid, uid), eq(users.schoolEmail, normalized))
      )
    )
    .orderBy(asc(users.id))
    .limit(1);

  const setupRequired = Boolean(row && !row.passwordHash);
  return NextResponse.json({
    valid: true,
    mode: setupRequired ? 'admin_reset' : 'code',
    email: row?.schoolEmail ?? normalized,
    setupRequired,
    emailProviderConfigured,
  });
}

/**
 * Initiates a self-service password reset:
 * - If an admin cleared the password (`passwordHash === null`), immediately allows setting a new password.
 * - Otherwise sends both a 6-digit verification code and a 1-click signed link.
 */
export async function requestPasswordReset(params: {
  email: string;
  locale?: 'fr' | 'en';
  requestId: string;
}): Promise<NextResponse> {
  const locale = params.locale === 'en' ? 'en' : 'fr';
  const uid = `school_${params.email}`;
  const [row] = await db
    .select()
    .from(users)
    .where(
      and(
        isNull(users.deletedAt),
        or(eq(users.uid, uid), eq(users.schoolEmail, params.email))
      )
    )
    .orderBy(asc(users.id))
    .limit(1);

  if (row && !row.passwordHash) {
    return NextResponse.json({
      ok: true,
      setupReady: true,
      codeSent: false,
      delivered: false,
    });
  }

  const allowDevPreview =
    process.env.ALLOW_DEV_OTP_PREVIEW === 'true' ||
    process.env.NODE_ENV === 'test';

  if (!isEmailProviderConfigured() && !allowDevPreview) {
    return apiError('email_delivery_unavailable', 503, {
      message:
        locale === 'en'
          ? 'Automatic email delivery is not configured on this server yet. Ask a CSSDA administrator to send you a 1-click reset link.'
          : 'L’envoi automatique de courriels n’est pas activé sur ce serveur. Demandez à un administrateur CSSDA un lien de réinitialisation en 1 clic.',
      requestId: params.requestId,
    });
  }

  if (!row) {
    // Avoid disclosing whether arbitrary accounts exist
    return NextResponse.json({
      ok: true,
      setupReady: false,
      codeSent: true,
      delivered: isEmailProviderConfigured(),
    });
  }

  if (row.verificationCode && row.verificationExpiresAt) {
    const issuedAtMs = row.verificationExpiresAt.getTime() - OTP_TTL_MS;
    const elapsedMs = Date.now() - issuedAtMs;
    if (elapsedMs >= 0 && elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000)
      );
      return NextResponse.json(
        {
          error: 'otp_cooldown_active',
          message:
            locale === 'en'
              ? `Please wait ${retryAfterSeconds}s before requesting another code.`
              : `Veuillez patienter ${retryAfterSeconds} s avant de demander un nouveau code.`,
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

  const code = generateSecureOtpCode();
  const hashedCode = hashOtpCode(row.uid, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  const resetToken = signPasswordResetToken({
    uid: row.uid,
    email: row.schoolEmail,
    ver: row.tokenVersion,
    ttlMinutes: 30,
  });
  const resetLink = `${getPublicAppUrl()}/auth/reset-password?email=${encodeURIComponent(row.schoolEmail)}&token=${encodeURIComponent(resetToken)}`;

  await db
    .update(users)
    .set({
      verificationCode: hashedCode,
      verificationExpiresAt: expiresAt,
      verificationAttempts: 0,
      updatedAt: new Date(),
    })
    .where(eq(users.id, row.id));

  const subject =
    locale === 'en'
      ? `RideMate CSSDA · Password reset (${code})`
      : `RideMate CSSDA · Réinitialisation du mot de passe (${code})`;
  const text =
    locale === 'en'
      ? [
          `Hello ${row.firstName},`,
          ``,
          `Use this 6-digit code to reset your RideMate CSSDA password (valid 15 minutes): ${code}`,
          `Or open this direct 1-click link (valid 30 minutes): ${resetLink}`,
          ``,
          `If you did not request a password reset, you can safely ignore this email.`,
        ].join('\n')
      : [
          `Bonjour ${row.firstName},`,
          ``,
          `Utilisez ce code à 6 chiffres pour réinitialiser votre mot de passe RideMate CSSDA (valide 15 minutes) : ${code}`,
          `Ou ouvrez directement ce lien sécurisé (valide 30 minutes) : ${resetLink}`,
          ``,
          `Si vous n'êtes pas à l'origine de cette demande, ignorez ce courriel.`,
        ].join('\n');

  const mailResult = await sendTransactionalEmail({
    to: row.schoolEmail,
    subject,
    text,
  });

  if (!mailResult.delivered && !allowDevPreview) {
    await db
      .update(users)
      .set({ verificationCode: null, verificationExpiresAt: null })
      .where(eq(users.id, row.id));
    return apiError('email_delivery_unavailable', 503, {
      message:
        locale === 'en'
          ? 'Email delivery is currently unavailable. Ask a CSSDA administrator for a 1-click reset link.'
          : 'L’envoi de courriel est indisponible. Demandez à un administrateur CSSDA un lien de réinitialisation en 1 clic.',
      requestId: params.requestId,
    });
  }

  const exposePreview = allowDevPreview && !mailResult.delivered;

  return NextResponse.json({
    ok: true,
    setupReady: false,
    codeSent: true,
    delivered: mailResult.delivered,
    ...(exposePreview ? { previewCode: code, previewResetLink: resetLink } : {}),
  });
}

/**
 * Completes a password reset using a signed reset token, verified 6-digit code, or admin-unlocked reset.
 */
export async function confirmPasswordReset(params: {
  email: string;
  password: string;
  code?: string;
  token?: string;
  requestId: string;
  includeBlockedUsers?: boolean;
}): Promise<NextResponse> {
  if (!isValidPasswordInput(params.password)) {
    return apiError('invalid_password_format', 400, {
      message: 'Password must be between 8 and 128 characters.',
      requestId: params.requestId,
    });
  }

  const uid = `school_${params.email}`;
  const cleanCode = params.code?.trim() ?? '';
  const cleanToken = params.token?.trim() ?? '';

  const txVerdict = await db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(users)
      .where(
        and(
          isNull(users.deletedAt),
          or(eq(users.uid, uid), eq(users.schoolEmail, params.email))
        )
      )
      .orderBy(asc(users.id))
      .for('update')
      .limit(1);

    if (existing.length === 0) {
      return {
        ok: false as const,
        kind: cleanToken ? ('invalid_reset_token' as const) : ('invalid_code' as const),
      };
    }

    const row = existing[0];

    let authorized = false;
    if (cleanToken) {
      const verifiedToken = verifyPasswordResetToken(cleanToken);
      if (
        !verifiedToken ||
        verifiedToken.uid !== row.uid ||
        verifiedToken.ver !== row.tokenVersion
      ) {
        return { ok: false as const, kind: 'invalid_reset_token' as const };
      }
      authorized = true;
    } else if (cleanCode) {
      if (row.verificationAttempts >= MAX_OTP_ATTEMPTS) {
        return { ok: false as const, kind: 'too_many_attempts' as const };
      }
      const notExpired =
        Boolean(row.verificationExpiresAt) &&
        row.verificationExpiresAt!.getTime() > Date.now();
      const matches = verifyOtpCodeHash(row.uid, cleanCode, row.verificationCode);
      if (!matches || !notExpired) {
        const nextAttempts = row.verificationAttempts + 1;
        await tx
          .update(users)
          .set({
            verificationAttempts: nextAttempts,
            ...(nextAttempts >= MAX_OTP_ATTEMPTS
              ? { verificationCode: null, verificationExpiresAt: null }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(users.id, row.id));
        return { ok: false as const, kind: 'invalid_code' as const };
      }
      authorized = true;
    } else if (!row.passwordHash) {
      authorized = true;
    }

    if (!authorized) {
      return { ok: false as const, kind: 'verification_required' as const };
    }

    const [updated] = await tx
      .update(users)
      .set({
        passwordHash: hashPassword(params.password),
        emailVerified: true,
        verificationCode: null,
        verificationExpiresAt: null,
        verificationAttempts: 0,
        tokenVersion: row.tokenVersion + 1,
        updatedAt: new Date(),
      })
      .where(eq(users.id, row.id))
      .returning();

    return { ok: true as const, updated };
  });

  if (!txVerdict.ok) {
    if (txVerdict.kind === 'too_many_attempts') {
      return apiError('too_many_attempts', 429, {
        message: 'Too many invalid attempts. Request a new reset code.',
        requestId: params.requestId,
      });
    }
    if (txVerdict.kind === 'invalid_reset_token') {
      return apiError('invalid_reset_token', 400, {
        message: 'This password reset link is invalid or expired.',
        requestId: params.requestId,
      });
    }
    if (txVerdict.kind === 'verification_required') {
      return apiError('reset_verification_required', 403, {
        message: 'Enter the verification code or use a valid reset link.',
        requestId: params.requestId,
      });
    }
    return apiError('invalid_code', 400, {
      message: 'Verification code is invalid or expired.',
      requestId: params.requestId,
    });
  }

  const updated = txVerdict.updated;
  const user = await getOrCreateDbUser({
    uid: updated.uid,
    email: updated.schoolEmail,
    firstName: updated.firstName,
    lastName: updated.lastName,
    schoolId: updated.schoolId,
    authProvider: 'email',
    emailVerified: true,
  });

  const sessionToken = signAppToken({
    uid: user.uid,
    email: user.schoolEmail,
    ver: updated.tokenVersion,
  });

  const payload: Record<string, unknown> = { ok: true, token: sessionToken, user };
  if (params.includeBlockedUsers) {
    payload.blockedUsers = await getBlockedUsersDetails(user.id);
  }
  const res = NextResponse.json(payload);
  attachSessionCookie(res, sessionToken);
  return res;
}
