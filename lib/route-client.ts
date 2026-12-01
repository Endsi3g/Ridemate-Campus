import type { PlannedRouteSummary } from '@/components/types';
import { getApiClient } from '@/lib/api/client';

const routeCache = new Map<string, PlannedRouteSummary>();
const inFlightRequests = new Map<string, Promise<PlannedRouteSummary | null>>();
const ROUTE_CACHE_STORAGE_KEY = 'ridemate_route_cache_v2';
const MAX_CACHED_ROUTES = 32;

function buildCacheKey(params: {
  originLabel?: string;
  destinationLabel?: string;
  originLat?: number | null;
  originLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
}): string {
  const o =
    params.originLat != null && params.originLng != null
      ? `${params.originLat.toFixed(4)},${params.originLng.toFixed(4)}`
      : (params.originLabel || '').trim().toLowerCase();
  const d =
    params.destinationLat != null && params.destinationLng != null
      ? `${params.destinationLat.toFixed(4)},${params.destinationLng.toFixed(4)}`
      : (params.destinationLabel || '').trim().toLowerCase();
  return `${o}->${d}`;
}

function hydratePersistedRoute(key: string): PlannedRouteSummary | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ROUTE_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, PlannedRouteSummary>;
    return parsed[key] ?? null;
  } catch {
    return null;
  }
}

function persistRoute(key: string, route: PlannedRouteSummary): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(ROUTE_CACHE_STORAGE_KEY);
    const parsed: Record<string, PlannedRouteSummary> = raw ? JSON.parse(raw) : {};
    parsed[key] = route;
    const keys = Object.keys(parsed);
    if (keys.length > MAX_CACHED_ROUTES) {
      delete parsed[keys[0]];
    }
    window.localStorage.setItem(ROUTE_CACHE_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchRealRoadRoute(params: {
  originLabel?: string;
  destinationLabel?: string;
  originLat?: number | null;
  originLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
}): Promise<PlannedRouteSummary | null> {
  const key = buildCacheKey(params);
  if (routeCache.has(key)) {
    return routeCache.get(key)!;
  }

  const persisted = hydratePersistedRoute(key);
  if (persisted) {
    routeCache.set(key, persisted);
    return persisted;
  }

  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key)!;
  }

  const promise = (async () => {
    try {
      const route = await getApiClient().planRoute(params);
      // Les tracés approximatifs (hors ligne) ne sont jamais mis en cache :
      // le prochain appel retente un vrai tracé routier.
      if (route && route.source !== 'estimated') {
        if (routeCache.size >= MAX_CACHED_ROUTES) {
          const oldestKey = routeCache.keys().next().value;
          if (oldestKey) routeCache.delete(oldestKey);
        }
        routeCache.set(key, route);
        persistRoute(key, route);
      }
      return route;
    } catch {
      return null;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, promise);
  return promise;
}

/**
 * Decodes a Google Routes encoded polyline string into GeoJSON [lng, lat] pairs.
 */
export function decodeEncodedPolylineToLngLat(
  encoded: string | null | undefined
): [number, number][] {
  if (!encoded) return [];
  const points: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push([lng / 1e5, lat / 1e5]);
  }
  return points;
}

export interface LiveTrackingMetrics {
  progress: number;
  remainingMinutes: number;
  remainingKm: number;
  elapsedMinutes: number;
  status: 'boarding' | 'en_route' | 'approaching' | 'arrived';
  etaLabel: string;
}

export function computeLiveTrackingMetrics(
  totalDurationMinutes: number,
  totalDistanceKm: number,
  progress: number,
  nowMs = Date.now()
): LiveTrackingMetrics {
  const clamped = Math.max(0, Math.min(1, progress));
  const safeDuration = Math.max(1, totalDurationMinutes);
  const safeDistance = Math.max(0.1, totalDistanceKm);

  const remainingMinutes = Math.max(0, Math.round(safeDuration * (1 - clamped)));
  const elapsedMinutes = Math.max(0, safeDuration - remainingMinutes);
  const remainingKm = Math.max(
    0,
    Math.round(safeDistance * (1 - clamped) * 10) / 10
  );

  let status: LiveTrackingMetrics['status'] = 'en_route';
  if (clamped <= 0.05) status = 'boarding';
  else if (clamped >= 0.99) status = 'arrived';
  else if (clamped >= 0.85) status = 'approaching';

  const arrivalDate = new Date(nowMs + remainingMinutes * 60_000);
  const etaLabel = `${String(arrivalDate.getHours()).padStart(2, '0')}:${String(
    arrivalDate.getMinutes()
  ).padStart(2, '0')}`;

  return {
    progress: clamped,
    remainingMinutes,
    remainingKm,
    elapsedMinutes,
    status,
    etaLabel,
  };
}

/**
 * Computes vehicle heading bearing (0–360 deg clockwise from North)
 * along a route polyline at a normalized progress [0..1].
 */
export function computeRouteBearing(
  coordinates: [number, number][],
  progress: number
): number {
  if (coordinates.length < 2) return 0;
  const clamped = Math.max(0, Math.min(1, progress));
  const scaled = clamped * (coordinates.length - 1);
  const idx = Math.min(coordinates.length - 2, Math.floor(scaled));
  const [lng1, lat1] = coordinates[idx];
  const [lng2, lat2] = coordinates[idx + 1];
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
