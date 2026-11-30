import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, or } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  conversations,
  messages,
  offers,
  schools,
  users,
} from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import {
  countRecentConversations,
  getBlockedUserIdsFor,
} from '../../../src/db/repository.ts';
import {
  canStartConversation,
  OfferStatus,
  sanitizePublicUser,
} from '../../../lib/ridemate-rules.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const blockedSet = await getBlockedUserIdsFor(authUser.id);

    const rows = await db
      .select({
        conversation: conversations,
        offer: offers,
      })
      .from(conversations)
      .innerJoin(offers, eq(conversations.offerId, offers.id))
      .where(
        or(
          eq(conversations.initiatorId, authUser.id),
          eq(offers.authorId, authUser.id)
        )
      )
      .orderBy(desc(conversations.createdAt));

    const results = [];
    for (const row of rows) {
      const peerId =
        row.conversation.initiatorId === authUser.id
          ? row.offer.authorId
          : row.conversation.initiatorId;

      const peerRows = await db
        .select({ user: users, school: schools })
        .from(users)
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(eq(users.id, peerId))
        .limit(1);

      const peer = peerRows[0];
      const latestMessages = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, row.conversation.id))
        .orderBy(desc(messages.sentAt))
        .limit(1);

      const lastMsg = latestMessages[0] ?? null;

      results.push({
        id: row.conversation.id,
        offerId: row.offer.id,
        createdAt: row.conversation.createdAt.toISOString(),
        isBlocked: blockedSet.has(peerId),
        offer: {
          id: row.offer.id,
          departure: row.offer.departure,
          destination: row.offer.destination,
          departureTime: row.offer.departureTime.toISOString(),
          seats: row.offer.seats,
          status: row.offer.status,
          authorId: row.offer.authorId,
        },
        peer: peer
          ? sanitizePublicUser({
              id: peer.user.id,
              firstName: peer.user.firstName,
              schoolName: peer.school?.name ?? 'Campus',
            })
          : { id: peerId, firstName: 'Étudiant', schoolName: 'Campus' },
        lastMessage: lastMsg
          ? {
              id: lastMsg.id,
              body: lastMsg.body,
              senderId: lastMsg.senderId,
              sentAt: lastMsg.sentAt.toISOString(),
            }
          : null,
      });
    }

    results.sort((a, b) => {
      const ta = new Date(a.lastMessage?.sentAt ?? a.createdAt).getTime();
      const tb = new Date(b.lastMessage?.sentAt ?? b.createdAt).getTime();
      return tb - ta;
    });

    return NextResponse.json({ conversations: results });
  } catch (error) {
    console.error('GET /api/conversations error:', error);
    return NextResponse.json(
      { error: 'Unable to load conversations.' },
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
    const offerId = Number(body.offerId);
    const initialMessage =
      typeof body.initialMessage === 'string' ? body.initialMessage.trim() : '';

    if (!Number.isInteger(offerId) || offerId <= 0) {
      return NextResponse.json({ error: 'Invalid offerId' }, { status: 400 });
    }

    const offerRows = await db
      .select()
      .from(offers)
      .where(eq(offers.id, offerId))
      .limit(1);

    if (offerRows.length === 0) {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }

    const offer = offerRows[0];
    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    const existingConv = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.offerId, offerId),
          eq(conversations.initiatorId, authUser.id)
        )
      )
      .limit(1);

    const recentCount = await countRecentConversations(authUser.id);

    const check = canStartConversation({
      offerAuthorId: offer.authorId,
      currentUserId: authUser.id,
      offerStatus: offer.status as OfferStatus,
      departureTime: offer.departureTime,
      isBlockedEitherWay: blockedSet.has(offer.authorId),
      recentConversationsInLastHour: recentCount,
      alreadyHasConversation: existingConv.length > 0,
    });

    if (!check.allowed) {
      const status =
        check.reason === 'rate_limit_exceeded'
          ? 429
          : check.reason === 'offer_unavailable'
            ? 400
            : 403;
      return NextResponse.json({ error: check.reason }, { status });
    }

    let conv = existingConv[0];
    if (!conv) {
      const [created] = await db
        .insert(conversations)
        .values({
          offerId,
          initiatorId: authUser.id,
        })
        .returning();
      conv = created;
    }

    if (initialMessage.length > 0 && initialMessage.length <= 1000) {
      await db.insert(messages).values({
        conversationId: conv.id,
        senderId: authUser.id,
        body: initialMessage,
        emailNotified: true,
      });
    }

    return NextResponse.json({ conversationId: conv.id }, { status: 201 });
  } catch (error) {
    console.error('POST /api/conversations error:', error);
    return NextResponse.json(
      { error: 'Unable to start conversation.' },
      { status: 500 }
    );
  }
}
