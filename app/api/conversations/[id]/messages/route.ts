import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../src/db/index.ts';
import {
  bookings,
  conversations,
  messages,
  offers,
  users,
} from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import { getBlockedUserIdsFor } from '../../../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../src/lib/logger.ts';
import { getPublicAppUrl } from '../../../../../src/lib/env.ts';
import { notifyRideParticipantEmail } from '../../../../../src/lib/notifications.ts';

export const dynamic = 'force-dynamic';

const SendMessageSchema = z.object({
  body: z.string().trim().min(1).max(1000),
});

async function loadConversationForParticipant(
  conversationId: number,
  userId: number
) {
  const rows = await db
    .select({
      conversation: conversations,
      offer: offers,
    })
    .from(conversations)
    .innerJoin(offers, eq(conversations.offerId, offers.id))
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (rows.length === 0) return null;
  const { conversation, offer } = rows[0];
  const isParticipant =
    conversation.initiatorId === userId || offer.authorId === userId;
  if (!isParticipant) return 'forbidden' as const;

  const peerId =
    conversation.initiatorId === userId
      ? offer.authorId
      : conversation.initiatorId;

  return { conversation, offer, peerId };
}

export async function GET(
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

    const access = await loadConversationForParticipant(
      conversationId,
      authUser.id
    );
    if (access === null) {
      return apiError('not_found', 404, { requestId });
    }
    if (access === 'forbidden') {
      return apiError('forbidden', 403, { requestId });
    }

    const rawLimit = Number(req.nextUrl.searchParams.get('limit') ?? 100);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(200, Math.max(1, Math.floor(rawLimit)))
      : 100;

    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    if (blockedSet.has(access.peerId)) {
      return NextResponse.json({
        isBlocked: true,
        messages: [],
      });
    }

    const recentDesc = await db
      .select({
        message: messages,
        sender: users,
      })
      .from(messages)
      .innerJoin(users, eq(messages.senderId, users.id))
      .where(eq(messages.conversationId, conversationId))
      .orderBy(desc(messages.sentAt), desc(messages.id))
      .limit(limit);

    const msgRows = recentDesc.reverse();

    return NextResponse.json({
      isBlocked: blockedSet.has(access.peerId),
      messages: msgRows.map(({ message, sender }) => ({
        id: message.id,
        conversationId: message.conversationId,
        senderId: message.senderId,
        senderFirstName: sender.firstName,
        body: message.body,
        messageType:
          message.messageType === 'system_booking' ? 'system_booking' : 'text',
        systemMeta: message.systemMeta ?? null,
        emailNotified: message.emailNotified,
        readAt: message.readAt ? message.readAt.toISOString() : null,
        editedAt: message.editedAt ? message.editedAt.toISOString() : null,
        deletedAt: message.deletedAt ? message.deletedAt.toISOString() : null,
        sentAt: message.sentAt.toISOString(),
      })),
    });
  } catch (error) {
    logger.error('GET /api/conversations/[id]/messages error', {
      requestId,
      error,
    });
    return apiError('messages_load_failed', 500, {
      message: 'Unable to load messages.',
      requestId,
    });
  }
}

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
    if (
      authUser.role !== 'admin' &&
      authUser.accountApprovalStatus !== 'approved'
    ) {
      return apiError(
        authUser.accountApprovalStatus === 'rejected'
          ? 'account_rejected'
          : 'account_approval_pending',
        403,
        { requestId }
      );
    }

    const { id } = await context.params;
    const conversationId = parsePositiveIntId(id);
    if (!conversationId) {
      return apiError('invalid_conversation_id', 400, { requestId });
    }

    const access = await loadConversationForParticipant(
      conversationId,
      authUser.id
    );
    if (access === null) {
      return apiError('not_found', 404, { requestId });
    }
    if (access === 'forbidden') {
      return apiError('forbidden', 403, { requestId });
    }

    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    if (blockedSet.has(access.peerId)) {
      return apiError('user_blocked', 403, { requestId });
    }

    const [peerRow] = await db
      .select({
        allowDirectMessages: users.allowDirectMessages,
        deletedAt: users.deletedAt,
      })
      .from(users)
      .where(eq(users.id, access.peerId))
      .limit(1);

    if (!peerRow || peerRow.deletedAt) {
      return apiError('recipient_unavailable', 404, { requestId });
    }

    if (peerRow.allowDirectMessages === false) {
      // Allow coordination messages only when an active accepted booking links both participants
      const activeBooking = await db
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(
            eq(bookings.conversationId, conversationId),
            inArray(bookings.status, ['accepted'])
          )
        )
        .limit(1);
      if (activeBooking.length === 0) {
        return apiError('messages_disabled_by_user', 403, {
          message: 'This member has disabled direct messages.',
          requestId,
        });
      }
    }

    const parsed = await parseJsonBody(req, SendMessageSchema);
    if (!parsed.ok) return parsed.response;

    const [created] = await db
      .insert(messages)
      .values({
        conversationId,
        senderId: authUser.id,
        body: parsed.data.body,
        messageType: 'text',
        emailNotified: false,
      })
      .returning();

    // Keep sender's read cursor up to date immediately after writing a message
    const now = new Date();
    const isInitiator = access.conversation.initiatorId === authUser.id;
    await db
      .update(conversations)
      .set(
        isInitiator
          ? { lastReadByInitiatorAt: now }
          : { lastReadByDriverAt: now }
      )
      .where(eq(conversations.id, conversationId));

    // Dispatch optional email notification to the other participant (non-blocking if Resend is unconfigured)
    const previewText =
      created.body.length > 280
        ? `${created.body.slice(0, 277)}…`
        : created.body;
    const threadUrl = `${getPublicAppUrl()}/messages?c=${conversationId}`;
    const emailDelivered = await notifyRideParticipantEmail({
      recipientUserId: access.peerId,
      subject: `Nouveau message de ${authUser.firstName} — RideMate CSSDA`,
      text: [
        `Bonjour,`,
        ``,
        `${authUser.firstName} vous a envoyé un message concernant le trajet ${access.offer.departure} → ${access.offer.destination} :`,
        ``,
        `« ${previewText} »`,
        ``,
        `Répondre dans RideMate CSSDA : ${threadUrl}`,
      ].join('\n'),
    });

    if (emailDelivered) {
      await db
        .update(messages)
        .set({ emailNotified: true })
        .where(eq(messages.id, created.id));
    }

    return NextResponse.json(
      {
        message: {
          id: created.id,
          conversationId: created.conversationId,
          senderId: created.senderId,
          senderFirstName: authUser.firstName,
          body: created.body,
          messageType: 'text' as const,
          systemMeta: null,
          emailNotified: emailDelivered,
          readAt: null,
          editedAt: null,
          deletedAt: null,
          sentAt: created.sentAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/conversations/[id]/messages error', {
      requestId,
      error,
    });
    return apiError('message_send_failed', 500, {
      message: 'Unable to send message.',
      requestId,
    });
  }
}
