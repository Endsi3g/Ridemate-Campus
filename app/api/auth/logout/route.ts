import { NextRequest, NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { users } from '../../../../src/db/schema.ts';
import {
  clearSessionCookie,
  resolveAuthFromRequest,
} from '../../../../src/lib/auth-server.ts';
import { getRequestId } from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (authUser) {
      await db
        .update(users)
        .set({
          tokenVersion: sql`${users.tokenVersion} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(users.id, authUser.id));
    }
  } catch (error) {
    logger.warn('POST /api/auth/logout token rotation warning', {
      requestId,
      error,
    });
  }

  const res = NextResponse.json({ signedOut: true });
  clearSessionCookie(res);
  return res;
}
