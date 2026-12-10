import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import { conversations, offers } from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parsePositiveIntId,
} from '../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../src/lib/logger.ts';
import {
  getNeonRealtimeUrl,
  isNeonRealtimeConfigured,
  sealConversationMessagesQuery,
} from '../../../../../src/lib/neon-realtime.ts';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const { id } = await context.params;
    const conversationId = parsePositiveIntId(id);
    if (!conversationId) {
      return apiError('invalid_conversation_id', 400, { requestId });
    }

    const convRows = await db
      .select({
        initiatorId: conversations.initiatorId,
        offerAuthorId: offers.authorId,
      })
      .from(conversations)
      .innerJoin(offers, eq(conversations.offerId, offers.id))
      .where(eq(conversations.id, conversationId))
      .limit(1);

    if (convRows.length === 0) {
      return apiError('not_found', 404, { requestId });
    }

    const { initiatorId, offerAuthorId } = convRows[0];
    if (initiatorId !== authUser.id && offerAuthorId !== authUser.id) {
      return apiError('forbidden', 403, { requestId });
    }

    if (!isNeonRealtimeConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          enabled: false,
          reason: 'realtime_unconfigured',
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const sealed = await sealConversationMessagesQuery(conversationId);
    return NextResponse.json(
      {
        ok: true,
        url: getNeonRealtimeUrl(),
        sealed,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    logger.error('POST /api/realtime/conversations/[id] error', {
      requestId,
      error,
    });
    return apiError('realtime_seal_failed', 500, {
      message: 'Failed to seal Realtime conversation query.',
      requestId,
    });
  }
}
