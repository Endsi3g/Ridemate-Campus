'use client';

import React, {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  Car,
  Clock,
  Loader2,
  MapPin,
  Navigation,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Star,
} from 'lucide-react';
import {
  Map as MapcnMap,
  MapControls,
  MapMarker,
  MapRoute,
  MarkerContent,
  MarkerLabel,
  MarkerPopup,
  MarkerTooltip,
  RouteMarker,
  RouteProgress,
  useMap as useMapcnMap,
} from '@/components/ui/map';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import type { Locale } from '../lib/ridemate-rules';
import {
  QUEBEC_CAMPUS_SPOTS,
  computeHaversineKm,
  estimateDrivingMinutes,
} from '../lib/ridemate-rules';
import { formatRideDate, formatRideTime24 } from '../lib/i18n';
import {
  computeLiveTrackingMetrics,
  fetchRealRoadRoute,
  getCachedRoadRoute,
} from '../lib/route-client';
import { getQuickDriverRating } from '../lib/driver-track-record';
import type {
  DriverReview,
  PlannedRouteSummary,
  PublicAuthor,
  RideOffer,
  RouteOption,
  ThemeMode,
} from './types';

// Section 8 Case A: Tier 1 global Maps JS API quota detection
let quotaListenersInstalled = false;
function installMapsQuotaListeners() {
  if (typeof window === 'undefined' || quotaListenersInstalled) return;
  quotaListenersInstalled = true;

  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };

  const origError = console.error;
  console.error = (...args: unknown[]) => {
    origError.apply(console, args);
    const msg = args.map((a) => String(a)).join(' ');
    if (
      msg.includes('OverQuotaMapError') ||
      msg.includes('QuotaExceededError')
    ) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  };
}

