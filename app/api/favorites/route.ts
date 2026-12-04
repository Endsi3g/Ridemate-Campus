import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, withDbRetry } from '../../../src/db/index.ts';
import { favorites, offers } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import {
  getBlockedUserIdsFor,
  listUserFavoriteOffers,
} from '../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../src/lib/api-utils.ts';
import { logger } from '../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const FavoritePostSchema = z.object({
  offerId: z.coerce.number().int().positive(),
  action: z.enum(['add', 'toggle']).optional().default('add'),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const favoriteOffers = await listUserFavoriteOffers(authUser.id);
    return NextResponse.json({
      favoriteIds: favoriteOffers.map((o) => o.id),
      offers: favoriteOffers,
    });
  } catch (error) {
    logger.error('GET /api/favorites error', { requestId, error });
    return apiError('favorites_load_failed', 500, {
      message: 'Unable to load favorite rides.',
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

    const parsed = await parseJsonBody(req, FavoritePostSchema);
    if (!parsed.ok) return parsed.response;
    const { offerId, action } = parsed.data;

    const offerRows = await withDbRetry(() =>
      db
        .select({
          id: offers.id,
          authorId: offers.authorId,
          status: offers.status,
        })
        .from(offers)
        .where(eq(offers.id, offerId))
        .limit(1)
    );

    if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
      return apiError('offer_not_found', 404, { requestId });
    }

    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    if (blockedSet.has(offerRows[0].authorId)) {
      return apiError('forbidden', 403, { requestId });
    }

    if (action === 'toggle') {
      const existing = await withDbRetry(() =>
        db
          .select({ id: favorites.id })
          .from(favorites)
          .where(
            and(
              eq(favorites.userId, authUser.id),
              eq(favorites.offerId, offerId)
            )
          )
          .limit(1)
      );
      if (existing.length > 0) {
        await withDbRetry(() =>
          db
            .delete(favorites)
            .where(
              and(
                eq(favorites.userId, authUser.id),
                eq(favorites.offerId, offerId)
              )
            )
        );
        return NextResponse.json({ saved: false, offerId }, { status: 200 });
      }
    }

    await withDbRetry(() =>
      db
        .insert(favorites)
        .values({
          userId: authUser.id,
          offerId,
        })
        .onConflictDoNothing()
    );

    return NextResponse.json({ saved: true, offerId }, { status: 201 });
  } catch (error) {
    logger.error('POST /api/favorites error', { requestId, error });
    return apiError('favorite_save_failed', 500, {
      message: 'Unable to save favorite ride.',
      requestId,
    });
  }
}

export async function DELETE(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const { searchParams } = new URL(req.url);
    const offerId = Number(searchParams.get('offerId'));
    if (!Number.isInteger(offerId) || offerId <= 0) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    await withDbRetry(() =>
      db
        .delete(favorites)
        .where(
          and(eq(favorites.userId, authUser.id), eq(favorites.offerId, offerId))
        )
    );

    return NextResponse.json({ saved: false, offerId });
  } catch (error) {
    logger.error('DELETE /api/favorites error', { requestId, error });
    return apiError('favorite_remove_failed', 500, {
      message: 'Unable to remove favorite ride.',
      requestId,
    });
  }
}
