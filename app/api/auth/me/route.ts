import { NextRequest, NextResponse } from 'next/server';
import { eq, or } from 'drizzle-orm';
import { db, withDbRetry } from '../../../../src/db/index.ts';
import {
  blocks,
  favorites,
  nurturingLeads,
  offers,
  schools,
  users,
} from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import {
  getBlockedUsersDetails,
  listAllSchools,
} from '../../../../src/db/repository.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const [schoolsList, blockedUsers] = await Promise.all([
      listAllSchools(),
      getBlockedUsersDetails(authUser.id),
    ]);

    return NextResponse.json({
      user: authUser,
      schools: schoolsList,
      blockedUsers,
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
    const showSchoolOnProfile =
      typeof body.showSchoolOnProfile === 'boolean'
        ? body.showSchoolOnProfile
        : authUser.showSchoolOnProfile;
    const allowDirectMessages =
      typeof body.allowDirectMessages === 'boolean'
        ? body.allowDirectMessages
        : authUser.allowDirectMessages;
    const sameSchoolOnly =
      typeof body.sameSchoolOnly === 'boolean'
        ? body.sameSchoolOnly
        : authUser.sameSchoolOnly;
    const hideAvatarPublicly =
      typeof body.hideAvatarPublicly === 'boolean'
        ? body.hideAvatarPublicly
        : authUser.hideAvatarPublicly;

    if (firstName.length < 1 || firstName.length > 60) {
      return NextResponse.json(
        { error: 'First name must be between 1 and 60 characters.' },
        { status: 400 }
      );
    }

    let verifiedSchoolName: string | null = null;
    if (schoolId !== null && schoolId !== undefined) {
      if (!Number.isInteger(schoolId) || schoolId <= 0) {
        return NextResponse.json(
          { error: 'invalid_school_id' },
          { status: 400 }
        );
      }
      const matchedSchool = await withDbRetry(() =>
        db.select().from(schools).where(eq(schools.id, schoolId)).limit(1)
      );
      if (matchedSchool.length === 0) {
        return NextResponse.json(
          { error: 'invalid_school_id' },
          { status: 400 }
        );
      }
      verifiedSchoolName = matchedSchool[0].name;
    }

    const [updated] = await withDbRetry(() =>
      db
        .update(users)
        .set({
          firstName,
          schoolId,
          commuteRole,
          nurturingOptIn,
          showSchoolOnProfile,
          allowDirectMessages,
          sameSchoolOnly,
          hideAvatarPublicly,
        })
        .where(eq(users.id, authUser.id))
        .returning()
    );

    return NextResponse.json({
      user: {
        ...authUser,
        firstName: updated.firstName,
        schoolId: updated.schoolId,
        schoolName: verifiedSchoolName,
        commuteRole:
          (updated.commuteRole as 'driver' | 'passenger' | 'both') || 'both',
        nurturingOptIn: updated.nurturingOptIn,
        showSchoolOnProfile: updated.showSchoolOnProfile,
        allowDirectMessages: updated.allowDirectMessages,
        sameSchoolOnly: updated.sameSchoolOnly,
        hideAvatarPublicly: updated.hideAvatarPublicly,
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

    // F10 / Quebec Law 25: transactional anonymization and revocation
    await withDbRetry(() =>
      db.transaction(async (tx) => {
        await tx
          .update(offers)
          .set({ status: 'deleted' })
          .where(eq(offers.authorId, authUser.id));

        await tx.delete(favorites).where(eq(favorites.userId, authUser.id));
        await tx
          .delete(blocks)
          .where(
            or(
              eq(blocks.authorId, authUser.id),
              eq(blocks.blockedId, authUser.id)
            )
          );
        await tx
          .delete(nurturingLeads)
          .where(eq(nurturingLeads.email, authUser.schoolEmail));

        await tx
          .update(users)
          .set({
            firstName: 'Compte supprimé',
            schoolEmail: `deleted-${authUser.id}@deleted.invalid`,
            avatarUrl: null,
            verificationCode: null,
            verificationExpiresAt: null,
            nurturingOptIn: false,
            deletedAt: new Date(),
          })
          .where(eq(users.id, authUser.id));
      })
    );

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/auth/me error:', error);
    return NextResponse.json(
      { error: 'Unable to delete account.' },
      { status: 500 }
    );
  }
}
