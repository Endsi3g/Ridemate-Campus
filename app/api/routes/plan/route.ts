import { NextRequest, NextResponse } from 'next/server';
import {
  calibrateCampusDrivingMinutes,
  computeHaversineKm,
  estimateDrivingMinutes,
  findMatchingSpotCoords,
} from '../../../../lib/ridemate-rules.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import { apiError, getRequestId } from '../../../../src/lib/api-utils.ts';

export const dynamic = 'force-dynamic';

interface CachedRouteEntry {
  route: {
    originLabel: string;
    destinationLabel: string;
    origin: { lat: number; lng: number };
    destination: { lat: number; lng: number };
    distanceKm: number;
    durationMinutes: number;
    encodedPolyline: string | null;
    coordinates: [number, number][];
    alternatives: Array<{
      coordinates: [number, number][];
      distanceKm: number;
      durationMinutes: number;
    }>;
    source: 'routes_api' | 'osrm' | 'estimated';
  };
  expiresAt: number;
}

const SERVER_ROUTE_CACHE = new Map<string, CachedRouteEntry>();
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_ROUTE_CACHE_ENTRIES = 500;

function writeRouteCache(key: string, entry: CachedRouteEntry): void {
  const now = Date.now();
  if (SERVER_ROUTE_CACHE.size >= MAX_ROUTE_CACHE_ENTRIES) {
    for (const [k, v] of SERVER_ROUTE_CACHE.entries()) {
      if (v.expiresAt <= now) {
        SERVER_ROUTE_CACHE.delete(k);
      }
    }
    while (SERVER_ROUTE_CACHE.size >= MAX_ROUTE_CACHE_ENTRIES) {
      const oldestKey = SERVER_ROUTE_CACHE.keys().next().value;
      if (oldestKey === undefined) break;
      SERVER_ROUTE_CACHE.delete(oldestKey);
    }
  }
  SERVER_ROUTE_CACHE.set(key, entry);
}

function getServerMapsKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_PLATFORM_KEY ||
    ''
  );
}

