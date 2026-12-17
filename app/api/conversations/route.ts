import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import {
  bookings,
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
  paginateByCursor,
  resolvePublicAuthorSchoolName,
  serializeBookingRow,
} from '../../../src/db/repository.ts';
import {
  canStartConversation,
  OfferStatus,
  sanitizePublicUser,
} from '../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../src/lib/api-utils.ts';
import { logger } from '../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const StartConversationSchema = z.object({
  offerId: z.number().int().positive(),
  initialMessage: z.string().trim().max(1000).optional().default(''),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const blockedSet = await getBlockedUserIdsFor(authUser.id);

    const allRows = await db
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

    // Hide all conversations involving blocked peers (either direction)
    const rows = allRows.filter((r) => {
      const peerId =
        r.conversation.initiatorId === authUser.id
          ? r.offer.authorId
          : r.conversation.initiatorId;
      return !blockedSet.has(peerId);
    });

    if (rows.length === 0) {
      return NextResponse.json({
        conversations: [],
        nextCursor: null,
        hasMore: false,
      });
    }

    const convIds = rows.map((r) => r.conversation.id);
    const peerIds = [
      ...new Set(
        rows.map((r) =>
          r.conversation.initiatorId === authUser.id
            ? r.offer.authorId
            : r.conversation.initiatorId
        )
      ),
    ];

    // Batched lookups — zero N+1 queries
    const [peerRows, allMessages, allBookings] = await Promise.all([
      db
        .select({ user: users, school: schools })
        .from(users)
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(inArray(users.id, peerIds)),
      db
        .select()
        .from(messages)
        .where(inArray(messages.conversationId, convIds))
        .orderBy(desc(messages.sentAt)),
      db
        .select()
        .from(bookings)
        .where(inArray(bookings.conversationId, convIds))
        .orderBy(desc(bookings.updatedAt)),
    ]);

    const peerMap = new Map(peerRows.map((p) => [p.user.id, p]));
    const lastMsgMap = new Map<number, typeof messages.$inferSelect>();
    const unreadMap = new Map<number, number>();
    for (const msg of allMessages) {
      if (!lastMsgMap.has(msg.conversationId)) {
        lastMsgMap.set(msg.conversationId, msg);
      }
      if (msg.senderId !== authUser.id && !msg.readAt) {
        unreadMap.set(
          msg.conversationId,
          (unreadMap.get(msg.conversationId) ?? 0) + 1
        );
      }
    }

    const latestBookingByConv = new Map<number, typeof bookings.$inferSelect>();
    for (const b of allBookings) {
      if (!latestBookingByConv.has(b.conversationId)) {
        latestBookingByConv.set(b.conversationId, b);
      }
    }

    const results = await Promise.all(
      rows.map(async (row) => {
        const peerId =
          row.conversation.initiatorId === authUser.id
            ? row.offer.authorId
            : row.conversation.initiatorId;
        const peer = peerMap.get(peerId);
        const lastMsg = lastMsgMap.get(row.conversation.id) ?? null;
        const rawBooking = latestBookingByConv.get(row.conversation.id);
        const serializedBooking = rawBooking
          ? await serializeBookingRow(rawBooking)
          : null;

        return {
          id: row.conversation.id,
          offerId: row.offer.id,
          createdAt: row.conversation.createdAt.toISOString(),
          isBlocked: blockedSet.has(peerId),
          unreadCount: unreadMap.get(row.conversation.id) ?? 0,
          booking: serializedBooking,
          offer: {
            id: row.offer.id,
            departure: row.offer.departure,
            destination: row.offer.destination,
            departureLat: row.offer.departureLat,
            departureLng: row.offer.departureLng,
            destinationLat: row.offer.destinationLat,
            destinationLng: row.offer.destinationLng,
            departureTime: row.offer.departureTime.toISOString(),
            seats: row.offer.seats,
            status: row.offer.status,
            authorId: row.offer.authorId,
          },
          peer: peer
            ? {
                ...sanitizePublicUser({
                  id: peer.user.id,
                  firstName: peer.user.firstName,
                  schoolName: resolvePublicAuthorSchoolName(
                    peer.user,
                    peer.school
                  ),
                  emailVerified: peer.user.emailVerified,
                }),
                avatarUrl: peer.user.hideAvatarPublicly
                  ? null
                  : (peer.user.avatarUrl ?? null),
              }
            : { id: peerId, firstName: 'Étudiant', schoolName: 'Campus' },
          lastMessage: lastMsg
            ? {
                id: lastMsg.id,
                body: lastMsg.body,
                senderId: lastMsg.senderId,
                sentAt: lastMsg.sentAt.toISOString(),
                editedAt: lastMsg.editedAt ? lastMsg.editedAt.toISOString() : null,
                deletedAt: lastMsg.deletedAt ? lastMsg.deletedAt.toISOString() : null,
                messageType: lastMsg.messageType,
              }
            : null,
        };
      })
    );

    results.sort((a, b) => {
      const ta = new Date(a.lastMessage?.sentAt ?? a.createdAt).getTime();
      const tb = new Date(b.lastMessage?.sentAt ?? b.createdAt).getTime();
      return tb - ta;
    });

    const sp = req.nextUrl.searchParams;
    const cursorRaw = sp.get('cursor');
    const limitRaw = sp.get('limit');
    const cursor =
      cursorRaw && Number.isInteger(Number(cursorRaw))
        ? Number(cursorRaw)
        : undefined;
    const limit =
      limitRaw && Number.isFinite(Number(limitRaw))
        ? Number(limitRaw)
        : undefined;
    const page = paginateByCursor(results, { cursor, limit: limit ?? 50 });

    return NextResponse.json({
      conversations: page.items,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    });
  } catch (error) {
    logger.error('GET /api/conversations error', { requestId, error });
    return apiError('conversations_load_failed', 500, {
      message: 'Unable to load conversations.',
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
    if (
      authUser.role !== 'admin' &&
      authUser.accountApprovalStatus !== 'approved'
    ) {
      return apiError('account_approval_required', 403, {
        message:
          'Votre compte CSSDA doit être approuvé par un administrateur avant de démarrer une conversation.',
        requestId,
      });
    }

    const parsed = await parseJsonBody(req, StartConversationSchema);
    if (!parsed.ok) return parsed.response;
    const { offerId, initialMessage } = parsed.data;

    const offerRows = await db
      .select()
      .from(offers)
      .where(eq(offers.id, offerId))
      .limit(1);

    if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
      return apiError('offer_not_found', 404, { requestId });
    }

    const offer = offerRows[0];

    const [authorSettings] = await db
      .select({ allowDirectMessages: users.allowDirectMessages })
      .from(users)
      .where(eq(users.id, offer.authorId))
      .limit(1);
    if (
      authorSettings?.allowDirectMessages === false &&
      offer.authorId !== authUser.id
    ) {
      return apiError('messages_disabled_by_user', 403, {
        message: 'This member has disabled direct messages.',
        requestId,
      });
    }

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
      return apiError(check.reason ?? 'forbidden', status, { requestId });
    }

    let conv = existingConv[0];
    if (!conv) {
      const inserted = await db
        .insert(conversations)
        .values({
          offerId,
          initiatorId: authUser.id,
          lastReadByInitiatorAt: new Date(),
        })
        .onConflictDoNothing()
        .returning();
      if (inserted.length > 0) {
        conv = inserted[0];
      } else {
        const [raced] = await db
          .select()
          .from(conversations)
          .where(
            and(
              eq(conversations.offerId, offerId),
              eq(conversations.initiatorId, authUser.id)
            )
          )
          .limit(1);
        conv = raced;
      }
    }

    if (initialMessage.length > 0) {
      await db.insert(messages).values({
        conversationId: conv.id,
        senderId: authUser.id,
        body: initialMessage,
        messageType: 'text',
        emailNotified: false,
      });
    }

    return NextResponse.json({ conversationId: conv.id }, { status: 201 });
  } catch (error) {
    logger.error('POST /api/conversations error', { requestId, error });
    return apiError('conversation_start_failed', 500, {
      message: 'Unable to start conversation.',
      requestId,
    });
  }
}
