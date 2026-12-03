import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, withDbRetry } from '../../../../src/db/index.ts';
import { nurturingLeads, schools, users } from '../../../../src/db/schema.ts';
import {
  getOrCreateDbUser,
  signAppToken,
} from '../../../../src/lib/auth-server.ts';
import { ensureSeedData } from '../../../../src/db/repository.ts';
import {
  DEFAULT_ALLOWED_DOMAINS,
  generateVerificationCode,
  isAuthorizedSchoolEmail,
  isValidEmailAddress,
  normalizeEmail,
} from '../../../../lib/ridemate-rules.ts';
import {
  rateLimitExceededResponse,
  rateLimits,
} from '../../../../src/lib/rate-limiter.ts';
import { getRequestId, logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    await ensureSeedData();
    const body = await req.json();
    const action = typeof body.action === 'string' ? body.action : '';

    if (action === 'pilot') {
      const pilotEmail = 'alex.roy@ele.cssda.ca';
      const pilotUid = 'pilot-student-alex';
      const allSchools = await withDbRetry(() => db.select().from(schools));
      const defaultSchool =
        allSchools.find((s) => s.name.toLowerCase().includes('jean-baptiste')) ??
        allSchools[0];
      const user = await getOrCreateDbUser({
        uid: pilotUid,
        email: pilotEmail,
        firstName: 'Alex',
        schoolId: defaultSchool?.id ?? null,
        authProvider: 'pilot',
        commuteRole: 'both',
        nurturingOptIn: true,
        emailVerified: true,
        allowReactivateDeleted: true,
      });
      const token = signAppToken({ uid: user.uid, email: user.schoolEmail });
      return NextResponse.json({ token, user });
    }

    const email =
      typeof body.email === 'string' ? normalizeEmail(body.email) : '';

    if (!isValidEmailAddress(email)) {
      return NextResponse.json({ error: 'invalid_email' }, { status: 400 });
    }

    const domainCheck = isAuthorizedSchoolEmail(email, DEFAULT_ALLOWED_DOMAINS);
    if (!domainCheck.valid) {
      return NextResponse.json(
        {
          error: 'cssda_email_required',
          message:
            'Seules les adresses courriel de la CSSDA (@ele.cssda.ca, @ele.gouv.qc.ca) sont acceptées.',
        },
        { status: 403 }
      );
    }

    const allSchools = await withDbRetry(() => db.select().from(schools));

    const uid = `school_${email}`;

    if (action === 'request') {
      const otpLimit = rateLimits.otp(email);
      if (!otpLimit.ok) {
        logger.warn('OTP rate limit exceeded on /api/auth/school-verify', {
          requestId: getRequestId(req),
          email,
        });
        return rateLimitExceededResponse(otpLimit);
      }

      const firstName =
        typeof body.firstName === 'string' ? body.firstName.trim() : '';
      const schoolId =
        typeof body.schoolId === 'number'
          ? body.schoolId
          : allSchools[0]?.id ?? null;
      const commuteRole =
        body.commuteRole === 'driver' ||
        body.commuteRole === 'passenger' ||
        body.commuteRole === 'both'
          ? body.commuteRole
          : 'both';
      const nurturingOptIn =
        typeof body.nurturingOptIn === 'boolean' ? body.nurturingOptIn : true;
      const locale = body.locale === 'en' ? 'en' : 'fr';

      const existingByUid = await withDbRetry(() =>
        db.select().from(users).where(eq(users.uid, uid)).limit(1)
      );

      const resolvedFirstName =
        firstName ||
        existingByUid[0]?.firstName ||
        email.split('@')[0].split('.')[0].replace(/[^a-zA-ZÀ-ÿ-]/g, '') ||
        'Étudiant';

      const code = generateVerificationCode();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      await getOrCreateDbUser({
        uid,
        email,
        firstName: resolvedFirstName,
        schoolId,
        authProvider: 'email',
        commuteRole,
        nurturingOptIn,
        emailVerified: domainCheck.valid,
        allowReactivateDeleted: true,
      });

      await withDbRetry(() =>
        db
          .update(users)
          .set({
            firstName: resolvedFirstName,
            schoolId,
            commuteRole,
            nurturingOptIn,
            verificationCode: code,
            verificationExpiresAt: expiresAt,
          })
          .where(eq(users.uid, uid))
      );

      if (nurturingOptIn) {
        const matchedSchool = allSchools.find((s) => s.id === schoolId);
        await db
          .insert(nurturingLeads)
          .values({
            email,
            firstName: resolvedFirstName,
            schoolName: matchedSchool?.name ?? 'Campus',
            commuteRole,
            locale,
            sequenceStep: 1,
          })
          .onConflictDoUpdate({
            target: nurturingLeads.email,
            set: {
              firstName: resolvedFirstName,
              schoolName: matchedSchool?.name ?? 'Campus',
              commuteRole,
              locale,
            },
          });
      }

      return NextResponse.json({
        ok: true,
        codeSent: true,
        isCampusDomain: domainCheck.valid,
        ...(process.env.NODE_ENV !== 'production' ||
        process.env.ALLOW_DEV_OTP_PREVIEW === 'true'
          ? { previewCode: code }
          : {}),
      });
    }

    if (action === 'confirm' || action === 'verify') {
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const existing = await withDbRetry(() =>
        db.select().from(users).where(eq(users.uid, uid)).limit(1)
      );

      if (existing.length === 0) {
        return NextResponse.json({ error: 'invalid_code' }, { status: 400 });
      }
      const row = existing[0];
      const notExpired =
        row.verificationExpiresAt &&
        row.verificationExpiresAt.getTime() > Date.now();

      if (!row.verificationCode || row.verificationCode !== code || !notExpired) {
        return NextResponse.json({ error: 'invalid_code' }, { status: 400 });
      }

      const nextCommuteRole =
        body.commuteRole === 'driver' ||
        body.commuteRole === 'passenger' ||
        body.commuteRole === 'both'
          ? body.commuteRole
          : row.commuteRole;
      const nextSchoolId =
        typeof body.schoolId === 'number' &&
        allSchools.some((s) => s.id === body.schoolId)
          ? body.schoolId
          : row.schoolId;
      const nextNurturingOptIn =
        typeof body.nurturingOptIn === 'boolean'
          ? body.nurturingOptIn
          : row.nurturingOptIn;

      await withDbRetry(() =>
        db
          .update(users)
          .set({
            emailVerified: true,
            commuteRole: nextCommuteRole,
            schoolId: nextSchoolId,
            nurturingOptIn: nextNurturingOptIn,
            verificationCode: null,
            verificationExpiresAt: null,
          })
          .where(eq(users.id, row.id))
      );

      const verifiedUser = await getOrCreateDbUser({
        uid: row.uid,
        email: row.schoolEmail,
        firstName: row.firstName,
        schoolId: nextSchoolId,
        authProvider: 'email',
        commuteRole: nextCommuteRole as 'driver' | 'passenger' | 'both',
        nurturingOptIn: nextNurturingOptIn,
        emailVerified: true,
        allowReactivateDeleted: true,
      });

      const token = signAppToken({
        uid: verifiedUser.uid,
        email: verifiedUser.schoolEmail,
      });

      return NextResponse.json({ token, user: verifiedUser });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('POST /api/auth/school-verify error:', error);
    return NextResponse.json(
      { error: 'Verification service error.' },
      { status: 500 }
    );
  }
}