async function resolveCoords(
  label: string,
  lat?: number | null,
  lng?: number | null
): Promise<{ lat: number; lng: number } | null> {
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  ) {
    return { lat, lng };
  }
  const preset = findMatchingSpotCoords(label);
  if (preset) return preset;

  const trimmed = label.trim();
  if (!trimmed) return null;

  const apiKey = getServerMapsKey();
  if (apiKey) {
    try {
      const res = await fetch(
        'https://places.googleapis.com/v1/places:searchText',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'places.location',
          },
          body: JSON.stringify({
            textQuery: `${trimmed}, Québec, Canada`,
            regionCode: 'CA',
            maxResultCount: 1,
          }),
          signal: AbortSignal.timeout(4000),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const loc = data?.places?.[0]?.location;
        if (
          typeof loc?.latitude === 'number' &&
          typeof loc?.longitude === 'number'
        ) {
          return { lat: loc.latitude, lng: loc.longitude };
        }
      }
    } catch {
      // Fall through to OpenStreetMap Nominatim
    }
  }

  // Free OpenStreetMap Nominatim geocoding for Quebec addresses / schools
  try {
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ca&q=${encodeURIComponent(
      `${trimmed}, Québec, Canada`
    )}`;
    const nomRes = await fetch(nominatimUrl, {
      headers: {
        'User-Agent': 'RideMateCampus/1.0 (campus-carpool-quebec)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4000),
    });
    if (nomRes.ok) {
      const rows = await nomRes.json();
      if (Array.isArray(rows) && rows[0]) {
        const parsedLat = Number.parseFloat(rows[0].lat);
        const parsedLng = Number.parseFloat(rows[0].lon);
        if (Number.isFinite(parsedLat) && Number.isFinite(parsedLng)) {
          return { lat: parsedLat, lng: parsedLng };
        }
      }
    }
  } catch {
    // ignore geocoding timeout
  }

  return null;
}

async function fetchOsmRoadAlternatives(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): Promise<
  Array<{
    coordinates: [number, number][];
    distanceKm: number;
    durationMinutes: number;
  }>
> {
  const endpoints = [
    `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&alternatives=true`,
    `https://routing.openstreetmap.de/routed-car/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&alternatives=true`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'RideMateCampus/1.0 (campus-carpool-quebec)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data?.routes) && data.routes.length > 0) {
        const alternatives = data.routes
          .filter(
            (r: { geometry?: { coordinates?: unknown } }) =>
              Array.isArray(r?.geometry?.coordinates) &&
              r.geometry.coordinates.length >= 2
          )
          .slice(0, 3)
          .map(
            (r: {
              geometry: { coordinates: [number, number][] };
              distance: number;
              duration: number;
            }) => {
              const distanceKm = Math.round((r.distance / 1000) * 10) / 10;
              return {
                coordinates: r.geometry.coordinates,
                distanceKm,
                durationMinutes: calibrateCampusDrivingMinutes(
                  r.duration,
                  distanceKm
                ),
              };
            }
          );

        if (alternatives.length > 0) {
          return alternatives;
        }
      }
    } catch {
      // Try secondary OpenStreetMap OSRM endpoint
    }
  }

  return [];
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const body = await req.json();
    const originLabel =
      typeof body?.originLabel === 'string' ? body.originLabel.trim() : '';
    const destinationLabel =
      typeof body?.destinationLabel === 'string'
        ? body.destinationLabel.trim()
        : '';

    const originCoords = await resolveCoords(
      originLabel,
      body?.originLat,
      body?.originLng
    );
    const destCoords = await resolveCoords(
      destinationLabel,
      body?.destinationLat,
      body?.destinationLng
    );

    const origin = originCoords ?? { lat: 45.7623, lng: -73.4757 }; // Gare Exo Repentigny
    const destination = destCoords ?? { lat: 45.7517, lng: -73.4437 }; // CFP des Riverains

    const cacheKey = `v2:${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}->${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}`;
    const now = Date.now();
    const cached = SERVER_ROUTE_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > now && cached.route.source !== 'estimated') {
      return NextResponse.json({
        route: {
          ...cached.route,
          originLabel: originLabel || cached.route.originLabel,
          destinationLabel: destinationLabel || cached.route.destinationLabel,
        },
      });
    }

    // Prefer OpenStreetMap real street-level driving routes & alternatives (returns full GeoJSON road coordinates)
    const osmAlternatives = await fetchOsmRoadAlternatives(origin, destination);
    if (osmAlternatives.length > 0) {
      const primary = osmAlternatives[0];
      const routePayload: CachedRouteEntry['route'] = {
        originLabel: originLabel || 'Point de départ',
        destinationLabel: destinationLabel || 'Campus de destination',
        origin,
        destination,
        distanceKm: primary.distanceKm,
        durationMinutes: primary.durationMinutes,
        encodedPolyline: null,
        coordinates: primary.coordinates,
        alternatives: osmAlternatives,
        source: 'osrm',
      };
      writeRouteCache(cacheKey, {
        route: routePayload,
        expiresAt: now + CACHE_TTL_MS,
      });
      return NextResponse.json({ route: routePayload });
    }

    // Secondary: Google Routes API v2 if configured
    const apiKey = getServerMapsKey();
    if (apiKey) {
      try {
        const routesRes = await fetch(
          'https://routes.googleapis.com/directions/v2:computeRoutes',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask':
                'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
            },
            body: JSON.stringify({
              origin: {
                location: {
                  latLng: { latitude: origin.lat, longitude: origin.lng },
                },
              },
              destination: {
                location: {
                  latLng: {
                    latitude: destination.lat,
                    longitude: destination.lng,
                  },
                },
              },
              travelMode: 'DRIVE',
              routingPreference: 'TRAFFIC_AWARE',
              computeAlternativeRoutes: false,
            }),
            signal: AbortSignal.timeout(5000),
          }
        );

        if (routesRes.ok) {
          const routesData = await routesRes.json();
          const firstRoute = routesData?.routes?.[0];
          if (firstRoute) {
            const distanceMeters = Number(firstRoute.distanceMeters ?? 0);
            const durationStr = String(firstRoute.duration ?? '0s');
            const durationSeconds = Number.parseInt(
              durationStr.replace(/s$/, ''),
              10
            );
            const distanceKm =
              distanceMeters > 0
                ? Math.round((distanceMeters / 1000) * 10) / 10
                : computeHaversineKm(origin, destination);
            const durationMinutes =
              Number.isFinite(durationSeconds) && durationSeconds > 0
                ? Math.max(3, Math.round(durationSeconds / 60))
                : estimateDrivingMinutes(distanceKm);

            return NextResponse.json({
              route: {
                originLabel: originLabel || 'Point de départ',
                destinationLabel: destinationLabel || 'Campus de destination',
                origin,
                destination,
                distanceKm,
                durationMinutes,
                encodedPolyline:
                  firstRoute.polyline?.encodedPolyline ?? null,
                coordinates: [],
                alternatives: [],
                source: 'routes_api',
              },
            });
          }
        }
      } catch (err) {
        console.error('Google Routes API v2 computeRoutes fallback:', err);
      }
    }

    // Last-resort offline fallback only when both OSM routing servers & Google Routes are unreachable
    const straightKm = computeHaversineKm(origin, destination);
    const roadKm = Math.round(straightKm * 1.24 * 10) / 10;
    const durationMinutes = estimateDrivingMinutes(roadKm);

    return NextResponse.json({
      route: {
        originLabel: originLabel || 'Point de départ',
        destinationLabel: destinationLabel || 'Campus de destination',
        origin,
        destination,
        distanceKm: roadKm,
        durationMinutes,
        encodedPolyline: null,
        coordinates: [],
        alternatives: [],
        source: 'estimated',
      },
    });
  } catch (error) {
    console.error('POST /api/routes/plan error:', error);
    return NextResponse.json(
      { error: 'Unable to calculate route.' },
      { status: 500 }
    );
  }
}
