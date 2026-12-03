import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, withDbRetry } from '../../../src/db/index.ts';
import { favorites, offers } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import {
  getBlockedUserIdsFor,
  listUserFavoriteOffers,
} from '../../../src/db/repository.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const favoriteOffers = await listUserFavoriteOffers(authUser.id);
    return NextResponse.json({
      favoriteIds: favoriteOffers.map((o) => o.id),
      offers: favoriteOffers,
    });
  } catch (error) {
    console.error('GET /api/favorites error:', error);
    return NextResponse.json(
      { error: 'Unable to load favorite rides.' },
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
    if (!Number.isInteger(offerId) || offerId <= 0) {
      return NextResponse.json({ error: 'Invalid offerId' }, { status: 400 });
    }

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
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }

    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    if (blockedSet.has(offerRows[0].authorId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (body?.action === 'toggle') {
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
        return NextResponse.json({ saved: false, offerId });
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
    console.error('POST /api/favorites error:', error);
    return NextResponse.json(
      { error: 'Unable to save favorite ride.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const offerId = Number(searchParams.get('offerId'));
    if (!Number.isInteger(offerId) || offerId <= 0) {
      return NextResponse.json({ error: 'Invalid offerId' }, { status: 400 });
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
    console.error('DELETE /api/favorites error:', error);
    return NextResponse.json(
      { error: 'Unable to remove favorite ride.' },
      { status: 500 }
    );
  }
}
