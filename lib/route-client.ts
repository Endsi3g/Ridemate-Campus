import type { PlannedRouteSummary } from '../components/types';

const routeCache = new Map<string, PlannedRouteSummary>();
const inFlightRequests = new Map<string, Promise<PlannedRouteSummary | null>>();

function makeRouteCacheKey(params: {
  originLat?: number | null;
  originLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
  originLabel?: string;
  destinationLabel?: string;
}): string {
  if (
    typeof params.originLat === 'number' &&
    typeof params.originLng === 'number' &&
    typeof params.destinationLat === 'number' &&
    typeof params.destinationLng === 'number'
  ) {
    return `${params.originLat.toFixed(4)},${params.originLng.toFixed(4)}->${params.destinationLat.toFixed(4)},${params.destinationLng.toFixed(4)}`;
  }
  return `${(params.originLabel || '').trim().toLowerCase()}->${(params.destinationLabel || '').trim().toLowerCase()}`;
}

export function getCachedRoadRoute(params: {
  originLat?: number | null;
  originLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
  originLabel?: string;
  destinationLabel?: string;
}): PlannedRouteSummary | null {
  return routeCache.get(makeRouteCacheKey(params)) ?? null;
}

/**
 * Fetches a real OpenStreetMap road-following driving route from /api/routes/plan,
 * deduplicating concurrent requests and caching results so hover previews and detail views
 * never draw straight lines through buildings.
 */
export async function fetchRealRoadRoute(params: {
  originLabel: string;
  destinationLabel: string;
  originLat?: number | null;
  originLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
}): Promise<PlannedRouteSummary | null> {
  const key = makeRouteCacheKey(params);
  const cached = routeCache.get(key);
  if (cached) return cached;

  const existing = inFlightRequests.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<PlannedRouteSummary | null> => {
    try {
      const res = await fetch('/api/routes/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.route) {
        routeCache.set(key, data.route as PlannedRouteSummary);
        return data.route as PlannedRouteSummary;
      }
      return null;
    } catch {
      return null;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, promise);
  return promise;
}

/** Haversine distance in km between two [lng, lat] points */
export function segmentDistanceKm(
  a: [number, number],
  b: [number, number]
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Computes live telemetry (remaining distance, remaining ETA minutes, and status phase)
 * for real-time vehicle tracking along a real OpenStreetMap road polyline.
 */
export function computeLiveTrackingMetrics(params: {
  progress: number;
  totalDistanceKm: number;
  totalDurationMinutes: number;
}): {
  progressPercent: number;
  remainingKm: number;
  remainingMinutes: number;
  phase: 'pickup' | 'en_route' | 'arriving' | 'arrived';
} {
  const clamped = Math.max(0, Math.min(1, params.progress));
  const remainingFraction = 1 - clamped;
  const remainingKm =
    Math.round(params.totalDistanceKm * remainingFraction * 10) / 10;
  const remainingMinutes = Math.max(
    0,
    Math.round(params.totalDurationMinutes * remainingFraction)
  );

  let phase: 'pickup' | 'en_route' | 'arriving' | 'arrived' = 'en_route';
  if (clamped < 0.08) phase = 'pickup';
  else if (clamped >= 0.99) phase = 'arrived';
  else if (clamped >= 0.85) phase = 'arriving';

  return {
    progressPercent: Math.round(clamped * 100),
    remainingKm,
    remainingMinutes,
    phase,
  };
}
