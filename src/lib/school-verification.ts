import crypto from 'node:crypto';
import { getSigningSecret } from './auth-server.ts';

export const EDUCATION_PLACE_TYPES = new Set([
  'university',
  'school',
  'secondary_school',
  'primary_school',
  'preschool',
  'educational_institution',
  'college',
  'training',
  'music_school',
  'language_school',
  'driving_school',
]);

export const EDUCATION_KEYWORDS = [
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
  'cea',
  'éducation des adultes',
  'education des adultes',
  'polytechnique',
  'hec',
  'conservatoire',
  'académie',
  'academy',
  'campus',
];

export interface VerifiedSchoolCandidate {
  placeId: string;
  name: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  institutionType: string;
  verifiedByGoogle: boolean;
  verifiedSource: 'google_places' | 'openstreetmap';
  verificationToken: string;
}

export function looksEducational(name: string, types: string[]): boolean {
  if (types.some((t) => EDUCATION_PLACE_TYPES.has(t))) return true;
  const lower = name.toLowerCase();
  return EDUCATION_KEYWORDS.some((kw) => lower.includes(kw));
}

export function inferInstitutionType(name: string, types: string[]): string {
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
    lower.includes('cfp') ||
    lower.includes('formation professionnelle') ||
    lower.includes('centre de formation')
  ) {
    return 'cfp';
  }
  if (
    lower.includes('cea') ||
    lower.includes('éducation des adultes') ||
    lower.includes('education des adultes') ||
    lower.includes('formation générale des adultes')
  ) {
    return 'cea';
  }
  if (
    types.includes('secondary_school') ||
    lower.includes('secondaire') ||
    lower.includes('high school')
  ) {
    return 'secondary';
  }
  if (lower.includes('institut')) {
    return 'training_center';
  }
  return 'secondary';
}

interface SignedSchoolPayload {
  placeId: string;
  name: string;
  lat: number;
  lng: number;
  institutionType: string;
  exp: number;
}

