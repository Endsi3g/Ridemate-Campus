import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../../../src/db/index.ts';
import {
  bookings,
  conversations,
  messages,
  offers,
  offerWaitlist,
  schools,
  users,
} from '../../../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../../../src/lib/auth-server.ts';
import {
  getBlockedUserIdsFor,
  getSerializedOfferById,
  sanitizePublicParticipant,
  serializeBookingRow,
} from '../../../../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  isUniqueViolationError,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../../../src/lib/api-utils.ts';
import { logger } from '../../../../../../src/lib/logger.ts';
import { notifyRideParticipantEmail } from '../../../../../../src/lib/notifications.ts';
import type { WaitlistEntry } from '../../../../../../components/types';

export const dynamic = 'force-dynamic';

const JoinWaitlistSchema = z.object({
  seatsRequested: z.number().int().min(1).max(4).default(1),
  meetingSpotLabel: z.string().trim().min(2).max(160),
});

const PromoteWaitlistSchema = z.object({
  entryId: z.string().trim().min(1),
  action: z.literal('promote'),
});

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
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const offerRows = await db
      .select({ authorId: offers.authorId })
      .from(offers)
      .where(eq(offers.id, offerId))
      .limit(1);
    if (offerRows.length === 0) {
      return apiError('offer_not_found', 404, { requestId });
    }

    const rows = await db
      .select({ entry: offerWaitlist, user: users, school: schools })
      .from(offerWaitlist)
      .innerJoin(users, eq(offerWaitlist.passengerId, users.id))
      .leftJoin(schools, eq(users.schoolId, schools.id))
      .where(eq(offerWaitlist.offerId, offerId))
      .orderBy(asc(offerWaitlist.createdAt));

    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    const visible = (
      offerRows[0].authorId === authUser.id
        ? rows
        : rows.filter((r) => r.entry.passengerId === authUser.id)
    ).filter((r) => !blockedSet.has(r.entry.passengerId));

    const waitlist: WaitlistEntry[] = visible.map(({ entry, user, school }) => ({
      id: String(entry.id),
      offerId: entry.offerId,
      passengerId: entry.passengerId,
      passenger: sanitizePublicParticipant(user, school),
      seatsRequested: entry.seatsRequested,
      meetingSpotLabel: entry.meetingSpotLabel,
      status: entry.status as WaitlistEntry['status'],
      createdAt: entry.createdAt.toISOString(),
    }));

    return NextResponse.json({ waitlist });
  } catch (error) {
    logger.error('GET /api/driver/offers/[id]/waitlist error', {
      requestId,
      error,
    });
    return apiError('waitlist_load_failed', 500, { requestId });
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
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const parsed = await parseJsonBody(req, JoinWaitlistSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const offerRows = await db
      .select()
      .from(offers)
      .where(eq(offers.id, offerId))
      .limit(1);
    if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
      return apiError('offer_not_found', 404, { requestId });
    }
    if (offerRows[0].authorId === authUser.id) {
      return apiError('cannot_waitlist_own_offer', 400, { requestId });
    }

    const blockedSet = await getBlockedUserIdsFor(authUser.id);
    if (blockedSet.has(offerRows[0].authorId)) {
      return apiError('user_blocked', 403, { requestId });
    }

    const [created] = await db
      .insert(offerWaitlist)
      .values({
        offerId,
        passengerId: authUser.id,
        seatsRequested: body.seatsRequested,
        meetingSpotLabel: body.meetingSpotLabel,
        status: 'waiting',
      })
      .onConflictDoUpdate({
        target: [offerWaitlist.offerId, offerWaitlist.passengerId],
        set: {
          seatsRequested: body.seatsRequested,
          meetingSpotLabel: body.meetingSpotLabel,
          status: 'waiting',
        },
      })
      .returning();

    const entry: WaitlistEntry = {
      id: String(created.id),
      offerId: created.offerId,
      passengerId: created.passengerId,
      passenger: sanitizePublicParticipant(
        {
          id: authUser.id,
          firstName: authUser.firstName,
          emailVerified: authUser.emailVerified,
          showSchoolOnProfile: authUser.showSchoolOnProfile,
          hideAvatarPublicly: authUser.hideAvatarPublicly,
          avatarUrl: authUser.avatarUrl,
        },
        authUser.schoolName ? { name: authUser.schoolName } : null
      ),
      seatsRequested: created.seatsRequested,
      meetingSpotLabel: created.meetingSpotLabel,
      status: created.status as WaitlistEntry['status'],
      createdAt: created.createdAt.toISOString(),
    };

    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    logger.error('POST /api/driver/offers/[id]/waitlist error', {
      requestId,
      error,
    });
    return apiError('waitlist_join_failed', 500, { requestId });
  }
}

