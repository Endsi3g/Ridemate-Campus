import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, withDbRetry } from '../../../../../src/db/index.ts';
import {
  conversations,
  favorites,
  offers,
  reservations,
} from '../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../src/lib/auth-server.ts';
import { getBlockedUsersDetails } from '../../../../../src/db/repository.ts';

export const dynamic = 'force-dynamic';

/**
 * Quebec Law 25 right-of-access / portability endpoint:
 * returns a clean JSON snapshot of all personal data stored for the authenticated user.
 */
export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [
      ownOffers,
      userReservations,
      userFavorites,
      userConversations,
      blockedUsers,
    ] = await Promise.all([
      withDbRetry(() =>
        db
          .select({
            id: offers.id,
            departure: offers.departure,
            destination: offers.destination,
            departureTime: offers.departureTime,
            seats: offers.seats,
            status: offers.status,
            createdAt: offers.createdAt,
          })
          .from(offers)
          .where(eq(offers.authorId, authUser.id))
      ),
      withDbRetry(() =>
        db
          .select({
            id: reservations.id,
            offerId: reservations.offerId,
            seatsReserved: reservations.seatsReserved,
            status: reservations.status,
            createdAt: reservations.createdAt,
          })
          .from(reservations)
          .where(eq(reservations.passengerId, authUser.id))
      ),
      withDbRetry(() =>
        db
          .select({
            offerId: favorites.offerId,
            createdAt: favorites.createdAt,
          })
          .from(favorites)
          .where(eq(favorites.userId, authUser.id))
      ),
      withDbRetry(() =>
        db
          .select({ id: conversations.id })
          .from(conversations)
          .where(eq(conversations.initiatorId, authUser.id))
      ),
      getBlockedUsersDetails(authUser.id),
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      lawCompliance: 'Quebec Law 25 — Data Portability Export',
      profile: {
        id: authUser.id,
        firstName: authUser.firstName,
        schoolEmail: authUser.schoolEmail,
        schoolId: authUser.schoolId,
        schoolName: authUser.schoolName,
        commuteRole: authUser.commuteRole,
        emailVerified: authUser.emailVerified,
      },
      privacySettings: {
        nurturingOptIn: authUser.nurturingOptIn,
        showSchoolOnProfile: authUser.showSchoolOnProfile,
        allowDirectMessages: authUser.allowDirectMessages,
        sameSchoolOnly: authUser.sameSchoolOnly,
        hideAvatarPublicly: authUser.hideAvatarPublicly,
      },
      offers: ownOffers,
      reservations: userReservations,
      favorites: userFavorites,
      initiatedConversationsCount: userConversations.length,
      blockedUsers,
    };

    return NextResponse.json(payload, {
      headers: {
        'Content-Disposition':
          'attachment; filename="ridemate-mes-donnees.json"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('GET /api/auth/me/export error:', error);
    return NextResponse.json(
      { error: 'Unable to export personal data.' },
      { status: 500 }
    );
  }
}