export function signVerifiedSchoolToken(payload: {
  placeId: string;
  name: string;
  lat: number;
  lng: number;
  institutionType: string;
}): string {
  const data: SignedSchoolPayload = {
    placeId: payload.placeId,
    name: payload.name.trim().toLowerCase(),
    lat: Math.round(payload.lat * 10000) / 10000,
    lng: Math.round(payload.lng * 10000) / 10000,
    institutionType: payload.institutionType,
    exp: Date.now() + 30 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(data)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedSchoolToken(
  token: string,
  candidateName: string
): SignedSchoolPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SignedSchoolPayload;
    if (
      !parsed ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now() ||
      parsed.name !== candidateName.trim().toLowerCase()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getServerMapsKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_PLATFORM_KEY ||
    ''
  );
}

function normalizeTextForMatch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isRelevantMatch(query: string, placeName: string): boolean {
  const stopWords = new Set([
    'ecole',
    'school',
    'secondaire',
    'secondary',
    'centre',
    'center',
    'formation',
    'cegep',
    'college',
    'universite',
    'university',
    'de',
    'du',
    'des',
    'la',
    'le',
    'les',
    'l',
    'd',
    'et',
    'cfp',
    'cea',
  ]);
  const qTokens = normalizeTextForMatch(query)
    .split(' ')
    .filter((t) => t.length >= 2 && !stopWords.has(t));
  const pNorm = normalizeTextForMatch(placeName);

  if (qTokens.length === 0) {
    return pNorm.includes(normalizeTextForMatch(query));
  }
  return qTokens.some((tok) => pNorm.includes(tok));
}

function isInQuebec(lat: number, lng: number, state?: string): boolean {
  if (state && /qu[ée]bec/i.test(state)) return true;
  return lat >= 44.9 && lat <= 62.6 && lng >= -79.8 && lng <= -57.1;
}

interface NominatimItem {
  place_id?: number;
  osm_type?: string;
  osm_id?: number;
  class?: string;
  type?: string;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  address?: {
    amenity?: string;
    building?: string;
    school?: string;
    house_number?: string;
    road?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    state?: string;
    postcode?: string;
  };
}

/**
 * Queries Google Places (if API key configured) and falls back to OpenStreetMap Nominatim
 * to find real, existing educational institutions in Quebec.
 */
export async function searchVerifiedSchoolsOnline(
  query: string,
  city = 'Québec, Canada',
  locale: 'fr' | 'en' = 'fr'
): Promise<VerifiedSchoolCandidate[]> {
  const candidates: VerifiedSchoolCandidate[] = [];
  const apiKey = getServerMapsKey();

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
            languageCode: locale,
            regionCode: 'CA',
            maxResultCount: 6,
            locationBias: {
              circle: {
                center: { latitude: 45.65, longitude: -73.55 },
                radius: 50000.0,
              },
            },
          }),
        }
      );

      if (response.status === 429) {
        throw new Error('QUOTA_EXCEEDED');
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
            looksEducational(name, types) &&
            isRelevantMatch(query, name)
          ) {
            const placeId = String(p.id || `g_${lat}_${lng}`);
            const institutionType = inferInstitutionType(name, types);
            candidates.push({
              placeId,
              name,
              formattedAddress: typeof address === 'string' ? address : city,
              lat,
              lng,
              institutionType,
              verifiedByGoogle: true,
              verifiedSource: 'google_places',
              verificationToken: signVerifiedSchoolToken({
                placeId,
                name,
                lat,
                lng,
                institutionType,
              }),
            });
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'QUOTA_EXCEEDED') {
        throw err;
      }
      console.error('Google Places searchText verification failed:', err);
    }
  }

  if (candidates.length > 0) {
    return candidates;
  }

  // Fallback / primary open verifier: OpenStreetMap Nominatim (filtered strictly to real educational places)
  try {
    const searchQuery = city && !query.toLowerCase().includes(city.toLowerCase())
      ? `${query}, ${city}`
      : query;
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=ca&limit=8&q=${encodeURIComponent(
      searchQuery
    )}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'RideMateCampus/1.0 (https://ridemate.campus)',
        'Accept-Language': locale,
      },
    });
    if (res.ok) {
      const items = (await res.json()) as NominatimItem[];
      const seenNames = new Set<string>();

      for (const item of items) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        if (!isInQuebec(lat, lng, item.address?.state)) continue;

        const osmClass = (item.class ?? '').toLowerCase();
        const osmType = (item.type ?? '').toLowerCase();
        const placeName =
          item.name ||
          item.address?.amenity ||
          item.address?.school ||
          item.display_name?.split(',')[0]?.trim() ||
          '';
        if (!placeName) continue;

        const isEducationalOsmNode =
          (osmClass === 'amenity' && EDUCATION_PLACE_TYPES.has(osmType)) ||
          (osmClass === 'building' &&
            ['school', 'university', 'college'].includes(osmType) &&
            looksEducational(placeName, []));

        if (!isEducationalOsmNode) continue;
        if (!isRelevantMatch(query, placeName)) continue;

        const dedupKey = placeName.toLowerCase();
        if (seenNames.has(dedupKey)) continue;
        seenNames.add(dedupKey);

        const addr = item.address ?? {};
        const cityPart =
          addr.city || addr.town || addr.village || addr.municipality || '';
        const streetPart = [addr.house_number, addr.road]
          .filter(Boolean)
          .join(' ');
        const formattedAddress =
          [streetPart, cityPart, addr.state, addr.postcode]
            .filter(Boolean)
            .join(', ') ||
          item.display_name ||
          city;

        const placeId = `osm_${item.osm_type ?? 'node'}_${item.osm_id ?? item.place_id ?? `${lat}_${lng}`}`;
        const institutionType = inferInstitutionType(placeName, [osmType]);

        candidates.push({
          placeId,
          name: placeName,
          formattedAddress,
          lat,
          lng,
          institutionType,
          verifiedByGoogle: false,
          verifiedSource: 'openstreetmap',
          verificationToken: signVerifiedSchoolToken({
            placeId,
            name: placeName,
            lat,
            lng,
            institutionType,
          }),
        });
      }
    }
  } catch (err) {
    console.error('OpenStreetMap Nominatim school lookup failed:', err);
  }

  return candidates;
}
