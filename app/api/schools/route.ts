import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import { listAllSchools } from '../../../src/db/repository.ts';
import {
  getSchoolCategoryLabel,
  groupSchoolsByCategory,
  localizeSchoolName,
  normalizeSchoolCategory,
} from '../../../lib/ridemate-rules.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const categoryFilter = searchParams.get('category')?.trim().toLowerCase();
    const locale = searchParams.get('locale') === 'en' ? 'en' : 'fr';

    const rawSchools = await listAllSchools();
    const enriched = rawSchools.map((s) => {
      const category = normalizeSchoolCategory(s.institutionType, s.nameFr ?? s.name);
      const localized = localizeSchoolName(s.nameFr ?? s.name, locale);
      return {
        ...s,
        name: localized,
        nameFr: s.nameFr ?? s.name,
        nameEn: s.nameEn ?? localizeSchoolName(s.name, 'en'),
        category,
        categoryLabel: getSchoolCategoryLabel(category, locale),
      };
    });

    const filtered = categoryFilter
      ? enriched.filter((s) => s.category === categoryFilter)
      : enriched;

    const categories = groupSchoolsByCategory(filtered, locale);
    const orderedSchools = categories.flatMap((c) => c.schools);

    return NextResponse.json(
      { schools: orderedSchools, categories },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      }
    );
  } catch (error) {
    console.error('GET /api/schools error:', error);
    return NextResponse.json(
      { error: 'Unable to load schools list.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authUser = await resolveAuthFromRequest(req);
  if (!authUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.json(
    {
      error: 'school_creation_disabled',
      message:
        'La liste des établissements est limitée aux écoles officielles de la CSSDA.',
    },
    { status: 403 }
  );
}
