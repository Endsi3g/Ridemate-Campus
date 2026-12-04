import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbRetry } from '../../../src/db/index.ts';
import { blocks, users } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import { getBlockedUsersDetails } from '../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../src/lib/api-utils.ts';
import { logger } from '../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const CreateBlockSchema = z.object({
  blockedId: z.coerce.number().int().positive(),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const blockedUsers = await getBlockedUsersDetails(authUser.id);
    return NextResponse.json({ blockedUsers });
  } catch (error) {
    logger.error('GET /api/blocks error', { requestId, error });
    return apiError('blocks_load_failed', 500, {
      message: 'Unable to load blocked users.',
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

    const parsed = await parseJsonBody(req, CreateBlockSchema);
    if (!parsed.ok) return parsed.response;
    const { blockedId } = parsed.data;

    if (blockedId === authUser.id) {
      return apiError('invalid_user', 400, {
        message: 'Cannot block yourself.',
        requestId,
      });
    }

    const targetRows = await withDbRetry(() =>
      db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, blockedId))
        .limit(1)
    );
    if (targetRows.length === 0) {
      return apiError('user_not_found', 404, { requestId });
    }

    await withDbRetry(() =>
      db
        .insert(blocks)
        .values({
          authorId: authUser.id,
          blockedId,
        })
        .onConflictDoNothing()
    );

    return NextResponse.json({ blocked: true, blockedId }, { status: 201 });
  } catch (error) {
    logger.error('POST /api/blocks error', { requestId, error });
    return apiError('block_failed', 500, {
      message: 'Unable to block user.',
      requestId,
    });
  }
}

export async function DELETE(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const { searchParams } = new URL(req.url);
    const blockedId = Number(searchParams.get('blockedId'));
    if (!Number.isInteger(blockedId) || blockedId <= 0) {
      return apiError('invalid_blocked_id', 400, { requestId });
    }

    await withDbRetry(() =>
      db
        .delete(blocks)
        .where(
          and(eq(blocks.authorId, authUser.id), eq(blocks.blockedId, blockedId))
        )
    );

    return NextResponse.json({ unblocked: true, blockedId });
  } catch (error) {
    logger.error('DELETE /api/blocks error', { requestId, error });
    return apiError('unblock_failed', 500, {
      message: 'Unable to unblock user.',
      requestId,
    });
  }
}
