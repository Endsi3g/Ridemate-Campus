import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../../src/db/index.ts';
import {
  conversations,
  messages,
  offers,
} from '../../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const EditMessageSchema = z.object({
  body: z.string().trim().min(1).max(1000),
});

async function loadMessageForSender(
  conversationId: number,
  messageId: number,
  userId: number
) {
  const convRows = await db
    .select({
      conversation: conversations,
      offer: offers,
    })
    .from(conversations)
    .innerJoin(offers, eq(conversations.offerId, offers.id))
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (convRows.length === 0) return 'not_found' as const;
  const { conversation, offer } = convRows[0];
  if (conversation.initiatorId !== userId && offer.authorId !== userId) {
    return 'forbidden' as const;
  }

  const [msg] = await db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.id, messageId),
        eq(messages.conversationId, conversationId)
      )
    )
    .limit(1);

  if (!msg) return 'not_found' as const;
  if (msg.senderId !== userId || msg.messageType === 'system_booking') {
    return 'forbidden' as const;
  }
  if (msg.deletedAt) {
    return 'already_deleted' as const;
  }

  return msg;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; messageId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const { id, messageId: rawMessageId } = await context.params;
    const conversationId = parsePositiveIntId(id);
    const messageId = parsePositiveIntId(rawMessageId);
    if (!conversationId || !messageId) {
      return apiError('invalid_id', 400, { requestId });
    }

    const parsed = await parseJsonBody(req, EditMessageSchema);
    if (!parsed.ok) return parsed.response;

    const target = await loadMessageForSender(
      conversationId,
      messageId,
      authUser.id
    );
    if (target === 'not_found') return apiError('not_found', 404, { requestId });
    if (target === 'forbidden') return apiError('forbidden', 403, { requestId });
    if (target === 'already_deleted') {
      return apiError('message_deleted', 409, { requestId });
    }

    const now = new Date();
    const [updated] = await db
      .update(messages)
      .set({
        body: parsed.data.body,
        editedAt: now,
      })
      .where(eq(messages.id, messageId))
      .returning();

    return NextResponse.json({
      message: {
        id: updated.id,
        conversationId: updated.conversationId,
        senderId: updated.senderId,
        senderFirstName: authUser.firstName,
        body: updated.body,
        messageType: 'text' as const,
        systemMeta: null,
        emailNotified: updated.emailNotified,
        readAt: updated.readAt ? updated.readAt.toISOString() : null,
        editedAt: updated.editedAt ? updated.editedAt.toISOString() : null,
        deletedAt: updated.deletedAt ? updated.deletedAt.toISOString() : null,
        sentAt: updated.sentAt.toISOString(),
      },
    });
  } catch (error) {
    logger.error('PATCH /api/conversations/[id]/messages/[messageId] error', {
      requestId,
      error,
    });
    return apiError('message_edit_failed', 500, { requestId });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; messageId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const { id, messageId: rawMessageId } = await context.params;
    const conversationId = parsePositiveIntId(id);
    const messageId = parsePositiveIntId(rawMessageId);
    if (!conversationId || !messageId) {
      return apiError('invalid_id', 400, { requestId });
    }

    const target = await loadMessageForSender(
      conversationId,
      messageId,
      authUser.id
    );
    if (target === 'not_found') return apiError('not_found', 404, { requestId });
    if (target === 'forbidden') return apiError('forbidden', 403, { requestId });
    if (target === 'already_deleted') {
      return apiError('message_deleted', 409, { requestId });
    }

    const now = new Date();
    const [updated] = await db
      .update(messages)
      .set({
        body: '',
        deletedAt: now,
      })
      .where(eq(messages.id, messageId))
      .returning();

    return NextResponse.json({
      deleted: true,
      message: {
        id: updated.id,
        conversationId: updated.conversationId,
        senderId: updated.senderId,
        senderFirstName: authUser.firstName,
        body: '',
        messageType: 'text' as const,
        systemMeta: null,
        emailNotified: updated.emailNotified,
        readAt: updated.readAt ? updated.readAt.toISOString() : null,
        editedAt: updated.editedAt ? updated.editedAt.toISOString() : null,
        deletedAt: updated.deletedAt ? updated.deletedAt.toISOString() : null,
        sentAt: updated.sentAt.toISOString(),
      },
    });
  } catch (error) {
    logger.error('DELETE /api/conversations/[id]/messages/[messageId] error', {
      requestId,
      error,
    });
    return apiError('message_delete_failed', 500, { requestId });
  }
}
