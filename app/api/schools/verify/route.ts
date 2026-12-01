import { NextRequest, NextResponse } from 'next/server';
import { eq, ilike } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import { schools } from '../../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import {
  apiError,
  escapeLikePattern,
  getRequestId,
  parseJsonBody,
} from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

function getServerMapsKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_PLATFORM_KEY ||
    ''
  );
}

const EDUCATION_PLACE_TYPES = new Set([
  'university',
  'school',
  'secondary_school',
  'primary_school',
  'preschool',
  'educational_institution',
  'library',
]);

const EDUCATION_KEYWORDS = [
  'université',
  'university',
  'cégep',
  'cegep',
  'collège',
  'college',
  'école',
  'ecole',
  'school',
  'institut',
  'institute',
  'centre de formation',
  'formation professionnelle',
  'cfp',
  'polytechnique',
  'hec',
  'conservatoire',
  'académie',
  'academy',
  'campus',
];

function looksEducational(name: string, types: string[]): boolean {
  if (types.some((t) => EDUCATION_PLACE_TYPES.has(t))) return true;
  const lower = name.toLowerCase();
  return EDUCATION_KEYWORDS.some((kw) => lower.includes(kw));
}

function inferInstitutionType(name: string, types: string[]): string {
  const lower = name.toLowerCase();
  if (types.includes('university') || lower.includes('universit')) {
    return 'university';
  }
  if (
    lower.includes('cégep') ||
    lower.includes('cegep') ||
    lower.includes('collège') ||
    lower.includes('college')
  ) {
    return 'cegep';
  }
  if (
    lower.includes('centre de formation') ||
    lower.includes('cfp') ||
    lower.includes('institut')
  ) {
    return 'training_center';
  }
  return 'school';
}

export interface VerifiedSchoolCandidate {
  placeId: string;
  name: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  institutionType: string;
  verifiedByGoogle: boolean;
}

const SchoolVerifyRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('search'),
    query: z.string().trim().min(3).max(140),
    city: z.string().trim().max(120).optional(),
    locale: z.enum(['fr', 'en']).optional(),
  }),
  z.object({
    action: z.literal('register'),
    name: z.string().trim().min(3).max(140),
    formattedAddress: z.string().trim().max(200).optional(),
    placeId: z.string().trim().max(160).nullable().optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    institutionType: z
      .enum(['university', 'cegep', 'training_center', 'school'])
      .optional(),
    verifiedByGoogle: z.boolean().optional(),
  }),
]);

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const parsed = await parseJsonBody(req, SchoolVerifyRequestSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (body.action === 'search') {
      const query = body.query;
      const city = body.city || 'Montréal, QC, Canada';
      const safePattern = `%${escapeLikePattern(query)}%`;

      const existingMatches = await db
        .select()
        .from(schools)
        .where(ilike(schools.name, safePattern))
        .limit(5);

      const apiKey = getServerMapsKey();
      const candidates: VerifiedSchoolCandidate[] = [];

      if (apiKey) {
        try {
          const response = await fetch(
            'https://places.googleapis.com/v1/places:searchText',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': apiKey,
                'X-Goog-FieldMask':
                  'places.id,places.displayName,places.formattedAddress,places.location,places.types',
              },
              body: JSON.stringify({
                textQuery: `${query} ${city}`,
                languageCode: body.locale === 'en' ? 'en' : 'fr',
                regionCode: 'CA',
                maxResultCount: 6,
                locationBias: {
                  circle: {
                    center: { latitude: 45.5088, longitude: -73.5878 },
                    radius: 50000.0,
                  },
                },
              }),
              signal: AbortSignal.timeout(8_000),
            }
          );

          if (response.status === 429) {
            return NextResponse.json(
              { error: 'quota_exceeded', candidates: [], existingMatches },
              { status: 429 }
            );
          }

          if (response.ok) {
            const data = await response.json();
            const places = Array.isArray(data.places) ? data.places : [];
            for (const p of places) {
              const name = p?.displayName?.text;
              const address = p?.formattedAddress;
              const lat = p?.location?.latitude;
              const lng = p?.location?.longitude;
              const types: string[] = Array.isArray(p?.types) ? p.types : [];
              if (
                typeof name === 'string' &&
                typeof lat === 'number' &&
                typeof lng === 'number' &&
                looksEducational(name, types)
              ) {
                candidates.push({
                  placeId: String(p.id || `${lat},${lng}`),
                  name,
                  formattedAddress:
                    typeof address === 'string' ? address : city,
                  lat,
                  lng,
                  institutionType: inferInstitutionType(name, types),
                  verifiedByGoogle: true,
                });
              }
            }
          }
        } catch (err) {
          logger.warn('Google Places searchText verification failed', {
            requestId,
            error: err,
          });
        }
      }

      return NextResponse.json({
        candidates,
        existingMatches,
        usedGooglePlaces: Boolean(apiKey),
      });
    }

    // action === 'register' — require authentication & never auto-trust user-supplied email domains
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const name = body.name;
    const formattedAddress = body.formattedAddress || 'Montréal, QC';
    const placeId = body.placeId?.trim() || null;
    const lat = body.lat ?? 45.5088;
    const lng = body.lng ?? -73.5878;
    const verifiedByGoogle = Boolean(body.verifiedByGoogle && placeId);
    const institutionType =
      body.institutionType ?? inferInstitutionType(name, []);

    if (placeId) {
      const byPlace = await db
        .select()
        .from(schools)
        .where(eq(schools.googlePlaceId, placeId))
        .limit(1);
      if (byPlace.length > 0) {
        return NextResponse.json({ school: byPlace[0], created: false });
      }
    }

    const byName = await db
      .select()
      .from(schools)
      .where(ilike(schools.name, escapeLikePattern(name)))
      .limit(1);

    if (byName.length > 0) {
      return NextResponse.json({ school: byName[0], created: false });
    }

    // Security: user-registered institutions NEVER receive auto-trusted emailDomains
    const [created] = await db
      .insert(schools)
      .values({
        name,
        emailDomains: '',
        campusLocation: formattedAddress.slice(0, 200),
        lat,
        lng,
        googlePlaceId: placeId,
        verifiedByGoogle,
        institutionType,
      })
      .returning();

    return NextResponse.json(
      { school: created, created: true },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/schools/verify error', { requestId, error });
    return apiError('school_verify_failed', 500, {
      message: 'Unable to verify school at this time.',
      requestId,
    });
  }
}
