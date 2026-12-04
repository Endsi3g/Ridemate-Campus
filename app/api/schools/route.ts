import { NextRequest, NextResponse } from 'next/server';
import { listAllSchools } from '../../../src/db/repository.ts';
import {
  groupSchoolsByCategory,
  type Locale,
  type SchoolCategoryKey,
} from '../../../lib/ridemate-rules.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import { apiError, getRequestId } from '../../../src/lib/api-utils.ts';
import { logger } from '../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const VALID_CATEGORIES = new Set<SchoolCategoryKey>([
  'secondary',
  'cfp',
  'cea',
  'cegep',
  'university',
  'training_center',
  'other',
]);

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const sp = req.nextUrl.searchParams;
    const rawCat = sp.get('category')?.trim().toLowerCase() ?? '';
    const category = VALID_CATEGORIES.has(rawCat as SchoolCategoryKey)
      ? (rawCat as SchoolCategoryKey)
      : null;
    const locale: Locale = sp.get('locale') === 'en' ? 'en' : 'fr';

    const schoolsList = await listAllSchools({ category, locale });
    const categories = groupSchoolsByCategory(schoolsList, locale);

    return NextResponse.json(
      {
        schools: schoolsList,
        categories,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      }
    );
  } catch (error) {
    logger.error('GET /api/schools error', { requestId, error });
    return apiError('schools_load_failed', 500, {
      message: 'Unable to load schools list.',
      requestId,
    });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const authUser = await resolveAuthFromRequest(req);
  if (!authUser) {
    return apiError('unauthorized', 401, { requestId });
  }
  return apiError('school_creation_disabled', 403, {
    message:
      'Le répertoire est restreint aux établissements officiels du CSSDA.',
    requestId,
  });
}
