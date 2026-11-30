import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { blocks } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const blockedId = Number(body.blockedId);
    if (!Number.isInteger(blockedId) || blockedId <= 0 || blockedId === authUser.id) {
      return NextResponse.json({ error: 'Invalid user to block' }, { status: 400 });
    }

    await db
      .insert(blocks)
      .values({
        authorId: authUser.id,
        blockedId,
      })
      .onConflictDoNothing();

    return NextResponse.json({ blocked: true, blockedId }, { status: 201 });
  } catch (error) {
    console.error('POST /api/blocks error:', error);
    return NextResponse.json(
      { error: 'Unable to block user.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const blockedId = Number(searchParams.get('blockedId'));
    if (!Number.isInteger(blockedId) || blockedId <= 0) {
      return NextResponse.json({ error: 'Invalid blockedId' }, { status: 400 });
    }

    await db
      .delete(blocks)
      .where(
        and(eq(blocks.authorId, authUser.id), eq(blocks.blockedId, blockedId))
      );

    return NextResponse.json({ unblocked: true, blockedId });
  } catch (error) {
    console.error('DELETE /api/blocks error:', error);
    return NextResponse.json(
      { error: 'Unable to unblock user.' },
      { status: 500 }
    );
  }
}
