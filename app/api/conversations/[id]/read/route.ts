import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull, ne } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import {
  conversations,
  messages,
  offers,
} from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import { getBlockedUserIdsFor } from '../../../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parsePositiveIntId,
} from '../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../src/lib/logger.ts';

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

    const rows = await db
      .select({ conversation: conversations, offer: offers })
      .from(conversations)
      .innerJoin(offers, eq(conversations.offerId, offers.id))
      .where(eq(conversations.id, conversationId))
      .limit(1);

    if (rows.length === 0) {
      return apiError('conversation_not_found', 404, { requestId });
    }

    const { conversation, offer } = rows[0];
    const isInitiator = conversation.initiatorId === authUser.id;
    const isDriver = offer.authorId === authUser.id;
    if (!isInitiator && !isDriver) {
      return apiError('forbidden', 403, { requestId });
    }

    const peerId = isInitiator ? offer.authorId : conversation.initiatorId;
    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    if (blockedSet.has(peerId)) {
      return apiError('user_blocked', 403, { requestId });
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(conversations)
        .set(
          isInitiator
            ? { lastReadByInitiatorAt: now }
            : { lastReadByDriverAt: now }
        )
        .where(eq(conversations.id, conversationId));

      await tx
        .update(messages)
        .set({ readAt: now })
        .where(
          and(
            eq(messages.conversationId, conversationId),
            ne(messages.senderId, authUser.id),
            isNull(messages.readAt)
          )
        );
    });

    return NextResponse.json({ readAt: now.toISOString() });
  } catch (error) {
    logger.error('POST /api/conversations/[id]/read error', {
      requestId,
      error,
    });
    return apiError('mark_read_failed', 500, {
      message: 'Unable to mark conversation read.',
      requestId,
    });
  }
}
