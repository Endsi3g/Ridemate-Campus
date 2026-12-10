import { NextRequest, NextResponse } from 'next/server';
import { desc, eq, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import { schools, users } from '../../../../src/db/schema.ts';
import { ensureSeedData } from '../../../../src/db/repository.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import { getAdminEmails } from '../../../../src/lib/env.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';
import {
  isCssdaEmail,
  isValidEmailAddress,
  normalizeEmail,
} from '../../../../lib/ridemate-rules.ts';
import { serializeAdminMemberRow } from '../../../../src/lib/admin-members.ts';
import type {
  DriverApprovalStatus,
} from '../../../../components/types';

export const dynamic = 'force-dynamic';

const PreauthorizeMemberSchema = z.object({
  email: z.string().trim().min(3).max(160),
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().max(60).optional().default(''),
  schoolId: z.number().int().positive().nullable().optional(),
  commuteRole: z.enum(['passenger', 'driver', 'both']).default('passenger'),
  approvalNote: z.string().trim().max(300).optional().default(''),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    await ensureSeedData();
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    if (authUser.role !== 'admin') {
      return apiError('forbidden', 403, { requestId });
    }

    const adminEmails = getAdminEmails();
    const rows = await db
      .select({ user: users, school: schools })
      .from(users)
      .leftJoin(schools, eq(users.schoolId, schools.id))
      .where(isNull(users.deletedAt))
      .orderBy(desc(users.createdAt));

    const members = rows.map(({ user, school }) =>
      serializeAdminMemberRow(user, school, adminEmails)
    );

    members.sort((a, b) => {
      const aPending =
        a.accountApprovalStatus === 'pending' ||
        a.driverApprovalStatus === 'pending';
      const bPending =
        b.accountApprovalStatus === 'pending' ||
        b.driverApprovalStatus === 'pending';
      if (aPending !== bPending) return aPending ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return NextResponse.json({ members });
  } catch (error) {
    logger.error('GET /api/admin/members error', { requestId, error });
    return apiError('members_load_failed', 500, {
      message: 'Unable to load CSSDA members.',
      requestId,
    });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    await ensureSeedData();
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    if (authUser.role !== 'admin') {
      return apiError('forbidden', 403, { requestId });
    }

    const parsed = await parseJsonBody(req, PreauthorizeMemberSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const normalizedEmail = normalizeEmail(body.email);
    if (!isValidEmailAddress(normalizedEmail)) {
      return apiError('invalid_email', 400, {
        message: 'Invalid email address.',
        requestId,
      });
    }
    if (!isCssdaEmail(normalizedEmail)) {
      return apiError('cssda_domain_required', 403, {
        message:
          'Seuls les courriels @ele.cssda.ca, @cssda.ca, @ele.cssda.gouv.qc.ca et @cssda.gouv.qc.ca sont autorisés.',
        requestId,
      });
    }

    const allSchools = await db.select().from(schools);
    let resolvedSchoolId: number | null = allSchools[0]?.id ?? null;
    if (body.schoolId && allSchools.some((s) => s.id === body.schoolId)) {
      resolvedSchoolId = body.schoolId;
    }

    const uid = `school_${normalizedEmail}`;
    const existingRows = await db
      .select()
      .from(users)
      .where(
        or(eq(users.uid, uid), eq(users.schoolEmail, normalizedEmail))
      )
      .limit(1);

    const adminEmails = getAdminEmails();
    const now = new Date();
    const activeExisting =
      existingRows.length > 0 && !existingRows[0].deletedAt
        ? existingRows[0]
        : null;

    if (activeExisting) {
      const nextDriverStatus: DriverApprovalStatus =
        body.commuteRole === 'passenger'
          ? ((activeExisting.driverApprovalStatus as DriverApprovalStatus) ||
            'none')
          : 'approved';

      const [updated] = await db
        .update(users)
        .set({
          firstName: body.firstName || activeExisting.firstName,
          lastName: body.lastName || activeExisting.lastName,
          schoolId: body.schoolId ? resolvedSchoolId : activeExisting.schoolId,
          commuteRole: body.commuteRole,
          accountApprovalStatus: 'approved',
          driverApprovalStatus: nextDriverStatus,
          approvalReviewedAt: now,
          approvalNote: body.approvalNote || activeExisting.approvalNote,
          updatedAt: now,
        })
        .where(eq(users.id, activeExisting.id))
        .returning();

      const matchedSchool = allSchools.find((s) => s.id === updated.schoolId);
      return NextResponse.json({
        member: serializeAdminMemberRow(updated, matchedSchool, adminEmails),
        created: false,
      });
    }

    const nextDriverStatus: DriverApprovalStatus =
      body.commuteRole === 'passenger' ? 'none' : 'approved';
    const isAdmin = adminEmails.includes(normalizedEmail);

    const [created] = await db
      .insert(users)
      .values({
        uid,
        schoolEmail: normalizedEmail,
        firstName: body.firstName,
        lastName: body.lastName,
        schoolId: resolvedSchoolId,
        role: isAdmin ? 'admin' : 'student',
        authProvider: 'email',
        commuteRole: body.commuteRole,
        nurturingOptIn: true,
        emailVerified: false,
        accountApprovalStatus: 'approved',
        driverApprovalStatus: isAdmin ? 'approved' : nextDriverStatus,
        approvalReviewedAt: now,
        approvalNote: body.approvalNote,
        tokenVersion: 1,
        deletedAt: null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          schoolEmail: normalizedEmail,
          firstName: body.firstName,
          lastName: body.lastName,
          schoolId: resolvedSchoolId,
          commuteRole: body.commuteRole,
          accountApprovalStatus: 'approved',
          driverApprovalStatus: isAdmin ? 'approved' : nextDriverStatus,
          approvalReviewedAt: now,
          approvalNote: body.approvalNote,
          deletedAt: null,
          updatedAt: now,
        },
      })
      .returning();

    const matchedSchool = allSchools.find((s) => s.id === created.schoolId);
    return NextResponse.json(
      {
        member: serializeAdminMemberRow(created, matchedSchool, adminEmails),
        created: true,
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/admin/members error', { requestId, error });
    return apiError('member_preauthorize_failed', 500, {
      message: 'Unable to authorize CSSDA member.',
      requestId,
    });
  }
}
