import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../src/db/index.ts';
import { schools, users } from '../../../../../src/db/schema.ts';
import { ensureSeedData } from '../../../../../src/db/repository.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import { getAdminEmails } from '../../../../../src/lib/env.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../src/lib/logger.ts';
import { serializeAdminMemberRow } from '../../../../../src/lib/admin-members.ts';
import type {
  AccountApprovalStatus,
  DriverApprovalStatus,
} from '../../../../../components/types';

export const dynamic = 'force-dynamic';

const UpdateMemberApprovalSchema = z.object({
  accountApprovalStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
  driverApprovalStatus: z
    .enum(['none', 'pending', 'approved', 'rejected'])
    .optional(),
  approvalNote: z.string().trim().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id: rawId } = await context.params;
    const memberId = Number(rawId);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return apiError('invalid_member_id', 400, {
        message: 'Invalid member ID.',
        requestId,
      });
    }

    const parsed = await parseJsonBody(req, UpdateMemberApprovalSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const existingRows = await db
      .select()
      .from(users)
      .where(eq(users.id, memberId))
      .limit(1);

    if (existingRows.length === 0 || existingRows[0].deletedAt) {
      return apiError('member_not_found', 404, {
        message: 'Member not found.',
        requestId,
      });
    }

    const existing = existingRows[0];
    if (
      existing.id === authUser.id &&
      (body.accountApprovalStatus === 'rejected' ||
        body.driverApprovalStatus === 'rejected')
    ) {
      return apiError('cannot_modify_self', 400, {
        message: 'Vous ne pouvez pas refuser votre propre compte administrateur.',
        requestId,
      });
    }

    const nextDriverStatus =
      body.driverApprovalStatus ??
      (existing.driverApprovalStatus as DriverApprovalStatus);

    let nextAccountStatus =
      body.accountApprovalStatus ??
      (existing.accountApprovalStatus as AccountApprovalStatus);

    if (
      body.driverApprovalStatus === 'approved' &&
      body.accountApprovalStatus !== 'rejected'
    ) {
      nextAccountStatus = 'approved';
    }

    const nextCommuteRole =
      body.driverApprovalStatus === 'approved' &&
      existing.commuteRole === 'passenger'
        ? 'both'
        : existing.commuteRole;

    const now = new Date();
    const [updated] = await db
      .update(users)
      .set({
        accountApprovalStatus: nextAccountStatus,
        driverApprovalStatus: nextDriverStatus,
        commuteRole: nextCommuteRole,
        approvalReviewedAt: now,
        approvalNote:
          body.approvalNote !== undefined
            ? body.approvalNote
            : existing.approvalNote,
        updatedAt: now,
      })
      .where(eq(users.id, memberId))
      .returning();

    const matchedSchool = updated.schoolId
      ? (
          await db
            .select()
            .from(schools)
            .where(eq(schools.id, updated.schoolId))
            .limit(1)
        )[0]
      : null;

    return NextResponse.json({
      member: serializeAdminMemberRow(
        updated,
        matchedSchool,
        getAdminEmails()
      ),
    });
  } catch (error) {
    logger.error('PATCH /api/admin/members/[id] error', { requestId, error });
    return apiError('member_update_failed', 500, {
      message: 'Unable to update member approval status.',
      requestId,
    });
  }
}