export async function PATCH(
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
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    const parsed = await parseJsonBody(req, PromoteWaitlistSchema);
    if (!parsed.ok) return parsed.response;
    const entryNumericId = parsePositiveIntId(parsed.data.entryId);
    if (!entryNumericId) {
      return apiError('invalid_waitlist_entry_id', 400, { requestId });
    }

    const blockedSet = await getBlockedUserIdsFor(authUser.id);

    const txResult = await db.transaction(async (tx) => {
      const offerRows = await tx
        .select()
        .from(offers)
        .where(eq(offers.id, offerId))
        .for('update')
        .limit(1);
      if (offerRows.length === 0 || offerRows[0].status === 'deleted') {
        return { error: 'offer_not_found' as const, status: 404 };
      }
      const offerRow = offerRows[0];
      if (offerRow.authorId !== authUser.id) {
        return { error: 'forbidden' as const, status: 403 };
      }

      const entryRows = await tx
        .select()
        .from(offerWaitlist)
        .where(
          and(
            eq(offerWaitlist.id, entryNumericId),
            eq(offerWaitlist.offerId, offerId)
          )
        )
        .for('update')
        .limit(1);
      if (entryRows.length === 0 || entryRows[0].status !== 'waiting') {
        return { error: 'waitlist_entry_not_found' as const, status: 404 };
      }
      const entryRow = entryRows[0];

      if (blockedSet.has(entryRow.passengerId)) {
        return { error: 'user_blocked' as const, status: 403 };
      }

      if (offerRow.seats < entryRow.seatsRequested) {
        return { error: 'insufficient_seats' as const, status: 409 };
      }

      const [conv] = await tx
        .insert(conversations)
        .values({ offerId, initiatorId: entryRow.passengerId })
        .onConflictDoUpdate({
          target: [conversations.offerId, conversations.initiatorId],
          set: { lastReadByDriverAt: new Date() },
        })
        .returning();

      const [createdBooking] = await tx
        .insert(bookings)
        .values({
          offerId,
          conversationId: conv.id,
          passengerId: entryRow.passengerId,
          driverId: authUser.id,
          seatsRequested: entryRow.seatsRequested,
          meetingSpotId: 'waitlist',
          meetingSpotLabel: entryRow.meetingSpotLabel,
          note: '',
          status: 'accepted',
          boardingStatus: 'waiting',
        })
        .returning();

      const remainingSeats = Math.max(0, offerRow.seats - entryRow.seatsRequested);
      await tx
        .update(offers)
        .set({
          seats: remainingSeats,
          status: remainingSeats === 0 ? 'full' : 'open',
          updatedAt: new Date(),
        })
        .where(eq(offers.id, offerId));

      await tx
        .update(offerWaitlist)
        .set({ status: 'promoted' })
        .where(eq(offerWaitlist.id, entryRow.id));

      await tx.insert(messages).values({
        conversationId: conv.id,
        senderId: authUser.id,
        body: 'Une place s’est libérée et vous a été attribuée depuis la liste d’attente.',
        messageType: 'system_booking',
        systemMeta: {
          event: 'waitlist_promoted',
          bookingId: createdBooking.id,
          seatsRequested: entryRow.seatsRequested,
          meetingSpotLabel: entryRow.meetingSpotLabel,
          actorName: authUser.firstName,
        },
      });

      return { createdBooking };
    });

    if ('error' in txResult) {
      return apiError(txResult.error as string, txResult.status ?? 400, {
        requestId,
      });
    }

    await notifyRideParticipantEmail({
      recipientUserId: txResult.createdBooking.passengerId,
      subject: 'RideMate CSSDA — Place libérée et confirmée !',
      text: `Bonne nouvelle : ${authUser.firstName} vous a attribué ${txResult.createdBooking.seatsRequested} place(s) depuis la liste d'attente (${txResult.createdBooking.meetingSpotLabel}).`,
    });

    const [booking, offer] = await Promise.all([
      serializeBookingRow(txResult.createdBooking),
      getSerializedOfferById(offerId, authUser.id),
    ]);
    return NextResponse.json({ booking, offer });
  } catch (error) {
    if (isUniqueViolationError(error)) {
      return apiError('duplicate_active_booking', 409, { requestId });
    }
    logger.error('PATCH /api/driver/offers/[id]/waitlist error', {
      requestId,
      error,
    });
    return apiError('waitlist_promote_failed', 500, { requestId });
  }
}

export async function DELETE(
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
    const offerId = parsePositiveIntId(id);
    if (!offerId) {
      return apiError('invalid_offer_id', 400, { requestId });
    }

    await db
      .delete(offerWaitlist)
      .where(
        and(
          eq(offerWaitlist.offerId, offerId),
          eq(offerWaitlist.passengerId, authUser.id)
        )
      );

    return NextResponse.json({ left: true });
  } catch (error) {
    logger.error('DELETE /api/driver/offers/[id]/waitlist error', {
      requestId,
      error,
    });
    return apiError('waitlist_leave_failed', 500, { requestId });
  }
}
