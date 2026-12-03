import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, withDbRetry } from '../../../src/db/index.ts';
import { conversations, messages, offers, users } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import {
  countRecentConversations,
  getBlockedUserIdsFor,
  listUserConversationsWithPeers,
  paginateByCursor,
} from '../../../src/db/repository.ts';
import { canStartConversation, OfferStatus } from '../../../lib/ridemate-rules.ts';
import {
  createConversationSchema,
  parseJsonBody,
} from '../../../src/lib/validate.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const cursorParam = searchParams.get('cursor');
    const limitParam = searchParams.get('limit');
    const cursor = cursorParam ? Number(cursorParam) : null;
    const limit = limitParam ? Number(limitParam) : 20;

    const results = await listUserConversationsWithPeers(authUser.id);
    const page = paginateByCursor(results, { cursor, limit });
    return NextResponse.json({
      conversations: page.items,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    });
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

    const parsed = await parseJsonBody(req, createConversationSchema);
    if (!parsed.ok) return parsed.response;
    const { offerId, initialMessage } = parsed.data;

    const offerRows = await withDbRetry(() =>
      db.select().from(offers).where(eq(offers.id, offerId)).limit(1)
    );

    if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }

    const offer = offerRows[0];
    const [authorRows, blockedSet, existingConv, recentCount] = await Promise.all([
      withDbRetry(() =>
        db
          .select({ allowDirectMessages: users.allowDirectMessages })
          .from(users)
          .where(eq(users.id, offer.authorId))
          .limit(1)
      ),
      getBlockedUserIdsFor(authUser.id),
      withDbRetry(() =>
        db
          .select()
          .from(conversations)
          .where(
            and(
              eq(conversations.offerId, offerId),
              eq(conversations.initiatorId, authUser.id)
            )
          )
          .limit(1)
      ),
      countRecentConversations(authUser.id),
    ]);

    if (
      existingConv.length === 0 &&
      authorRows[0]?.allowDirectMessages === false
    ) {
      return NextResponse.json(
        { error: 'messages_disabled_by_user' },
        { status: 403 }
      );
    }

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
      const [created] = await withDbRetry(() =>
        db
          .insert(conversations)
          .values({
            offerId,
            initiatorId: authUser.id,
          })
          .returning()
      );
      conv = created;
    }

    if (initialMessage.length > 0 && initialMessage.length <= 1000) {
      await withDbRetry(() =>
        db.insert(messages).values({
          conversationId: conv.id,
          senderId: authUser.id,
          body: initialMessage,
          emailNotified: true,
        })
      );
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
