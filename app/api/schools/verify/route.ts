import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { listAllSchools } from '../../../../src/db/repository.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';
import { stripDiacritics, type Locale } from '../../../../lib/ridemate-rules.ts';

export const dynamic = 'force-dynamic';

const SchoolVerifyRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('search'),
    query: z.string().trim().min(2).max(140),
    city: z.string().trim().max(120).optional(),
    locale: z.enum(['fr', 'en']).optional(),
  }),
  z.object({
    action: z.literal('register'),
    name: z.string().trim().min(2).max(140).optional(),
  }),
]);

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const parsed = await parseJsonBody(req, SchoolVerifyRequestSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (body.action === 'search') {
      const locale: Locale = body.locale === 'en' ? 'en' : 'fr';
      const allSchools = await listAllSchools({ locale });
      const needle = stripDiacritics(body.query.toLowerCase());
      const existingMatches = allSchools
        .filter((s) => {
          const hay = stripDiacritics(
            `${s.name} ${s.nameFr} ${s.nameEn} ${s.campusLocation}`.toLowerCase()
          );
          return hay.includes(needle);
        })
        .slice(0, 8);

      return NextResponse.json({
        candidates: [],
        existingMatches,
        usedGooglePlaces: false,
        verifiedSource: 'cssda_official_directory',
      });
    }

    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    return apiError('school_creation_disabled', 403, {
      message:
        'Le répertoire est restreint aux 20 établissements officiels du CSSDA.',
      requestId,
    });
  } catch (error) {
    logger.error('POST /api/schools/verify error', { requestId, error });
    return apiError('school_verify_failed', 500, {
      message: 'Unable to verify school at this time.',
      requestId,
    });
  }
}
