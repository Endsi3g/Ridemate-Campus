import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../src/db/index.ts';
import { offers, schools, users } from '../../../../../src/db/schema.ts';
import { ensureSeedData } from '../../../../../src/db/repository.ts';
import {
  resolveAuthFromRequest,
  signPasswordResetToken,
} from '../../../../../src/lib/auth-server.ts';
import { getAdminEmails, getPublicAppUrl } from '../../../../../src/lib/env.ts';
import {
  isEmailProviderConfigured,
  sendTransactionalEmail,
} from '../../../../../src/lib/mailer.ts';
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
  role: z.enum(['student', 'admin']).optional(),
  resetPassword: z.boolean().optional(),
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
        body.driverApprovalStatus === 'rejected' ||
        body.role === 'student')
    ) {
      return apiError('cannot_modify_self', 400, {
        message: 'Vous ne pouvez pas refuser ou rétrograder votre propre compte administrateur.',
        requestId,
      });
    }

    const nextRole = body.role ?? existing.role;
    const promotingAdmin = body.role === 'admin';

    const nextDriverStatus = promotingAdmin
      ? 'approved'
      : (body.driverApprovalStatus ??
        (existing.driverApprovalStatus as DriverApprovalStatus));

    let nextAccountStatus = promotingAdmin
      ? 'approved'
      : (body.accountApprovalStatus ??
        (existing.accountApprovalStatus as AccountApprovalStatus));

    if (
      body.driverApprovalStatus === 'approved' &&
      body.accountApprovalStatus !== 'rejected'
    ) {
      nextAccountStatus = 'approved';
    }

    const nextCommuteRole =
      promotingAdmin ||
      (body.driverApprovalStatus === 'approved' &&
        existing.commuteRole === 'passenger')
        ? 'both'
        : existing.commuteRole;

    const now = new Date();
    const [updated] = await db
      .update(users)
      .set({
        role: nextRole,
        accountApprovalStatus: nextAccountStatus,
        driverApprovalStatus: nextDriverStatus,
        commuteRole: nextCommuteRole,
        ...(body.resetPassword
          ? {
              passwordHash: null,
              verificationAttempts: 0,
              verificationExpiresAt: null,
              tokenVersion: existing.tokenVersion + 1,
            }
          : {}),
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

    let resetLink: string | undefined;
    let emailDelivered: boolean | undefined;

    if (body.resetPassword) {
      const resetToken = signPasswordResetToken({
        uid: updated.uid,
        email: updated.schoolEmail,
        ver: updated.tokenVersion,
        ttlMinutes: 24 * 60,
      });
      resetLink = `${getPublicAppUrl()}/auth/reset-password?email=${encodeURIComponent(updated.schoolEmail)}&token=${encodeURIComponent(resetToken)}`;

      if (isEmailProviderConfigured()) {
        const mailResult = await sendTransactionalEmail({
          to: updated.schoolEmail,
          subject: 'RideMate CSSDA · Réinitialisation de votre mot de passe',
          text: [
            `Bonjour ${updated.firstName},`,
            ``,
            `Un administrateur RideMate CSSDA a réinitialisé l'accès à votre mot de passe.`,
            `Ouvrez ce lien sécurisé (valide 24 heures) pour choisir un nouveau mot de passe :`,
            resetLink,
          ].join('\n'),
        });
        emailDelivered = mailResult.delivered;
      } else {
        emailDelivered = false;
      }
    }

    return NextResponse.json({
      member: serializeAdminMemberRow(
        updated,
        matchedSchool,
        getAdminEmails()
      ),
      ...(resetLink ? { resetLink, emailDelivered } : {}),
    });
  } catch (error) {
    logger.error('PATCH /api/admin/members/[id] error', { requestId, error });
    return apiError('member_update_failed', 500, {
      message: 'Unable to update member approval status.',
      requestId,
    });
  }
}

export async function DELETE(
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
    if (existing.id === authUser.id) {
      return apiError('cannot_modify_self', 400, {
        message: 'Vous ne pouvez pas retirer votre propre compte administrateur.',
        requestId,
      });
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          deletedAt: now,
          tokenVersion: existing.tokenVersion + 1,
          updatedAt: now,
        })
        .where(eq(users.id, memberId));

      await tx
        .update(offers)
        .set({ status: 'deleted', updatedAt: now })
        .where(and(eq(offers.authorId, memberId), eq(offers.status, 'open')));
    });

    return NextResponse.json({ deleted: true, id: memberId });
  } catch (error) {
    logger.error('DELETE /api/admin/members/[id] error', { requestId, error });
    return apiError('member_delete_failed', 500, {
      message: 'Unable to remove member.',
      requestId,
    });
  }
}
