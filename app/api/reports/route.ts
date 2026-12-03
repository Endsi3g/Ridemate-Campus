import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, withDbRetry } from '../../../src/db/index.ts';
import { messages, offers, reports } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import { listReportsForAdmin } from '../../../src/db/repository.ts';
import { formatSafetyCaseReference } from '../../../lib/motion-presets.ts';
import {
  rateLimitExceededResponse,
  rateLimits,
} from '../../../src/lib/rate-limiter.ts';
import { getRequestId, logger } from '../../../src/lib/logger.ts';
import { createReportSchema, parseJsonBody } from '../../../src/lib/validate.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (authUser.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const items = await listReportsForAdmin();
    return NextResponse.json({ reports: items });
  } catch (error) {
    console.error('GET /api/reports error:', error);
    return NextResponse.json(
      { error: 'Unable to load reports.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const reportLimit = rateLimits.report(String(authUser.id));
    if (!reportLimit.ok) {
      logger.warn('Report rate limit exceeded', {
        requestId,
        userId: authUser.id,
      });
      return rateLimitExceededResponse(reportLimit);
    }

    const parsed = await parseJsonBody(req, createReportSchema);
    if (!parsed.ok) return parsed.response;
    const { targetType, targetId, reason, details } = parsed.data;

    const targetExists = await withDbRetry(async () => {
      if (targetType === 'message') {
        const rows = await db
          .select({ id: messages.id })
          .from(messages)
          .where(eq(messages.id, targetId))
          .limit(1);
        return rows.length > 0;
      }
      const rows = await db
        .select({ id: offers.id })
        .from(offers)
        .where(eq(offers.id, targetId))
        .limit(1);
      return rows.length > 0;
    });

    if (!targetExists) {
      return NextResponse.json({ error: 'Target not found' }, { status: 404 });
    }

    const [created] = await withDbRetry(() =>
      db
        .insert(reports)
        .values({
          authorId: authUser.id,
          targetType,
          targetId,
          reason,
          details,
          status: 'open',
        })
        .returning()
    );

    return NextResponse.json(
      {
        caseReference: formatSafetyCaseReference(
          targetType,
          targetId,
          created.createdAt.getTime()
        ),
        report: {
          ...created,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/reports error:', error);
    return NextResponse.json(
      { error: 'Unable to submit report.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (authUser.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const reportId = Number(body.id);
    const status =
      body.status === 'reviewed' || body.status === 'resolved'
        ? body.status
        : null;

    if (!Number.isInteger(reportId) || !status) {
      return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 });
    }

    const [updated] = await withDbRetry(() =>
      db
        .update(reports)
        .set({ status })
        .where(eq(reports.id, reportId))
        .returning()
    );

    if (!updated) {
      return NextResponse.json({ error: 'Report not found' }, { status: 404 });
    }

    return NextResponse.json({ report: updated });
  } catch (error) {
    console.error('PATCH /api/reports error:', error);
    return NextResponse.json(
      { error: 'Unable to update report.' },
      { status: 500 }
    );
  }
}
