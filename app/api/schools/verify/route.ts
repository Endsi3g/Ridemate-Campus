import { NextRequest, NextResponse } from 'next/server';
import { ilike } from 'drizzle-orm';
import { db, withDbRetry } from '../../../../src/db/index.ts';
import { schools } from '../../../../src/db/schema.ts';
import { ensureSeedData } from '../../../../src/db/repository.ts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    await ensureSeedData();
    const body = await req.json();
    const action = typeof body?.action === 'string' ? body.action : 'search';

    if (action === 'search') {
      const query = typeof body?.query === 'string' ? body.query.trim() : '';
      if (query.length < 3 || query.length > 140) {
        return NextResponse.json(
          { error: 'query_too_short', candidates: [] },
          { status: 400 }
        );
      }

      const existingMatches = await withDbRetry(() =>
        db
          .select()
          .from(schools)
          .where(ilike(schools.name, `%${query}%`))
          .limit(5)
      );

      return NextResponse.json({
        candidates: [],
        existingMatches,
        usedGooglePlaces: false,
        verifiedSource: existingMatches.length > 0 ? 'database' : 'none',
      });
    }

    if (action === 'register') {
      return NextResponse.json(
        {
          error: 'school_creation_disabled',
          message:
            'L’ajout d’autres établissements est désactivé : seuls les établissements officiels de la CSSDA sont disponibles.',
        },
        { status: 403 }
      );
    }

    return NextResponse.json({ error: 'invalid_action' }, { status: 400 });
  } catch (error) {
    console.error('POST /api/schools/verify error:', error);
    return NextResponse.json(
      { error: 'Unable to verify school at this time.' },
      { status: 500 }
    );
  }
}
