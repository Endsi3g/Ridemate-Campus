import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, withDbRetry } from '../../../../src/db/index.ts';
import { nurturingLeads, schools, users } from '../../../../src/db/schema.ts';
import { getAdminAuth } from '../../../../src/lib/firebase-admin.ts';
import {
  getOrCreateDbUser,
  signAppToken,
} from '../../../../src/lib/auth-server.ts';
import {
  ensureSeedData,
  getBlockedUsersDetails,
} from '../../../../src/db/repository.ts';
import {
  DEFAULT_ALLOWED_DOMAINS,
  generateVerificationCode,
  isAuthorizedSchoolEmail,
  isValidEmailAddress,
  normalizeEmail,
} from '../../../../lib/ridemate-rules.ts';
import {
  getClientIp,
  rateLimitExceededResponse,
  rateLimits,
} from '../../../../src/lib/rate-limiter.ts';
import { getRequestId, logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

function shouldExposeOtpPreview(): boolean {
  return (
    process.env.NODE_ENV !== 'production' ||
    process.env.ALLOW_DEV_OTP_PREVIEW === 'true'
  );
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const loginLimit = rateLimits.login(getClientIp(req));
    if (!loginLimit.ok) {
      logger.warn('Rate limit exceeded on /api/auth/login', { requestId });
      return rateLimitExceededResponse(loginLimit);
    }

    await ensureSeedData();
    const body = await req.json();

    const provider =
      typeof body?.provider === 'string'
        ? body.provider
        : typeof body?.action === 'string' && body.action === 'pilot'
          ? 'pilot'
          : typeof body?.idToken === 'string'
            ? 'google'
            : 'email';

    if (provider === 'pilot') {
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
      const blockedUsers = await getBlockedUsersDetails(user.id);
      return NextResponse.json({ token, user, blockedUsers });
    }

    if (provider === 'google' || provider === 'apple') {
      const idToken =
        typeof body?.idToken === 'string' ? body.idToken.trim() : '';
      if (!idToken) {
        return NextResponse.json(
          { error: 'idToken is required for OAuth login.' },
          { status: 400 }
        );
      }

      let decoded;
      try {
        decoded = await getAdminAuth().verifyIdToken(idToken);
      } catch (err) {
        console.error('Firebase token verification failed in /api/auth/login:', err);
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }

      const email = decoded.email || '';
      const firstName = decoded.name ? decoded.name.split(' ')[0] : undefined;
      const domainCheck = isAuthorizedSchoolEmail(email, DEFAULT_ALLOWED_DOMAINS);
      if (!email || !domainCheck.valid) {
        return NextResponse.json(
          {
            error: 'cssda_email_required',
            message:
              'Seules les adresses courriel de la CSSDA (@ele.cssda.ca, @ele.gouv.qc.ca) sont acceptées.',
          },
          { status: 403 }
        );
      }
      const signInProvider = decoded.firebase?.sign_in_provider ?? provider;
      const authProvider = signInProvider.includes('apple') ? 'apple' : 'google';

      const user = await getOrCreateDbUser({
        uid: decoded.uid,
        email,
        firstName,
        authProvider,
        avatarUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
        emailVerified: domainCheck.valid || Boolean(decoded.email_verified),
        allowReactivateDeleted: true,
      });
      const blockedUsers = await getBlockedUsersDetails(user.id);
      return NextResponse.json({ token: idToken, user, blockedUsers });
    }

    if (provider !== 'email') {
      return NextResponse.json({ error: 'Invalid provider' }, { status: 400 });
    }

    const email =
      typeof body?.email === 'string' ? normalizeEmail(body.email) : '';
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

    const uid = `school_${email}`;
    const code = typeof body?.code === 'string' ? body.code.trim() : '';

    if (!code) {
      const otpLimit = rateLimits.otp(email);
      if (!otpLimit.ok) {
        logger.warn('OTP rate limit exceeded', { requestId, email });
        return rateLimitExceededResponse(otpLimit);
      }
    }

    if (code) {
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

      await withDbRetry(() =>
        db
          .update(users)
          .set({
            emailVerified: true,
            verificationCode: null,
            verificationExpiresAt: null,
          })
          .where(eq(users.id, row.id))
      );

      const user = await getOrCreateDbUser({
        uid: row.uid,
        email: row.schoolEmail,
        firstName: row.firstName,
        schoolId: row.schoolId,
        authProvider: 'email',
        emailVerified: true,
        allowReactivateDeleted: true,
      });
      const token = signAppToken({ uid: user.uid, email: user.schoolEmail });
      const blockedUsers = await getBlockedUsersDetails(user.id);
      return NextResponse.json({ token, user, blockedUsers });
    }

    const allSchools = await withDbRetry(() => db.select().from(schools));

    const firstName =
      typeof body?.firstName === 'string' ? body.firstName.trim() : '';
    const schoolId =
      typeof body?.schoolId === 'number'
        ? body.schoolId
        : allSchools[0]?.id ?? null;
    const commuteRole =
      body?.commuteRole === 'driver' ||
      body?.commuteRole === 'passenger' ||
      body?.commuteRole === 'both'
        ? body.commuteRole
        : 'both';
    const nurturingOptIn =
      typeof body?.nurturingOptIn === 'boolean' ? body.nurturingOptIn : true;
    const locale = body?.locale === 'en' ? 'en' : 'fr';

    const existingByUid = await withDbRetry(() =>
      db.select().from(users).where(eq(users.uid, uid)).limit(1)
    );

    const resolvedFirstName =
      firstName ||
      existingByUid[0]?.firstName ||
      email.split('@')[0].split('.')[0].replace(/[^a-zA-ZÀ-ÿ-]/g, '') ||
      'Étudiant';

    const generatedCode = generateVerificationCode();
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
          verificationCode: generatedCode,
          verificationExpiresAt: expiresAt,
        })
        .where(eq(users.uid, uid))
    );

    if (nurturingOptIn) {
      const matchedSchool = allSchools.find((s) => s.id === schoolId);
      await withDbRetry(() =>
        db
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
          })
      );
    }

    return NextResponse.json({
      ok: true,
      codeSent: true,
      isCampusDomain: domainCheck.valid,
      ...(shouldExposeOtpPreview() ? { previewCode: generatedCode } : {}),
    });
  } catch (error) {
    console.error('POST /api/auth/login error:', error);
    return NextResponse.json(
      { error: 'Authentication service error.' },
      { status: 500 }
    );
  }
}
