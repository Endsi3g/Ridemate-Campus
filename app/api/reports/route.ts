import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import { messages, offers, reports, users } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import { listReportsForAdmin } from '../../../src/db/repository.ts';
import {
  formatSafetyCaseReference,
  type ReportTargetType,
} from '../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../src/lib/api-utils.ts';
import { logger } from '../../../src/lib/logger.ts';
import { notifyAdminsSafetyReportEmail } from '../../../src/lib/notifications.ts';

export const dynamic = 'force-dynamic';

const CreateReportSchema = z.object({
  targetType: z.enum(['offer', 'message', 'user']).optional().default('offer'),
  targetId: z.number().int().min(0).optional().default(0),
  reason: z.enum([
    'unsafe_behavior',
    'commercial_profit',
    'spam_or_fake',
    'harassment',
    'inaccurate_info',
    'other',
  ]),
  details: z.string().trim().max(500).optional().default(''),
});

const PatchReportSchema = z.object({
  id: z.number().int().positive(),
  status: z.enum(['reviewed', 'resolved']),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    if (authUser.role !== 'admin') {
      return apiError('forbidden', 403, { requestId });
    }

    const items = await listReportsForAdmin();
    return NextResponse.json({ reports: items });
  } catch (error) {
    logger.error('GET /api/reports error', { requestId, error });
    return apiError('reports_load_failed', 500, {
      message: 'Unable to load reports.',
      requestId,
    });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const parsed = await parseJsonBody(req, CreateReportSchema);
    if (!parsed.ok) return parsed.response;
    const { targetType, targetId, reason, details } = parsed.data;

    let targetExists = targetId === 0;
    if (targetId > 0) {
      if (targetType === 'offer') {
        const found = await db
          .select({ id: offers.id })
          .from(offers)
          .where(eq(offers.id, targetId))
          .limit(1);
        targetExists = found.length > 0;
      } else if (targetType === 'message') {
        const found = await db
          .select({ id: messages.id })
          .from(messages)
          .where(eq(messages.id, targetId))
          .limit(1);
        targetExists = found.length > 0;
      } else {
        const found = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, targetId))
          .limit(1);
        targetExists = found.length > 0;
      }
    }
    if (!targetExists) {
      return apiError('target_not_found', 404, {
        message: 'Reported target does not exist.',
        requestId,
      });
    }

    const [created] = await db
      .insert(reports)
      .values({
        authorId: authUser.id,
        targetType,
        targetId,
        reason,
        details,
        status: 'open',
      })
      .returning();

    const caseRef = formatSafetyCaseReference(
      targetType as ReportTargetType,
      created.id
    );

    await notifyAdminsSafetyReportEmail({
      caseRef,
      targetType: created.targetType,
      targetId: created.targetId,
      reason: created.reason,
      details: created.details,
      reporterFirstName: authUser.firstName,
    });

    return NextResponse.json(
      {
        caseRef,
        caseReference: caseRef,
        report: {
          id: created.id,
          targetType: created.targetType,
          targetId: created.targetId,
          reason: created.reason,
          details: created.details,
          status: created.status,
          createdAt: created.createdAt.toISOString(),
          reporterFirstName: authUser.firstName,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/reports error', { requestId, error });
    return apiError('report_create_failed', 500, {
      message: 'Unable to submit report.',
      requestId,
    });
  }
}

export async function PATCH(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    if (authUser.role !== 'admin') {
      return apiError('forbidden', 403, { requestId });
    }

    const parsed = await parseJsonBody(req, PatchReportSchema);
    if (!parsed.ok) return parsed.response;

    const [updated] = await db
      .update(reports)
      .set({ status: parsed.data.status })
      .where(eq(reports.id, parsed.data.id))
      .returning();

    if (!updated) {
      return apiError('report_not_found', 404, { requestId });
    }

    const [reporter] = await db
      .select({ firstName: users.firstName })
      .from(users)
      .where(eq(users.id, updated.authorId))
      .limit(1);

    return NextResponse.json({
      report: {
        id: updated.id,
        targetType: updated.targetType,
        targetId: updated.targetId,
        reason: updated.reason,
        details: updated.details,
        status: updated.status,
        createdAt: updated.createdAt.toISOString(),
        reporterFirstName: reporter?.firstName ?? 'Étudiant',
      },
    });
  } catch (error) {
    logger.error('PATCH /api/reports error', { requestId, error });
    return apiError('report_update_failed', 500, {
      message: 'Unable to update report.',
      requestId,
    });
  }
}