export function MapsQuotaBanner() {
  const [quotaReached, setQuotaReached] = useState(false);

  useEffect(() => {
    installMapsQuotaListeners();
    const handler = () => setQuotaReached(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  if (!quotaReached) return null;

  return (
    <div
      role="status"
      className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
    >
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  );
}

export function MapsProviderShell({
  apiKey,
  locale,
  children,
}: {
  apiKey: string;
  locale: Locale;
  children: React.ReactNode;
}) {
  useEffect(() => {
    installMapsQuotaListeners();
  }, []);

  if (!apiKey) {
    return <>{children}</>;
  }

  return (
    <APIProvider apiKey={apiKey} language={locale} region="CA">
      {children}
    </APIProvider>
  );
}

/** Graceful error boundary if WebGL2 is unavailable or a stale dev chunk triggers ChunkLoadError */
class MapErrorBoundary extends Component<
  { fallbackLabel: string; heightClass: string; children: React.ReactNode },
  { hasError: boolean; isChunkError: boolean; retryKey: number }
> {
  constructor(props: {
    fallbackLabel: string;
    heightClass: string;
    children: React.ReactNode;
  }) {
    super(props);
    this.state = { hasError: false, isChunkError: false, retryKey: 0 };
  }

  static getDerivedStateFromError(error: Error) {
    const msg = `${error?.name ?? ''} ${error?.message ?? ''}`.toLowerCase();
    const isChunkError =
      msg.includes('chunkloaderror') ||
      msg.includes('loading chunk') ||
      msg.includes("unexpected token '<'");
    return { hasError: true, isChunkError };
  }

  componentDidCatch(error: Error) {
    const msg = `${error?.name ?? ''} ${error?.message ?? ''}`.toLowerCase();
    const isChunkError =
      msg.includes('chunkloaderror') ||
      msg.includes('loading chunk') ||
      msg.includes("unexpected token '<'");
    if (isChunkError && typeof window !== 'undefined') {
      try {
        const key = 'ridemate_chunk_reload_once';
        if (!window.sessionStorage.getItem(key)) {
          window.sessionStorage.setItem(key, '1');
          window.location.reload();
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className={`w-full ${this.props.heightClass} rounded-2xl border border-border bg-surface flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-ink-soft`}
        >
          <p className="max-w-sm">{this.props.fallbackLabel}</p>
          <button
            type="button"
            onClick={() => {
              if (this.state.isChunkError && typeof window !== 'undefined') {
                window.location.reload();
              } else {
                this.setState((s) => ({
                  hasError: false,
                  isChunkError: false,
                  retryKey: s.retryKey + 1,
                }));
              }
            }}
            className="min-h-[38px] px-4 py-1.5 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-xs font-semibold transition-colors"
          >
            Recharger la carte
          </button>
        </div>
      );
    }
    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

/** Center coordinates for Greater Montreal in [longitude, latitude] order */
const MONTREAL_CENTER_LNG_LAT: [number, number] = [-73.587, 45.512];

/** Decode Google Encoded Polyline Algorithm format into [lng, lat] pairs */
export function decodeEncodedPolylineToLngLat(
  encoded: string
): [number, number][] {
  const path: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    path.push([lng / 1e5, lat / 1e5]);
  }
  return path;
}

/** Automatically fits the MapLibre camera to a set of [lng, lat] coordinates */
function FitBoundsToCoords({
  coordinates,
  padding = 56,
}: {
  coordinates: [number, number][];
  padding?: number;
}) {
  const { map, isLoaded } = useMapcnMap();
  const boundsKey = useMemo(() => {
    if (coordinates.length === 0) return '';
    const first = coordinates[0];
    const last = coordinates[coordinates.length - 1];
    return `${coordinates.length}:${first[0].toFixed(4)},${first[1].toFixed(4)}:${last[0].toFixed(4)},${last[1].toFixed(4)}`;
  }, [coordinates]);

  useEffect(() => {
    if (!map || !isLoaded || coordinates.length === 0) return;

    if (coordinates.length === 1) {
      map.flyTo({ center: coordinates[0], zoom: 13, duration: 450 });
      return;
    }

    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;

    for (const [lng, lat] of coordinates) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    if (
      Number.isFinite(minLng) &&
      Number.isFinite(maxLng) &&
      Number.isFinite(minLat) &&
      Number.isFinite(maxLat)
    ) {
      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding, maxZoom: 13.8, duration: 450 }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, isLoaded, boundsKey, padding]);

  return null;
}

/**
 * Interactive Offers Map built with mapcn (MapLibre GL + CARTO basemap)
 * Fetches real OpenStreetMap road routes for hovered/selected rides — NEVER draws straight lines!
 */
export function CampusOffersMap({
  offers,
  locale,
  theme = 'light',
  onSelectOffer,
  onViewDriver,
  customReviews = [],
  highlightedOfferId = null,
  heightClass = 'h-[480px]',
}: {
  offers: RideOffer[];
  locale: Locale;
  theme?: ThemeMode;
  mapsApiKey?: string;
  onSelectOffer: (offer: RideOffer) => void;
  onViewDriver?: (author: PublicAuthor) => void;
  customReviews?: DriverReview[];
  highlightedOfferId?: number | null;
  heightClass?: string;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [cachedRoadCoords, setCachedRoadCoords] = useState<
    Record<number, [number, number][]>
  >({});
  const [routeMeta, setRouteMeta] = useState<
    Record<number, { distanceKm: number; durationMinutes: number }>
  >({});
  const [loadingRouteId, setLoadingRouteId] = useState<number | null>(null);

  const effectiveSelectedId = highlightedOfferId ?? selectedId;

  const mappableOffers = useMemo(
    () =>
      offers.filter(
        (o) =>
          typeof o.departureLat === 'number' &&
          typeof o.departureLng === 'number'
      ),
    [offers]
  );

  const activeOffer = useMemo(
    () => mappableOffers.find((o) => o.id === effectiveSelectedId) ?? null,
    [mappableOffers, effectiveSelectedId]
  );

  // Pre-warm the first 5 visible offers with real OpenStreetMap routes in the background
  useEffect(() => {
    let active = true;
    const warmOffers = mappableOffers.slice(0, 6);
    const run = async () => {
      for (const offer of warmOffers) {
        if (!active) break;
        if (
          typeof offer.departureLat !== 'number' ||
          typeof offer.departureLng !== 'number' ||
          typeof offer.destinationLat !== 'number' ||
          typeof offer.destinationLng !== 'number'
        ) {
          continue;
        }
        const route = await fetchRealRoadRoute({
          originLabel: offer.departure,
          destinationLabel: offer.destination,
          originLat: offer.departureLat,
          originLng: offer.departureLng,
          destinationLat: offer.destinationLat,
          destinationLng: offer.destinationLng,
        });
        if (active && route?.coordinates && route.coordinates.length >= 2) {
          setCachedRoadCoords((prev) =>
            prev[offer.id] ? prev : { ...prev, [offer.id]: route.coordinates! }
          );
          setRouteMeta((prev) =>
            prev[offer.id]
              ? prev
              : {
                  ...prev,
                  [offer.id]: {
                    distanceKm: route.distanceKm,
                    durationMinutes: route.durationMinutes,
                  },
                }
          );
        }
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [mappableOffers]);

  // Ensure hovered / selected offer fetches its real OpenStreetMap street path immediately
  useEffect(() => {
    if (!activeOffer) return;
    if (cachedRoadCoords[activeOffer.id]?.length >= 2) return;

    const memCached = getCachedRoadRoute({
      originLabel: activeOffer.departure,
      destinationLabel: activeOffer.destination,
      originLat: activeOffer.departureLat,
      originLng: activeOffer.departureLng,
      destinationLat: activeOffer.destinationLat,
      destinationLng: activeOffer.destinationLng,
    });
    if (memCached?.coordinates && memCached.coordinates.length >= 2) {
      queueMicrotask(() => {
        setCachedRoadCoords((prev) => ({
          ...prev,
          [activeOffer.id]: memCached.coordinates!,
        }));
        setRouteMeta((prev) => ({
          ...prev,
          [activeOffer.id]: {
            distanceKm: memCached.distanceKm,
            durationMinutes: memCached.durationMinutes,
          },
        }));
      });
      return;
    }

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setLoadingRouteId(activeOffer.id);
    });
    void fetchRealRoadRoute({
      originLabel: activeOffer.departure,
      destinationLabel: activeOffer.destination,
      originLat: activeOffer.departureLat,
      originLng: activeOffer.departureLng,
      destinationLat: activeOffer.destinationLat,
      destinationLng: activeOffer.destinationLng,
    }).then((route) => {
      if (cancelled) return;
      setLoadingRouteId((prev) => (prev === activeOffer.id ? null : prev));
      if (route?.coordinates && route.coordinates.length >= 2) {
        setCachedRoadCoords((prev) => ({
          ...prev,
          [activeOffer.id]: route.coordinates!,
        }));
        setRouteMeta((prev) => ({
          ...prev,
          [activeOffer.id]: {
            distanceKm: route.distanceKm,
            durationMinutes: route.durationMinutes,
          },
        }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeOffer, cachedRoadCoords]);

  // ONLY render real OpenStreetMap street paths (never a straight line across buildings!)
  const previewRouteCoords = useMemo<[number, number][]>(() => {
    if (!activeOffer) return [];
    return cachedRoadCoords[activeOffer.id] ?? [];
  }, [activeOffer, cachedRoadCoords]);

  const activeMeta = activeOffer ? routeMeta[activeOffer.id] ?? null : null;

  const allPinCoords = useMemo<[number, number][]>(() => {
    if (previewRouteCoords.length >= 2) {
      return previewRouteCoords;
    }
    return mappableOffers.map((o) => [o.departureLng!, o.departureLat!]);
  }, [mappableOffers, previewRouteCoords]);

  return (
    <MapErrorBoundary
      heightClass={heightClass}
      fallbackLabel={
        locale === 'fr'
          ? 'La carte interactive nécessite WebGL2 dans votre navigateur.'
          : 'Interactive map requires WebGL2 support in your browser.'
      }
    >
      <div className="rounded-2xl border border-border overflow-hidden bg-surface shadow-xs">
        <div className={`relative w-full ${heightClass}`}>
          <MapcnMap
            theme={theme}
            center={MONTREAL_CENTER_LNG_LAT}
            zoom={10.8}
          >
            <MapControls position="bottom-right" showZoom showCompass showLocate />
            {allPinCoords.length > 0 && (
              <FitBoundsToCoords coordinates={allPinCoords} padding={48} />
            )}

            {/* Real OpenStreetMap road preview on hover or pin click */}
            {previewRouteCoords.length >= 2 && activeOffer && (
              <MapRoute
                id={`offer-osm-preview-${activeOffer.id}`}
                coordinates={previewRouteCoords}
                color={theme === 'dark' ? '#FF7A2F' : '#C2410C'}
                width={4.5}
                opacity={0.94}
                interactive={false}
              >
                <RouteMarker at="end">
                  <MarkerContent>
                    <div className="flex size-6 items-center justify-center rounded-full border-2 border-white bg-[#1A1D21] text-[11px] font-bold text-white shadow-md">
                      B
                    </div>
                  </MarkerContent>
                  <MarkerTooltip>{activeOffer.destination}</MarkerTooltip>
                </RouteMarker>
              </MapRoute>
            )}

            {mappableOffers.map((offer) => {
              const isHighlighted = effectiveSelectedId === offer.id;
              const stats = getQuickDriverRating(offer.author, customReviews);
              return (
                <MapMarker
                  key={offer.id}
                  longitude={offer.departureLng!}
                  latitude={offer.departureLat!}
                  onClick={() => setSelectedId(offer.id)}
                >
                  <MarkerContent>
                    <div
                      className={cn(
                        'flex items-center gap-1 rounded-full border-2 border-white px-2.5 py-1 text-[11px] font-bold text-white shadow-md transition-transform',
                        isHighlighted
                          ? 'bg-[#EA580C] scale-110 ring-2 ring-[#C2410C]/40'
                          : 'bg-[#C2410C] hover:scale-105'
                      )}
                    >
                      <Car className="size-3 shrink-0" />
                      <span>{offer.seats}</span>
                    </div>
                  </MarkerContent>

                  <MarkerTooltip>
                    <span className="font-semibold">{offer.departure}</span> →{' '}
                    {offer.destination}
                  </MarkerTooltip>

                  <MarkerPopup
                    closeButton
                    className="w-[262px] bg-surface border-border text-ink"
                  >
                    <div className="space-y-1.5 pr-4">
                      <p className="text-[11px] font-mono tabular-nums text-brand font-semibold">
                        {formatRideDate(offer.departureTime, locale)} ·{' '}
                        {formatRideTime24(offer.departureTime, locale)}
                      </p>
                      <p className="font-display text-sm font-semibold text-ink leading-snug">
                        {offer.departure}
                      </p>
                      <p className="text-xs text-ink-soft">
                        → {offer.destination}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        {onViewDriver ? (
                          <button
                            type="button"
                            onClick={() => onViewDriver(offer.author)}
                            className="text-xs font-semibold text-ink hover:text-brand hover:underline inline-flex items-center gap-1 truncate"
                          >
                            <span>{offer.author.firstName}</span>
                            <span className="inline-flex items-center gap-0.5 text-highlight font-mono">
                              <Star className="w-3 h-3 fill-highlight text-highlight" />
                              {stats.rating.toFixed(1)}
                            </span>
                          </button>
                        ) : (
                          <span className="text-xs text-ink-soft">
                            {offer.author.firstName} · ★ {stats.rating.toFixed(1)}
                          </span>
                        )}
                        <span className="text-[11px] text-ink-soft truncate">
                          {offer.author.schoolName}
                        </span>
                      </div>
                      {offer.vehicleModel && (
                        <p className="text-[11px] text-ink font-medium flex items-center gap-1">
                          <Car className="size-3 text-brand shrink-0" />
                          <span>{offer.vehicleModel}</span>
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectOffer(offer)}
                        className="mt-2 w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg transition-colors"
                      >
                        {locale === 'fr'
                          ? 'Voir le trajet & contacter →'
                          : 'View ride & contact →'}
                      </button>
                    </div>
                  </MarkerPopup>
                </MapMarker>
              );
            })}
          </MapcnMap>

          {/* Subtle Top-Left Route Status Badge */}
          {activeOffer && (
            <div className="absolute top-3 left-3 z-10 max-w-[270px] rounded-xl border border-border bg-surface/95 px-3 py-2 shadow-md backdrop-blur-sm text-xs">
              <div className="flex items-center gap-2">
                {loadingRouteId === activeOffer.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-brand animate-spin shrink-0" />
                    <span className="text-ink font-medium">
                      {locale === 'fr'
                        ? 'Tracé routier OpenStreetMap…'
                        : 'Loading OpenStreetMap road route…'}
                    </span>
                  </>
                ) : (
                  <>
                    <Navigation className="w-3.5 h-3.5 text-brand shrink-0" />
                    <span className="font-semibold text-ink truncate">
                      {activeOffer.departure}
                    </span>
                  </>
                )}
              </div>
              {activeMeta && (
                <p className="mt-0.5 text-[11px] text-ink-soft font-mono tabular-nums">
                  {activeMeta.durationMinutes} min · {activeMeta.distanceKm} km (OSM)
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </MapErrorBoundary>
  );
}

/**
 * Interactive Ride Detail Map built with mapcn (MapLibre GL + MapRoute + RouteProgress + Live Tracking)
 * Always displays the real OpenStreetMap street path (never straight lines) with interactive
 * real-time live trip tracking playback.
 */
export function RideDetailMap({
  offer,
  locale,
  theme = 'light',
  heightClass = 'h-[420px]',
  encodedPolyline = null,
  routeCoordinates = null,
  routeDistanceKm = null,
  routeDurationMin = null,
  routeLoading = false,
}: {
  offer: RideOffer;
  locale: Locale;
  theme?: ThemeMode;
  heightClass?: string;
  mapsApiKey?: string;
  encodedPolyline?: string | null;
  routeCoordinates?: [number, number][] | null;
  routeDistanceKm?: number | null;
  routeDurationMin?: number | null;
  routeLoading?: boolean;
}) {
  const [liveTracking, setLiveTracking] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [progress, setProgress] = useState(0);

  const hasDep =
    typeof offer.departureLat === 'number' &&
    typeof offer.departureLng === 'number';
  const hasDest =
    typeof offer.destinationLat === 'number' &&
    typeof offer.destinationLng === 'number';

  // ONLY render genuine road geometry (never draw a 2-point straight line across buildings)
  const polylineCoords = useMemo<[number, number][]>(() => {
    if (routeCoordinates && routeCoordinates.length >= 2) {
      return routeCoordinates;
    }
    if (encodedPolyline) {
      return decodeEncodedPolylineToLngLat(encodedPolyline);
    }
    return [];
  }, [routeCoordinates, encodedPolyline]);

  // Smooth real-time tracking playback along the actual OpenStreetMap road geometry
  useEffect(() => {
    if (!liveTracking || polylineCoords.length < 2) return;
    const stepDelta = speedMultiplier === 2 ? 0.022 : 0.011;
    const interval = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 1) return 0.04;
        return Math.min(1, Number((prev + stepDelta).toFixed(3)));
      });
    }, 180);
    return () => window.clearInterval(interval);
  }, [liveTracking, polylineCoords.length, speedMultiplier]);

  const fallbackKm =
    hasDep && hasDest
      ? Math.round(
          computeHaversineKm(
            { lat: offer.departureLat!, lng: offer.departureLng! },
            { lat: offer.destinationLat!, lng: offer.destinationLng! }
          ) *
            1.24 *
            10
        ) / 10
      : 12;

  const totalKm = routeDistanceKm ?? fallbackKm;
  const totalMin = routeDurationMin ?? estimateDrivingMinutes(totalKm);
  const telemetry = computeLiveTrackingMetrics({
    progress,
    totalDistanceKm: totalKm,
    totalDurationMinutes: totalMin,
  });

  const phaseLabel =
    locale === 'fr'
      ? telemetry.phase === 'pickup'
        ? 'Départ du point de rencontre'
        : telemetry.phase === 'arrived'
          ? 'Arrivé au campus'
          : telemetry.phase === 'arriving'
            ? 'Arrivée imminente au campus'
            : 'En route sur le corridor'
      : telemetry.phase === 'pickup'
        ? 'Departing pickup hub'
        : telemetry.phase === 'arrived'
          ? 'Arrived at campus'
          : telemetry.phase === 'arriving'
            ? 'Approaching campus drop-off'
            : 'En route along corridor';

  const initialCenter: [number, number] = hasDep
    ? [offer.departureLng!, offer.departureLat!]
    : hasDest
      ? [offer.destinationLng!, offer.destinationLat!]
      : MONTREAL_CENTER_LNG_LAT;

  const fitTarget = useMemo<[number, number][]>(() => {
    if (polylineCoords.length >= 2) return polylineCoords;
    const pts: [number, number][] = [];
    if (hasDep) pts.push([offer.departureLng!, offer.departureLat!]);
    if (hasDest) pts.push([offer.destinationLng!, offer.destinationLat!]);
    return pts;
  }, [
    polylineCoords,
    hasDep,
    hasDest,
    offer.departureLng,
    offer.departureLat,
    offer.destinationLng,
    offer.destinationLat,
  ]);

  const primaryHex = theme === 'dark' ? '#FF7A2F' : '#C2410C';

  return (
    <MapErrorBoundary
      heightClass={heightClass}
      fallbackLabel={
        locale === 'fr'
          ? 'Carte du trajet indisponible sur cet appareil.'
          : 'Route map unavailable on this device.'
      }
    >
      <div className="rounded-2xl border border-border overflow-hidden bg-surface">
        <div className={`relative w-full ${heightClass}`}>
          <MapcnMap
            theme={theme}
            center={initialCenter}
            zoom={11.5}
            loading={routeLoading && polylineCoords.length === 0}
          >
            <MapControls position="bottom-right" showZoom showCompass showFullscreen />
            {fitTarget.length > 0 && (
              <FitBoundsToCoords coordinates={fitTarget} padding={52} />
            )}

            {polylineCoords.length >= 2 ? (
              <MapRoute
                id={`ride-detail-${offer.id}`}
                coordinates={polylineCoords}
                active={true}
                progress={progress}
                activeColor="#8E97A2"
                activeWidth={4.5}
                activeOpacity={0.5}
                activeDashArray={[1.5, 1.5]}
              >
                <RouteProgress color={primaryHex} width={5.5} opacity={1} />

                <RouteMarker at="start">
                  <MarkerContent>
                    <div className="flex size-7 items-center justify-center rounded-full border-2 border-white bg-[#C2410C] text-[11px] font-bold text-white shadow-md">
                      A
                    </div>
                  </MarkerContent>
                  <MarkerTooltip>{offer.departure}</MarkerTooltip>
                </RouteMarker>

                <RouteMarker at="progress">
                  <MarkerContent>
                    <div
                      className={cn(
                        'grid size-8 place-items-center rounded-full bg-[#1A1D21] shadow-lg ring-2 ring-white',
                        liveTracking && 'ring-[#FF7A2F]'
                      )}
                    >
                      <Car className="size-4 text-white" />
                    </div>
                    <MarkerLabel
                      position="top"
                      className="bg-surface/95 border border-border text-ink rounded-md px-2 py-0.5 tabular-nums shadow-sm font-semibold"
                    >
                      {liveTracking
                        ? `${telemetry.remainingMinutes} min`
                        : `${telemetry.progressPercent}%`}
                    </MarkerLabel>
                  </MarkerContent>
                </RouteMarker>

                <RouteMarker at="end">
                  <MarkerContent>
                    <div className="flex size-7 items-center justify-center rounded-full border-2 border-white bg-[#1A1D21] text-[11px] font-bold text-white shadow-md">
                      B
                    </div>
                  </MarkerContent>
                  <MarkerTooltip>{offer.destination}</MarkerTooltip>
                </RouteMarker>
              </MapRoute>
            ) : (
              <>
                {hasDep && (
                  <MapMarker
                    longitude={offer.departureLng!}
                    latitude={offer.departureLat!}
                  >
                    <MarkerContent>
                      <div className="flex size-7 items-center justify-center rounded-full border-2 border-white bg-[#C2410C] text-[11px] font-bold text-white shadow-md">
                        A
                      </div>
                    </MarkerContent>
                    <MarkerTooltip>{offer.departure}</MarkerTooltip>
                  </MapMarker>
                )}
                {hasDest && (
                  <MapMarker
                    longitude={offer.destinationLng!}
                    latitude={offer.destinationLat!}
                  >
                    <MarkerContent>
                      <div className="flex size-7 items-center justify-center rounded-full border-2 border-white bg-[#1A1D21] text-[11px] font-bold text-white shadow-md">
                        B
                      </div>
                    </MarkerContent>
                    <MarkerTooltip>{offer.destination}</MarkerTooltip>
                  </MapMarker>
                )}
              </>
            )}
          </MapcnMap>

          {/* Top-Left Live Tracking Status Badge */}
          <div className="absolute top-3 left-3 z-10 rounded-xl border border-border bg-surface/95 px-3.5 py-2.5 shadow-md backdrop-blur-sm">
            <div className="flex items-center gap-2 text-xs">
              <Radio
                className={cn(
                  'w-3.5 h-3.5 shrink-0',
                  liveTracking ? 'text-success animate-pulse' : 'text-brand'
                )}
              />
              <span className="font-semibold text-ink">{phaseLabel}</span>
            </div>
            <p className="text-[11px] text-ink-soft font-mono tabular-nums mt-0.5">
              {locale === 'fr' ? 'Restant :' : 'Remaining:'}{' '}
              <strong className="text-ink">
                {telemetry.remainingKm} km · {telemetry.remainingMinutes} min
              </strong>
            </p>
          </div>
        </div>

        {/* Real-Time Tracking Controls Bar */}
        <div className="px-4 sm:px-5 py-3.5 bg-bg border-t border-border space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (progress >= 0.99) setProgress(0);
                  setLiveTracking((v) => !v);
                }}
                disabled={polylineCoords.length < 2}
                className={cn(
                  'min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50',
                  liveTracking
                    ? 'bg-success text-white hover:opacity-95'
                    : 'bg-brand hover:bg-brand-hover text-brand-fg'
                )}
              >
                {liveTracking ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>
                      {locale === 'fr'
                        ? 'Suivi en direct (Pause)'
                        : 'Live tracking (Pause)'}
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>
                      {locale === 'fr'
                        ? 'Suivre le trajet en temps réel'
                        : 'Track trip in real time'}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSpeedMultiplier((s) => (s === 1 ? 2 : 1))}
                aria-label={locale === 'fr' ? 'Vitesse de simulation' : 'Tracking speed'}
                className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-border bg-surface hover:border-brand text-xs font-mono font-semibold text-ink transition-colors"
              >
                {speedMultiplier}×
              </button>

              {progress > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLiveTracking(false);
                    setProgress(0);
                  }}
                  aria-label={locale === 'fr' ? 'Réinitialiser le suivi' : 'Reset tracking'}
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-border bg-surface hover:border-brand text-ink-soft hover:text-ink flex items-center justify-center transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-ink tabular-nums">
              <Clock className="w-3.5 h-3.5 text-brand" />
              <span>
                {totalKm} km · {totalMin} min
              </span>
            </span>
          </div>

          {polylineCoords.length >= 2 && (
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-semibold text-brand">A</span>
              <Slider
                value={[progress]}
                onValueChange={(vals) => {
                  const next = Array.isArray(vals) ? vals[0] : Number(vals);
                  if (Number.isFinite(next)) {
                    setLiveTracking(false);
                    setProgress(next);
                  }
                }}
                min={0}
                max={1}
                step={0.01}
                aria-label={
                  locale === 'fr'
                    ? 'Position en temps réel sur l’itinéraire'
                    : 'Live vehicle position along route'
                }
              />
              <span className="text-[11px] font-semibold text-highlight">B</span>
              <span className="text-[11px] font-mono tabular-nums text-ink-soft w-9 text-right">
                {telemetry.progressPercent}%
              </span>
            </div>
          )}
        </div>
      </div>
    </MapErrorBoundary>
  );
}

/**
 * Full Interactive Trip Planner Map built with mapcn:
 * - Real MapLibre GL + OpenStreetMap road routing (never straight lines)
 * - Multi-route selector (OSRM alternatives with active highlight)
 * - Real-time live tracking Play/Pause + RouteProgress + Car RouteMarker + Slider
 * - Clickable matching student ride markers with driver ratings & dedicated ride link
 */
export function TripPlannerMap({
  route,
  matchingOffers,
  locale,
  theme = 'light',
  loading = false,
  heightClass = 'h-[480px] lg:h-[580px]',
  customReviews = [],
  onSelectOffer,
  onViewDriver,
}: {
  route: PlannedRouteSummary | null;
  matchingOffers: RideOffer[];
  locale: Locale;
  theme?: ThemeMode;
  mapsApiKey?: string;
  loading?: boolean;
  heightClass?: string;
  customReviews?: DriverReview[];
  onSelectOffer: (offer: RideOffer) => void;
  onViewDriver?: (author: PublicAuthor) => void;
}) {
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [liveTracking, setLiveTracking] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);

  const routeOptions = useMemo<RouteOption[]>(() => {
    if (!route) return [];
    if (route.alternatives && route.alternatives.length > 0) {
      return route.alternatives.filter((a) => a.coordinates.length >= 2);
    }
    if (route.coordinates && route.coordinates.length >= 2) {
      return [
        {
          coordinates: route.coordinates,
          distanceKm: route.distanceKm,
          durationMinutes: route.durationMinutes,
        },
      ];
    }
    if (route.encodedPolyline) {
      const decoded = decodeEncodedPolylineToLngLat(route.encodedPolyline);
      if (decoded.length >= 2) {
        return [
          {
            coordinates: decoded,
            distanceKm: route.distanceKm,
            durationMinutes: route.durationMinutes,
          },
        ];
      }
    }
    return [];
  }, [route]);

  const safeSelectedIdx =
    selectedRouteIndex < routeOptions.length ? selectedRouteIndex : 0;
  const activeOption = routeOptions[safeSelectedIdx] ?? null;

  // Smooth real-time vehicle tracking along the selected OpenStreetMap road route
  useEffect(() => {
    if (!liveTracking || !activeOption) return;
    const stepDelta = speedMultiplier === 2 ? 0.022 : 0.011;
    const interval = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 1) return 0.03;
        return Math.min(1, Number((prev + stepDelta).toFixed(3)));
      });
    }, 180);
    return () => window.clearInterval(interval);
  }, [liveTracking, activeOption, speedMultiplier]);

  const fitCoords = useMemo<[number, number][]>(() => {
    if (activeOption && activeOption.coordinates.length >= 2) {
      return activeOption.coordinates;
    }
    if (route) {
      return [
        [route.origin.lng, route.origin.lat],
        [route.destination.lng, route.destination.lat],
      ];
    }
    return [MONTREAL_CENTER_LNG_LAT];
  }, [activeOption, route]);

  const mappableOffers = useMemo(
    () =>
      matchingOffers.filter(
        (o) =>
          typeof o.departureLat === 'number' &&
          typeof o.departureLng === 'number'
      ),
    [matchingOffers]
  );

  const liveMetrics = activeOption
    ? computeLiveTrackingMetrics({
        progress,
        totalDistanceKm: activeOption.distanceKm,
        totalDurationMinutes: activeOption.durationMinutes,
      })
    : null;

  const primaryHex = theme === 'dark' ? '#FF7A2F' : '#C2410C';

  return (
    <MapErrorBoundary
      heightClass={heightClass}
      fallbackLabel={
        locale === 'fr'
          ? 'La carte interactive nécessite WebGL2 dans votre navigateur.'
          : 'Interactive map requires WebGL2 support in your browser.'
      }
    >
      <div className="rounded-3xl border border-border overflow-hidden bg-surface shadow-xs">
        <div className={`relative w-full ${heightClass}`}>
          <MapcnMap
            theme={theme}
            center={MONTREAL_CENTER_LNG_LAT}
            zoom={11}
            loading={loading}
          >
            <MapControls
              position="bottom-right"
              showZoom
              showCompass
              showLocate
              showFullscreen
            />

            {fitCoords.length >= 2 && (
              <FitBoundsToCoords coordinates={fitCoords} padding={56} />
            )}

            {/* Real OpenStreetMap Alternative & Active Driving Routes */}
            {routeOptions.map((opt, idx) => {
              const isActive = idx === safeSelectedIdx;
              return (
                <MapRoute
                  key={`planner-route-${idx}-${opt.distanceKm}`}
                  id={`planner-route-${idx}`}
                  coordinates={opt.coordinates}
                  active={isActive}
                  progress={isActive ? progress : undefined}
                  color="#94a3b8"
                  width={4.5}
                  opacity={0.45}
                  activeColor="#8E97A2"
                  activeWidth={5}
                  activeOpacity={0.6}
                  activeDashArray={[1.5, 1.5]}
                  onClick={() => setSelectedRouteIndex(idx)}
                >
                  {isActive && (
                    <>
                      <RouteProgress color={primaryHex} width={5.5} opacity={1} />

                      <RouteMarker at="start">
                        <MarkerContent>
                          <div className="flex size-7 items-center justify-center rounded-full border-2 border-white bg-[#C2410C] text-[11px] font-bold text-white shadow-md">
                            A
                          </div>
                        </MarkerContent>
                        <MarkerTooltip>
                          {route?.originLabel || 'Départ'}
                        </MarkerTooltip>
                      </RouteMarker>

                      <RouteMarker at="progress">
                        <MarkerContent>
                          <div
                            className={cn(
                              'grid size-8 place-items-center rounded-full bg-[#1A1D21] shadow-md ring-2 ring-white',
                              liveTracking && 'ring-[#FF7A2F]'
                            )}
                          >
                            <Car className="size-4 text-white" />
                          </div>
                          <MarkerLabel
                            position="top"
                            className="bg-surface/95 border border-border text-ink rounded-md px-1.5 py-0.5 tabular-nums shadow-sm font-semibold"
                          >
                            {liveTracking && liveMetrics
                              ? `${liveMetrics.remainingMinutes} min`
                              : `${Math.round(progress * 100)}%`}
                          </MarkerLabel>
                        </MarkerContent>
                      </RouteMarker>

                      <RouteMarker at="end">
                        <MarkerContent>
                          <div className="flex size-7 items-center justify-center rounded-full border-2 border-white bg-[#1A1D21] text-[11px] font-bold text-white shadow-md">
                            B
                          </div>
                        </MarkerContent>
                        <MarkerTooltip>
                          {route?.destinationLabel || 'Campus'}
                        </MarkerTooltip>
                      </RouteMarker>
                    </>
                  )}
                </MapRoute>
              );
            })}

            {/* Matching Student Ride Markers */}
            {mappableOffers.map((offer) => {
              const stats = getQuickDriverRating(offer.author, customReviews);
              return (
                <MapMarker
                  key={`match-${offer.id}`}
                  longitude={offer.departureLng!}
                  latitude={offer.departureLat!}
                >
                  <MarkerContent>
                    <div className="flex size-6 items-center justify-center rounded-full border-2 border-white bg-[#E07A3F] text-[10px] font-bold text-white shadow-md hover:scale-110 transition-transform">
                      {offer.seats}
                    </div>
                  </MarkerContent>
                  <MarkerTooltip>
                    {offer.author.firstName} (★ {stats.rating.toFixed(1)}) ·{' '}
                    {offer.departure}
                  </MarkerTooltip>
                  <MarkerPopup
                    closeButton
                    className="w-[248px] bg-surface border-border text-ink"
                  >
                    <div className="space-y-1.5 pr-4">
                      <p className="text-[11px] font-mono text-brand font-semibold">
                        {formatRideDate(offer.departureTime, locale)} ·{' '}
                        {formatRideTime24(offer.departureTime, locale)}
                      </p>
                      <p className="font-display text-xs font-semibold text-ink">
                        {offer.departure} → {offer.destination}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        {onViewDriver ? (
                          <button
                            type="button"
                            onClick={() => onViewDriver(offer.author)}
                            className="font-semibold text-ink hover:text-brand hover:underline inline-flex items-center gap-1"
                          >
                            <span>{offer.author.firstName}</span>
                            <span className="inline-flex items-center gap-0.5 text-highlight font-mono">
                              <Star className="w-3 h-3 fill-highlight text-highlight" />
                              {stats.rating.toFixed(1)}
                            </span>
                          </button>
                        ) : (
                          <span className="text-ink-soft">
                            {offer.author.firstName} · ★ {stats.rating.toFixed(1)}
                          </span>
                        )}
                        {offer.vehicleModel && (
                          <span className="text-[11px] text-ink-soft truncate">
                            {offer.vehicleModel}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectOffer(offer)}
                        className="mt-1.5 w-full min-h-[36px] px-3 py-1.5 text-xs font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg"
                      >
                        {locale === 'fr'
                          ? 'Voir le trajet & contacter →'
                          : 'View ride & contact →'}
                      </button>
                    </div>
                  </MarkerPopup>
                </MapMarker>
              );
            })}
          </MapcnMap>

          {/* Top-Left Route Options Selector */}
          {routeOptions.length > 0 && (
            <div
              role="radiogroup"
              aria-label={
                locale === 'fr' ? 'Options d’itinéraire' : 'Route options'
              }
              className="absolute top-3 left-3 z-10 w-60 space-y-1 rounded-2xl border border-border bg-surface/95 p-2 shadow-md backdrop-blur-sm"
            >
              <div className="px-2 pt-0.5 pb-1 flex items-center gap-1.5 text-[11px] font-semibold text-ink-soft">
                <Navigation className="size-3.5 text-brand" />
                <span>
                  {routeOptions.length > 1
                    ? locale === 'fr'
                      ? 'Itinéraires OpenStreetMap'
                      : 'OpenStreetMap routes'
                    : locale === 'fr'
                      ? 'Itinéraire routier OSM'
                      : 'OSM road route'}
                </span>
              </div>
              {routeOptions.map((opt, idx) => {
                const isActive = idx === safeSelectedIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => setSelectedRouteIndex(idx)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-colors',
                      isActive ? 'bg-surface-muted' : 'hover:bg-bg'
                    )}
                  >
                    <span
                      className="h-4 w-1 shrink-0 rounded-full"
                      style={{
                        backgroundColor: primaryHex,
                        opacity: isActive ? 1 : 0.3,
                      }}
                    />
                    <span
                      className={cn(
                        'text-xs font-semibold tabular-nums',
                        isActive ? 'text-ink' : 'text-ink-soft'
                      )}
                    >
                      {opt.durationMinutes} min
                    </span>
                    <span className="ml-auto text-[11px] text-ink-soft font-mono tabular-nums">
                      {opt.distanceKm} km
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Bottom-Left Amplified Real-Time Tracking + Speed Toggle + Slider */}
          {activeOption && liveMetrics && (
            <div className="absolute bottom-3 left-3 z-10 min-w-[296px] max-w-[360px] rounded-2xl border border-border bg-surface/95 p-3.5 shadow-md backdrop-blur-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (progress >= 0.99) setProgress(0);
                      setLiveTracking((v) => !v);
                    }}
                    className={cn(
                      'min-h-[34px] px-3 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors',
                      liveTracking
                        ? 'bg-success text-white hover:opacity-95'
                        : 'bg-brand text-brand-fg hover:bg-brand-hover'
                    )}
                  >
                    {liveTracking ? (
                      <>
                        <Pause className="w-3 h-3 shrink-0" />
                        <span>
                          {locale === 'fr' ? 'En direct' : 'Live'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 shrink-0" />
                        <span>
                          {locale === 'fr' ? 'Suivi temps réel' : 'Live track'}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSpeedMultiplier((s) => (s === 1 ? 2 : 1))}
                    aria-label={locale === 'fr' ? 'Vitesse de suivi' : 'Tracking speed'}
                    className="min-h-[34px] px-2 py-1 rounded-xl border border-border bg-bg text-[11px] font-mono font-semibold text-ink hover:border-brand transition-colors"
                  >
                    {speedMultiplier}×
                  </button>

                  {progress > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setLiveTracking(false);
                        setProgress(0);
                      }}
                      aria-label={locale === 'fr' ? 'Réinitialiser' : 'Reset'}
                      className="min-h-[34px] min-w-[34px] rounded-xl border border-border bg-bg text-ink-soft hover:text-ink flex items-center justify-center transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <span className="text-[11px] text-ink font-mono tabular-nums font-semibold whitespace-nowrap shrink-0">
                  {liveMetrics.remainingKm} km · {liveMetrics.remainingMinutes} min
                </span>
              </div>
              <Slider
                value={[progress]}
                onValueChange={(vals) => {
                  const next = Array.isArray(vals) ? vals[0] : Number(vals);
                  if (Number.isFinite(next)) {
                    setLiveTracking(false);
                    setProgress(next);
                  }
                }}
                min={0}
                max={1}
                step={0.01}
                aria-label={
                  locale === 'fr'
                    ? 'Progression en temps réel sur l’itinéraire'
                    : 'Live route progress'
                }
              />
            </div>
          )}
        </div>
      </div>
    </MapErrorBoundary>
  );
}

// Modern Places API (New) Autocomplete using AutocompleteSuggestion + AutocompleteSessionToken
function PlacesSuggestionList({
  query,
  mapsApiKey,
  onPickPlace,
}: {
  query: string;
  mapsApiKey: string;
  onPickPlace: (label: string, lat: number | null, lng: number | null) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);

  useEffect(() => {
    if (!mapsApiKey || !placesLib) return;
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new AutocompleteSessionToken();
        }
        const res = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current,
          includedRegionCodes: ['ca'],
        });
        if (!cancelled) {
          setSuggestions(res.suggestions ?? []);
        }
      } catch (err: unknown) {
        const msg = String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!cancelled) setSuggestions([]);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [placesLib, query, mapsApiKey]);

  const handleSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!suggestion.placePrediction) return;
      const fallbackText = suggestion.placePrediction.text.text;
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        const loc = place.location;
        const label =
          place.displayName && place.formattedAddress
            ? `${place.displayName} — ${place.formattedAddress}`
            : place.formattedAddress || fallbackText;
        onPickPlace(label, loc ? loc.lat() : null, loc ? loc.lng() : null);
      } catch (err: unknown) {
        const msg = String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onPickPlace(fallbackText, null, null);
      } finally {
        sessionTokenRef.current = null;
        setSuggestions([]);
      }
    },
    [onPickPlace]
  );

  const visibleSuggestions = query.trim().length >= 3 ? suggestions : [];
  if (visibleSuggestions.length === 0) return null;

  return (
    <ul
      role="listbox"
      className="absolute z-30 left-0 right-0 mt-1 bg-surface border border-border rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-border"
    >
      {visibleSuggestions.slice(0, 5).map((s, idx) => (
        <li key={idx}>
          <button
            type="button"
            onClick={() => void handleSelect(s)}
            className="w-full text-left px-3.5 py-2.5 text-sm text-ink hover:bg-bg flex items-center gap-2 min-h-[44px]"
          >
            <MapPin className="w-4 h-4 text-brand shrink-0" />
            <span className="truncate">{s.placePrediction?.text.text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function LocationAutocompleteField({
  id,
  label,
  value,
  placeholder,
  error,
  mapsApiKey,
  quickPickLabel,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  error?: string;
  mapsApiKey: string;
  quickPickLabel: string;
  onChange: (val: string, lat: number | null, lng: number | null) => void;
}) {
  const [focused, setFocused] = useState(false);

  const matchingPresets = QUEBEC_CAMPUS_SPOTS.filter((spot) => {
    const q = value.trim().toLowerCase();
    if (!q) return true;
    return (
      spot.label.toLowerCase().includes(q) ||
      spot.shortLabel.toLowerCase().includes(q)
    );
  }).slice(0, 4);

  return (
    <div className="relative">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-ink mb-1.5"
      >
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 180)}
        onChange={(e) => onChange(e.target.value, null, null)}
        placeholder={placeholder}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        className={`w-full min-h-[46px] px-3.5 py-2.5 text-sm rounded-xl border bg-bg text-ink placeholder:text-ink-soft/60 transition-colors focus:outline-none ${
          error
            ? 'border-danger focus:border-danger'
            : 'border-border focus:border-brand'
        }`}
      />
      {focused && mapsApiKey && value.trim().length >= 3 && (
        <PlacesSuggestionList
          query={value}
          mapsApiKey={mapsApiKey}
          onPickPlace={(lbl, lat, lng) => {
            onChange(lbl, lat, lng);
            setFocused(false);
          }}
        />
      )}
      <div className="mt-2">
        <p className="text-[11px] text-ink-soft mb-1.5">{quickPickLabel}</p>
        <div className="flex flex-wrap gap-1.5">
          {matchingPresets.map((spot) => (
            <button
              key={spot.shortLabel}
              type="button"
              onClick={() => onChange(spot.label, spot.lat, spot.lng)}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-border bg-bg hover:border-brand hover:text-brand text-ink-soft transition-colors whitespace-nowrap"
            >
              {spot.shortLabel}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-danger font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
