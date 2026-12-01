import { NextRequest, NextResponse } from 'next/server';
import { desc, eq, or } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import {
  bookings,
  conversations,
  corridorAlerts,
  driverReviews,
  favorites,
  messages,
  offers,
} from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import { apiError, getRequestId } from '../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

/**
 * Quebec Law 25 — Right to Data Portability (JSON export of all personal data).
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const [
      userOffers,
      userBookings,
      userFavorites,
      userConversations,
      userMessages,
      userReviews,
      userAlerts,
    ] = await Promise.all([
      db
        .select()
        .from(offers)
        .where(eq(offers.authorId, authUser.id))
        .orderBy(desc(offers.createdAt)),
      db
        .select()
        .from(bookings)
        .where(
          or(
            eq(bookings.passengerId, authUser.id),
            eq(bookings.driverId, authUser.id)
          )
        )
        .orderBy(desc(bookings.createdAt)),
      db.select().from(favorites).where(eq(favorites.userId, authUser.id)),
      db
        .select()
        .from(conversations)
        .where(eq(conversations.initiatorId, authUser.id)),
      db
        .select()
        .from(messages)
        .where(eq(messages.senderId, authUser.id))
        .orderBy(desc(messages.sentAt)),
      db
        .select()
        .from(driverReviews)
        .where(
          or(
            eq(driverReviews.reviewerId, authUser.id),
            eq(driverReviews.driverId, authUser.id)
          )
        ),
      db
        .select()
        .from(corridorAlerts)
        .where(eq(corridorAlerts.userId, authUser.id)),
    ]);

    return NextResponse.json(
      {
        schemaVersion: 'ridemate-law25-export-v1',
        exportedAt: new Date().toISOString(),
        profile: authUser,
        offers: userOffers,
        bookings: userBookings,
        favorites: userFavorites,
        conversations: userConversations,
        sentMessages: userMessages,
        reviews: userReviews,
        corridorAlerts: userAlerts,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    logger.error('GET /api/auth/me/export error', { requestId, error });
    return apiError('export_failed', 500, {
      message: 'Unable to export personal data.',
      requestId,
    });
  }
}
