import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { reports } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import { listReportsForAdmin } from '../../../src/db/repository.ts';

const ALLOWED_REASONS = new Set([
  'unsafe_behavior',
  'commercial_profit',
  'spam_or_fake',
  'harassment',
  'inaccurate_info',
  'other',
]);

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
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const targetType = body.targetType === 'message' ? 'message' : 'offer';
    const targetId = Number(body.targetId);
    const reason =
      typeof body.reason === 'string' && ALLOWED_REASONS.has(body.reason)
        ? body.reason
        : 'other';
    const details =
      typeof body.details === 'string' ? body.details.trim().slice(0, 500) : '';

    if (!Number.isInteger(targetId) || targetId <= 0) {
      return NextResponse.json({ error: 'Invalid targetId' }, { status: 400 });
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

    return NextResponse.json(
      {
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

    const [updated] = await db
      .update(reports)
      .set({ status })
      .where(eq(reports.id, reportId))
      .returning();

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
