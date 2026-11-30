import { NextRequest, NextResponse } from 'next/server';
import { eq, ilike } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { schools } from '../../../../src/db/schema.ts';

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
  if (lower.includes('cégep') || lower.includes('cegep') || lower.includes('collège') || lower.includes('college')) {
    return 'cegep';
  }
  if (lower.includes('centre de formation') || lower.includes('cfp') || lower.includes('institut')) {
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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = typeof body?.action === 'string' ? body.action : 'search';

    if (action === 'search') {
      const query = typeof body?.query === 'string' ? body.query.trim() : '';
      const city =
        typeof body?.city === 'string' && body.city.trim()
          ? body.city.trim()
          : 'Montréal, QC, Canada';

      if (query.length < 3 || query.length > 140) {
        return NextResponse.json(
          { error: 'query_too_short', candidates: [] },
          { status: 400 }
        );
      }

      // Check existing DB matches first
      const existingMatches = await db
        .select()
        .from(schools)
        .where(ilike(schools.name, `%${query}%`))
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
                languageCode: body?.locale === 'en' ? 'en' : 'fr',
                regionCode: 'CA',
                maxResultCount: 6,
                locationBias: {
                  circle: {
                    center: { latitude: 45.5088, longitude: -73.5878 },
                    radius: 50000.0,
                  },
                },
              }),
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
          console.error('Google Places searchText verification failed:', err);
        }
      }

      return NextResponse.json({
        candidates,
        existingMatches,
        usedGooglePlaces: Boolean(apiKey),
      });
    }

    if (action === 'register') {
      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      const formattedAddress =
        typeof body?.formattedAddress === 'string'
          ? body.formattedAddress.trim()
          : 'Montréal, QC';
      const placeId =
        typeof body?.placeId === 'string' && body.placeId.trim()
          ? body.placeId.trim()
          : null;
      const lat =
        typeof body?.lat === 'number' && Number.isFinite(body.lat)
          ? body.lat
          : 45.5088;
      const lng =
        typeof body?.lng === 'number' && Number.isFinite(body.lng)
          ? body.lng
          : -73.5878;
      const verifiedByGoogle = Boolean(body?.verifiedByGoogle && placeId);
      const institutionType =
        typeof body?.institutionType === 'string' &&
        ['university', 'cegep', 'training_center', 'school'].includes(
          body.institutionType
        )
          ? body.institutionType
          : inferInstitutionType(name, []);

      if (name.length < 3 || name.length > 140) {
        return NextResponse.json(
          { error: 'invalid_school_name' },
          { status: 400 }
        );
      }

      // Idempotent check by googlePlaceId first, then case-insensitive name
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
        .where(ilike(schools.name, name))
        .limit(1);

      if (byName.length > 0) {
        return NextResponse.json({ school: byName[0], created: false });
      }

      const emailDomain =
        typeof body?.emailDomain === 'string'
          ? body.emailDomain.trim().toLowerCase().slice(0, 80)
          : '';

      const [created] = await db
        .insert(schools)
        .values({
          name,
          emailDomains: emailDomain,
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
