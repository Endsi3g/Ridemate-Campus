import {
  calibrateCampusDrivingMinutes,
  computeHaversineKm,
  estimateDrivingMinutes,
  findFallbackCityCoords,
  findMatchingSpotCoords,
} from '../../lib/ridemate-rules.ts';
import type { PlannedRouteSummary, RouteOption } from '../../components/types';
import { logger } from './logger.ts';

export type RouteAlternative = RouteOption;

export type ComputedRouteResult = PlannedRouteSummary & {
  coordinates: [number, number][];
  alternatives: RouteAlternative[];
};

interface CachedRouteEntry {
  route: ComputedRouteResult;
  expiresAt: number;
}

const SERVER_ROUTE_CACHE = new Map<string, CachedRouteEntry>();
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_ROUTE_CACHE_ENTRIES = 500;

const CSSDA_DEFAULT_ORIGIN = {
  lat: 45.7511,
  lng: -73.4702,
  label: 'Repentigny — Secteur Le Gardeur',
};

const CSSDA_DEFAULT_DESTINATION = {
  lat: 45.7635,
  lng: -73.4338,
  label: 'CFP des Riverains (CFPR)',
};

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

export async function resolveRouteCoords(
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

  const hasRegion = /,?\s*(qu[eé]bec|qc|canada)\b/i.test(trimmed);
  const qualifiedQuery = hasRegion ? trimmed : `${trimmed}, Québec, Canada`;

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
            textQuery: qualifiedQuery,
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

  try {
    const nominatimUrl =
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ca` +
      `&viewbox=-74.8,46.4,-72.5,45.0&q=${encodeURIComponent(qualifiedQuery)}`;
    const nomRes = await fetch(nominatimUrl, {
      headers: {
        'User-Agent': 'RideMateCampus/1.0 (campus-carpool-cssda)',
        Accept: 'application/json',
        'Accept-Language': 'fr,en',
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
    // Ignore geocoding timeout
  }

  return findFallbackCityCoords(trimmed);
}

async function fetchOsmRoadAlternatives(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): Promise<RouteAlternative[]> {
  const endpoints = [
    `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&alternatives=true`,
    `https://routing.openstreetmap.de/routed-car/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&alternatives=true`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'RideMateCampus/1.0 (campus-carpool-cssda)',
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
      // Try secondary OSRM endpoint
    }
  }

  return [];
}

export async function computeCampusRoute(params: {
  originLabel?: string;
  destinationLabel?: string;
  originLat?: number | null;
  originLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
}): Promise<ComputedRouteResult> {
  const originLabel = (params.originLabel ?? '').trim();
  const destinationLabel = (params.destinationLabel ?? '').trim();

  const originCoords = await resolveRouteCoords(
    originLabel,
    params.originLat,
    params.originLng
  );
  const destCoords = await resolveRouteCoords(
    destinationLabel,
    params.destinationLat,
    params.destinationLng
  );

  const origin = originCoords ?? {
    lat: CSSDA_DEFAULT_ORIGIN.lat,
    lng: CSSDA_DEFAULT_ORIGIN.lng,
  };
  const destination = destCoords ?? {
    lat: CSSDA_DEFAULT_DESTINATION.lat,
    lng: CSSDA_DEFAULT_DESTINATION.lng,
  };

  const cacheKey = `v3:${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}->${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}`;
  const now = Date.now();
  const cached = SERVER_ROUTE_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now && cached.route.source !== 'estimated') {
    return {
      ...cached.route,
      originLabel: originLabel || cached.route.originLabel,
      destinationLabel: destinationLabel || cached.route.destinationLabel,
    };
  }

  const osmAlternatives = await fetchOsmRoadAlternatives(origin, destination);
  if (osmAlternatives.length > 0) {
    const primary = osmAlternatives[0];
    const routePayload: ComputedRouteResult = {
      originLabel: originLabel || 'Point de départ',
      destinationLabel: destinationLabel || 'Établissement CSSDA',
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
    return routePayload;
  }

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

          const result: ComputedRouteResult = {
            originLabel: originLabel || 'Point de départ',
            destinationLabel: destinationLabel || 'Établissement CSSDA',
            origin,
            destination,
            distanceKm,
            durationMinutes,
            encodedPolyline: firstRoute.polyline?.encodedPolyline ?? null,
            coordinates: [],
            alternatives: [],
            source: 'routes_api',
          };
          writeRouteCache(cacheKey, {
            route: result,
            expiresAt: now + CACHE_TTL_MS,
          });
          return result;
        }
      }
    } catch (err) {
      logger.warn('Google Routes API v2 computeRoutes fallback failed', {
        error: err,
      });
    }
  }

  const straightKm = computeHaversineKm(origin, destination);
  const roadKm = Math.round(straightKm * 1.24 * 10) / 10;
  const durationMinutes = estimateDrivingMinutes(roadKm);

  return {
    originLabel: originLabel || 'Point de départ',
    destinationLabel: destinationLabel || 'Établissement CSSDA',
    origin,
    destination,
    distanceKm: roadKm,
    durationMinutes,
    encodedPolyline: null,
    coordinates: [],
    alternatives: [],
    source: 'estimated',
  };
}
