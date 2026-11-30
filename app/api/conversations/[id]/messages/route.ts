import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import {
  conversations,
  messages,
  offers,
  users,
} from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import { getBlockedUserIdsFor } from '../../../../../src/db/repository.ts';

export const dynamic = 'force-dynamic';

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
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const conversationId = Number(id);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
    }

    const access = await loadConversationForParticipant(
      conversationId,
      authUser.id
    );
    if (access === null) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (access === 'forbidden') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    const msgRows = await db
      .select({
        message: messages,
        sender: users,
      })
      .from(messages)
      .innerJoin(users, eq(messages.senderId, users.id))
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.sentAt));

    return NextResponse.json({
      isBlocked: blockedSet.has(access.peerId),
      messages: msgRows.map(({ message, sender }) => ({
        id: message.id,
        conversationId: message.conversationId,
        senderId: message.senderId,
        senderFirstName: sender.firstName,
        body: message.body,
        emailNotified: message.emailNotified,
        sentAt: message.sentAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('GET /api/conversations/[id]/messages error:', error);
    return NextResponse.json(
      { error: 'Unable to load messages.' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const conversationId = Number(id);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
    }

    const access = await loadConversationForParticipant(
      conversationId,
      authUser.id
    );
    if (access === null) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (access === 'forbidden') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    if (blockedSet.has(access.peerId)) {
      return NextResponse.json({ error: 'user_blocked' }, { status: 403 });
    }

    const payload = await req.json();
    const text = typeof payload.body === 'string' ? payload.body.trim() : '';
    if (text.length < 1 || text.length > 1000) {
      return NextResponse.json(
        { error: 'Message must be between 1 and 1000 characters.' },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(messages)
      .values({
        conversationId,
        senderId: authUser.id,
        body: text,
        emailNotified: true,
      })
      .returning();

    return NextResponse.json(
      {
        message: {
          id: created.id,
          conversationId: created.conversationId,
          senderId: created.senderId,
          senderFirstName: authUser.firstName,
          body: created.body,
          emailNotified: created.emailNotified,
          sentAt: created.sentAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/conversations/[id]/messages error:', error);
    return NextResponse.json(
      { error: 'Unable to send message.' },
      { status: 500 }
    );
  }
}
