import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { blocks, offers, schools, users } from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import { listAllSchools } from '../../../../src/db/repository.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const [schoolsList, blockedRows] = await Promise.all([
      listAllSchools(),
      db
        .select({
          blockId: blocks.id,
          blockedId: blocks.blockedId,
          firstName: users.firstName,
          schoolName: schools.name,
        })
        .from(blocks)
        .innerJoin(users, eq(blocks.blockedId, users.id))
        .leftJoin(schools, eq(users.schoolId, schools.id))
        .where(eq(blocks.authorId, authUser.id)),
    ]);

    return NextResponse.json({
      user: authUser,
      schools: schoolsList,
      blockedUsers: blockedRows.map((b) => ({
        id: b.blockedId,
        firstName: b.firstName,
        schoolName: b.schoolName ?? 'Campus',
      })),
    });
  } catch (error) {
    console.error('GET /api/auth/me error:', error);
    return NextResponse.json(
      { error: 'Unable to load profile.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await req.json();
    const firstName =
      typeof body.firstName === 'string'
        ? body.firstName.trim()
        : authUser.firstName;
    const schoolId =
      typeof body.schoolId === 'number' ? body.schoolId : authUser.schoolId;
    const commuteRole =
      body.commuteRole === 'driver' ||
      body.commuteRole === 'passenger' ||
      body.commuteRole === 'both'
        ? body.commuteRole
        : authUser.commuteRole;
    const nurturingOptIn =
      typeof body.nurturingOptIn === 'boolean'
        ? body.nurturingOptIn
        : authUser.nurturingOptIn;

    if (firstName.length < 1 || firstName.length > 60) {
      return NextResponse.json(
        { error: 'First name must be between 1 and 60 characters.' },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(users)
      .set({ firstName, schoolId, commuteRole, nurturingOptIn })
      .where(eq(users.id, authUser.id))
      .returning();

    const schoolRow = updated.schoolId
      ? (
          await db
            .select()
            .from(schools)
            .where(eq(schools.id, updated.schoolId))
            .limit(1)
        )[0]
      : null;

    return NextResponse.json({
      user: {
        ...authUser,
        firstName: updated.firstName,
        schoolId: updated.schoolId,
        schoolName: schoolRow?.name ?? null,
        commuteRole:
          (updated.commuteRole as 'driver' | 'passenger' | 'both') || 'both',
        nurturingOptIn: updated.nurturingOptIn,
      },
    });
  } catch (error) {
    console.error('PATCH /api/auth/me error:', error);
    return NextResponse.json(
      { error: 'Unable to update profile.' },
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

    // F10 / Quebec Law 25: delete/anonymize user data and mark active offers deleted
    await db
      .update(offers)
      .set({ status: 'deleted' })
      .where(eq(offers.authorId, authUser.id));

    await db
      .update(users)
      .set({
        firstName: 'Compte supprimé',
        schoolEmail: `deleted-${authUser.id}@deleted.invalid`,
        verificationCode: null,
        verificationExpiresAt: null,
        deletedAt: new Date(),
      })
      .where(eq(users.id, authUser.id));

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/auth/me error:', error);
    return NextResponse.json(
      { error: 'Unable to delete account.' },
      { status: 500 }
    );
  }
}
