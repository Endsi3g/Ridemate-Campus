import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { nurturingLeads, schools, users } from '../../../../src/db/schema.ts';
import {
  getOrCreateDbUser,
  signAppToken,
} from '../../../../src/lib/auth-server.ts';
import { ensureSeedData } from '../../../../src/db/repository.ts';
import {
  generateVerificationCode,
  isAuthorizedSchoolEmail,
  isValidEmailAddress,
  normalizeEmail,
} from '../../../../lib/ridemate-rules.ts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    await ensureSeedData();
    const body = await req.json();
    const action = typeof body.action === 'string' ? body.action : '';

    if (action === 'pilot') {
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
      const token = signAppToken({ uid: user.uid, email: user.schoolEmail });
      return NextResponse.json({ token, user });
    }

    const email =
      typeof body.email === 'string' ? normalizeEmail(body.email) : '';

    if (!isValidEmailAddress(email)) {
      return NextResponse.json({ error: 'invalid_email' }, { status: 400 });
    }

    const allSchools = await db.select().from(schools);
    const dynamicDomains = allSchools.flatMap((s) =>
      s.emailDomains
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean)
    );
    const domainCheck = isAuthorizedSchoolEmail(email, [
      ...new Set([
        ...dynamicDomains,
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

    if (action === 'request') {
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

      const existingByUid = await db
        .select()
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);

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
      });

      await db
        .update(users)
        .set({
          firstName: resolvedFirstName,
          schoolId,
          commuteRole,
          nurturingOptIn,
          verificationCode: code,
          verificationExpiresAt: expiresAt,
        })
        .where(eq(users.uid, uid));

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
        previewCode: code,
      });
    }

    if (action === 'confirm') {
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const existing = await db
        .select()
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);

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

      await db
        .update(users)
        .set({
          emailVerified: true,
          verificationCode: null,
          verificationExpiresAt: null,
        })
        .where(eq(users.id, row.id));

      const verifiedUser = await getOrCreateDbUser({
        uid: row.uid,
        email: row.schoolEmail,
        firstName: row.firstName,
        schoolId: row.schoolId,
        authProvider: 'email',
        emailVerified: true,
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
