import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import { nurturingLeads, schools, users } from '../../../../src/db/schema.ts';
import {
  attachSessionCookie,
  generateSecureOtpCode,
  getOrCreateDbUser,
  hashOtpCode,
  signAppToken,
  verifyOtpCodeHash,
} from '../../../../src/lib/auth-server.ts';
import {
  ensureSeedData,
  getBlockedUsersDetails,
} from '../../../../src/db/repository.ts';
import {
  CSSDA_ALLOWED_DOMAINS,
  isAuthorizedSchoolEmail,
  isCssdaEmail,
  isValidEmailAddress,
  normalizeEmail,
} from '../../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../../src/lib/api-utils.ts';
import { isPilotLoginAllowed } from '../../../../src/lib/env.ts';
import { sendTransactionalEmail } from '../../../../src/lib/mailer.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const MAX_OTP_ATTEMPTS = 5;

const LoginSchema = z.discriminatedUnion('provider', [
  z.object({ provider: z.literal('pilot') }),
  z.object({
    provider: z.literal('google'),
    idToken: z.string().optional(),
  }),
  z.object({
    provider: z.literal('apple'),
    idToken: z.string().optional(),
  }),
  z.object({
    provider: z.literal('email'),
    email: z.string().min(3).max(160),
    code: z.string().min(4).max(12).optional(),
    firstName: z.string().max(60).optional(),
    schoolId: z.number().int().positive().nullable().optional(),
    commuteRole: z.enum(['driver', 'passenger', 'both']).optional(),
    nurturingOptIn: z.boolean().optional(),
    locale: z.enum(['fr', 'en']).optional(),
  }),
]);

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    await ensureSeedData();
    const parsed = await parseJsonBody(req, LoginSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (body.provider === 'google' || body.provider === 'apple') {
      return apiError('oauth_provider_disabled', 403, {
        message:
          'Accès réservé aux membres du CSSDA via courriel scolaire (@cssda.gouv.qc.ca ou @ele.cssda.gouv.qc.ca).',
        requestId,
      });
    }

    if (body.provider === 'pilot') {
      if (!isPilotLoginAllowed()) {
        return apiError('pilot_login_disabled', 403, {
          message: 'Pilot login is disabled in production.',
          requestId,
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
      const blockedUsers = await getBlockedUsersDetails(user.id);
      const res = NextResponse.json({ token, user, blockedUsers });
      attachSessionCookie(res, token);
      return res;
    }

    // provider === 'email'
    const email = normalizeEmail(body.email);
    if (!isValidEmailAddress(email)) {
      return apiError('invalid_email', 400, { requestId });
    }
    if (!isCssdaEmail(email)) {
      return apiError('cssda_domain_required', 403, {
        message:
          'Accès réservé aux membres du CSSDA (@ele.cssda.gouv.qc.ca ou @cssda.gouv.qc.ca).',
        requestId,
      });
    }

    const uid = `school_${email}`;
    const allSchools = await db.select().from(schools);
    const domainCheck = isAuthorizedSchoolEmail(email, CSSDA_ALLOWED_DOMAINS);

    if (!body.code) {
      const existingByUid = await db
        .select()
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);

      const code = generateSecureOtpCode();
      const hashedCode = hashOtpCode(uid, code);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      if (existingByUid.length > 0 && !existingByUid[0].deletedAt) {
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
          (body.firstName ?? '').trim() ||
          email.split('@')[0].split('.')[0].replace(/[^a-zA-ZÀ-ÿ-]/g, '') ||
          'Étudiant';
        const requestedSchoolId =
          body.schoolId && allSchools.some((s) => s.id === body.schoolId)
            ? body.schoolId
            : allSchools[0]?.id ?? null;
        const commuteRole = body.commuteRole ?? 'both';
        const nurturingOptIn = body.nurturingOptIn ?? true;
        const locale = body.locale ?? 'fr';

        await getOrCreateDbUser({
          uid,
          email,
          firstName,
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
          const matchedSchool = allSchools.find(
            (s) => s.id === requestedSchoolId
          );
          await db
            .insert(nurturingLeads)
            .values({
              email,
              firstName,
              schoolName: matchedSchool?.name ?? 'Campus',
              commuteRole,
              locale,
              sequenceStep: 1,
            })
            .onConflictDoNothing();
        }
      }

      const locale = body.locale ?? 'fr';
      const mailResult = await sendTransactionalEmail({
        to: email,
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
        isCampusDomain: domainCheck.valid,
        ...(exposePreview ? { previewCode: code } : {}),
      });
    }

    // Step 2: confirm OTP code
    const code = body.code.trim();
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length === 0 || existing[0].deletedAt) {
      return apiError('invalid_code', 400, { requestId });
    }
    const row = existing[0];

    if (row.verificationAttempts >= MAX_OTP_ATTEMPTS) {
      return apiError('too_many_attempts', 429, {
        message: 'Too many invalid attempts. Request a new verification code.',
        requestId,
      });
    }

    const notExpired =
      Boolean(row.verificationExpiresAt) &&
      row.verificationExpiresAt!.getTime() > Date.now();
    const matches = verifyOtpCodeHash(uid, code, row.verificationCode);

    if (!matches || !notExpired) {
      await db
        .update(users)
        .set({
          verificationAttempts: row.verificationAttempts + 1,
          ...(row.verificationAttempts + 1 >= MAX_OTP_ATTEMPTS
            ? { verificationCode: null, verificationExpiresAt: null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, row.id));
      return apiError('invalid_code', 400, { requestId });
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
      schoolId: updated.schoolId,
      authProvider: 'email',
      emailVerified: true,
    });

    const token = signAppToken({
      uid: verifiedUser.uid,
      email: verifiedUser.schoolEmail,
      ver: updated.tokenVersion,
    });

    const blockedUsers = await getBlockedUsersDetails(verifiedUser.id);
    const res = NextResponse.json({ token, user: verifiedUser, blockedUsers });
    attachSessionCookie(res, token);
    return res;
  } catch (error) {
    logger.error('POST /api/auth/login error', { requestId, error });
    return apiError('login_failed', 500, {
      message: 'Authentication service error.',
      requestId,
    });
  }
}
