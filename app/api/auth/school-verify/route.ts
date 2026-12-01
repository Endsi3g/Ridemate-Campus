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
import { ensureSeedData } from '../../../../src/db/repository.ts';
import {
  isAuthorizedSchoolEmail,
  isValidEmailAddress,
  normalizeEmail,
} from '../../../../lib/ridemate-rules.ts';
import { apiError, getRequestId, parseJsonBody } from '../../../../src/lib/api-utils.ts';
import { isPilotLoginAllowed } from '../../../../src/lib/env.ts';
import { sendTransactionalEmail } from '../../../../src/lib/mailer.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const MAX_OTP_ATTEMPTS = 5;

const SchoolVerifySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('pilot') }),
  z.object({
    action: z.literal('request'),
    email: z.string().min(3).max(160),
    firstName: z.string().max(60).optional(),
    schoolId: z.number().int().positive().nullable().optional(),
    commuteRole: z.enum(['driver', 'passenger', 'both']).optional(),
    nurturingOptIn: z.boolean().optional(),
    locale: z.enum(['fr', 'en']).optional(),
  }),
  z.object({
    action: z.literal('confirm'),
    email: z.string().min(3).max(160),
    code: z.string().min(4).max(12),
  }),
  z.object({
    action: z.literal('verify'),
    email: z.string().min(3).max(160),
    code: z.string().min(4).max(12),
  }),
]);

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    await ensureSeedData();
    const parsed = await parseJsonBody(req, SchoolVerifySchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (body.action === 'pilot') {
      if (!isPilotLoginAllowed()) {
        return apiError('pilot_login_disabled', 403, {
          message: 'Pilot login is disabled in production.',
          requestId,
        });
      }
      const pilotEmail = 'alex.roy@umontreal.ca';
      const pilotUid = 'pilot-student-alex';
      const allSchools = await db.select().from(schools);
      const udem = allSchools.find((s) =>
        s.name.toLowerCase().includes('montréal')
      );
      const user = await getOrCreateDbUser({
        uid: pilotUid,
        email: pilotEmail,
        firstName: 'Alex',
        schoolId: udem?.id ?? allSchools[0]?.id ?? null,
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
      const res = NextResponse.json({ token, user });
      attachSessionCookie(res, token);
      return res;
    }

    const email = normalizeEmail(body.email);
    if (!isValidEmailAddress(email)) {
      return apiError('invalid_email', 400, { requestId });
    }

    // Only trust seeded/verified school domains — never user-unverified domains
    const allSchools = await db.select().from(schools);
    const verifiedDomains = allSchools
      .filter((s) => s.verifiedByGoogle || s.id <= 24)
      .flatMap((s) =>
        s.emailDomains
          .split(',')
          .map((d) => d.trim().toLowerCase())
          .filter(Boolean)
      );
    const domainCheck = isAuthorizedSchoolEmail(email, [
      ...new Set([
        ...verifiedDomains,
        'umontreal.ca',
        'polymtl.ca',
        'hec.ca',
        'concordia.ca',
        'mcgill.ca',
        'uqam.ca',
        'ulaval.ca',
        'etsmtl.net',
        'usherbrooke.ca',
        'cegepsl.qc.ca',
      ]),
    ]);

    const uid = `school_${email}`;

    if (body.action === 'request') {
      const existingByUid = await db
        .select()
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);

      const code = generateSecureOtpCode();
      const hashedCode = hashOtpCode(uid, code);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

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
          emailVerified: false, // Must remain false until OTP is confirmed!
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
        process.env.NODE_ENV !== 'production' && !mailResult.delivered;

      return NextResponse.json({
        ok: true,
        codeSent: true,
        isCampusDomain: domainCheck.valid,
        ...(exposePreview ? { previewCode: code } : {}),
      });
    }

    // action === 'confirm' | 'verify' (compatible with legacy & modern clients)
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

    const res = NextResponse.json({ token, user: verifiedUser });
    attachSessionCookie(res, token);
    return res;
  } catch (error) {
    logger.error('POST /api/auth/school-verify error', { requestId, error });
    return apiError('verification_service_error', 500, {
      message: 'Verification service error.',
      requestId,
    });
  }
}
