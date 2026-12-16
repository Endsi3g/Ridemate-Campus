'use client';

import React, {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Car,
  Check,
  MapPin,
  Navigation,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import type {
  PlannedRouteSummary,
  RideOffer,
  RouteOption,
  SchoolItem,
  ThemeMode,
} from './types';
import {
  Map as MapcnMap,
  MapControls,
  MapMarker,
  MapRoute,
  MarkerContent,
  MarkerPopup,
  useMap,
} from '@/components/ui/map';
import { Slider } from '@/components/ui/slider';
import { Spinner } from '@/components/ui/spinner';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/Tooltip';
import { getMapPalette } from '@/lib/design/tokens';
import {
  computeLiveTrackingMetrics,
  computeRouteBearing,
  decodeEncodedPolylineToLngLat,
  fetchRealRoadRoute,
} from '@/lib/route-client';
import {
  findMatchingSpotCoords,
  QUEBEC_CAMPUS_SPOTS,
  stripDiacritics,
  type Locale,
} from '@/lib/ridemate-rules';
import { formatRideTime24, type Translations } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const DEFAULT_CENTER: [number, number] = [-73.58, 45.73];

/* =========================================================================
 * Localized Map Error Boundary (Zero WebGL crash / clean list fallback)
 * ========================================================================= */

interface MapBoundaryProps {
  title: string;
  body: string;
  reloadLabel: string;
  children: React.ReactNode;
}

interface MapBoundaryState {
  hasError: boolean;
  retryKey: number;
}

export class MapErrorBoundary extends Component<
  MapBoundaryProps,
  MapBoundaryState
> {
  state: MapBoundaryState = { hasError: false, retryKey: 0 };

  static getDerivedStateFromError(): Partial<MapBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.warn('[RideMate MapBoundary]', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-[var(--radius-container)] border border-border bg-surface p-6 text-center">
          <MapPin
            className="h-6 w-6 text-ink-soft"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <p className="mt-3 font-display text-lg font-semibold text-ink">
            {this.props.title}
          </p>
          <p className="mt-1 max-w-sm text-sm text-ink-soft">
            {this.props.body}
          </p>
          <Button
            variant="outline"
            size="compact"
            className="mt-4"
            onClick={() =>
              this.setState((s) => ({
                hasError: false,
                retryKey: s.retryKey + 1,
              }))
            }
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {this.props.reloadLabel}
          </Button>
        </div>
      );
    }
    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

/* =========================================================================
 * Map Helpers: Auto-Resize & Gentle FitBounds
 * ========================================================================= */

function MapAutoResize() {
  const { map } = useMap();
  useEffect(() => {
    if (!map) return;
    const container = map.getContainer();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      try {
        map.resize();
      } catch {
        // Ignore resize race on unmount
      }
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

function FitBoundsOnce({
  coords,
  boundsId,
  padding = 56,
}: {
  coords: [number, number][];
  boundsId: string;
  padding?: number;
}) {
  const { map, isLoaded } = useMap();
  const lastFittedRef = useRef<string>('');

  useEffect(() => {
    if (!map || !isLoaded || coords.length === 0) return;
    if (lastFittedRef.current === boundsId) return;
    lastFittedRef.current = boundsId;

    if (coords.length === 1) {
      map.easeTo({ center: coords[0], zoom: 13, duration: 240 });
      return;
    }
    let minLng = coords[0][0];
    let maxLng = coords[0][0];
    let minLat = coords[0][1];
    let maxLat = coords[0][1];
    for (const [lng, lat] of coords) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    try {
      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding, maxZoom: 14, duration: 260 }
      );
    } catch {
      // Ignore fitBounds error on rapid unmount
    }
  }, [map, isLoaded, coords, boundsId, padding]);

  return null;
}

function interpolatePoint(
  coords: [number, number][],
  progress: number
): [number, number] {
  if (coords.length === 0) return DEFAULT_CENTER;
  if (coords.length === 1) return coords[0];
  const clamped = Math.max(0, Math.min(1, progress));
  const scaled = clamped * (coords.length - 1);
  const idx = Math.min(coords.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const [lng1, lat1] = coords[idx];
  const [lng2, lat2] = coords[idx + 1];
  return [lng1 + (lng2 - lng1) * frac, lat1 + (lat2 - lat1) * frac];
}

/* =========================================================================
 * Isolated 60fps rAF Live Vehicle Marker (Zero parent re-renders!)
 * ========================================================================= */

function LiveVehicleMarker({
  coordinates,
  playing,
  speed,
  seedProgress,
  routeKey,
  theme,
  onHudTick,
  onArrived,
}: {
  coordinates: [number, number][];
  playing: boolean;
  speed: 1 | 2;
  seedProgress: number;
  routeKey: string;
  theme: ThemeMode;
  onHudTick: (progress: number) => void;
  onArrived: () => void;
}) {
  const palette = getMapPalette(theme);
  const [animState, setAnimState] = useState<{ key: string; progress: number }>({
    key: routeKey,
    progress: seedProgress,
  });
  const progressRef = useRef(seedProgress);
  const lastHudSyncRef = useRef(0);

  // Sync ref when user scrubs slider or resets
  useEffect(() => {
    progressRef.current = seedProgress;
    const timer = window.setTimeout(() => {
      setAnimState({ key: routeKey, progress: seedProgress });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [seedProgress, routeKey]);

  useEffect(() => {
    if (!playing || coordinates.length < 2) return;
    let rafId = 0;
    let lastTs = performance.now();
    const durationMs = speed === 2 ? 9_000 : 18_000;

    const tick = (now: number) => {
      const dt = now - lastTs;
      lastTs = now;
      const next = Math.min(1, progressRef.current + dt / durationMs);
      progressRef.current = next;
      setAnimState({ key: routeKey, progress: next });

      if (now - lastHudSyncRef.current >= 220 || next >= 1) {
        lastHudSyncRef.current = now;
        onHudTick(next);
      }

      if (next >= 1) {
        onArrived();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed, coordinates.length, routeKey, onHudTick, onArrived]);

  const activeProgress =
    animState.key === routeKey ? animState.progress : seedProgress;
  if (activeProgress <= 0) return null;

  const [lng, lat] = interpolatePoint(coordinates, activeProgress);
  const bearing = computeRouteBearing(coordinates, activeProgress);

  return (
    <MapMarker longitude={lng} latitude={lat}>
      <MarkerContent>
        <div
          className="flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-[var(--shadow-elevated)]"
          style={{
            backgroundColor: palette.primary,
            borderColor: palette.markerOutline,
            color: palette.primaryFg,
            transform: `rotate(${Math.round(bearing - 90)}deg)`,
          }}
        >
          <Car className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </div>
      </MarkerContent>
    </MapMarker>
  );
}

/* =========================================================================
 * 1. CampusOffersMap — Hub-Clustered Discovery Map (Zero hover ping-pong!)
 * ========================================================================= */

interface HubCluster {
  key: string;
  lng: number;
  lat: number;
  offers: RideOffer[];
}

export function CampusOffersMap({
  offers,
  hoveredOfferId,
  onSelectOffer,
  theme,
  locale,
  t,
  heightClass = 'h-[420px] lg:h-[600px]',
  focusCenter,
}: {
  offers: RideOffer[];
  hoveredOfferId?: number | null;
  onSelectOffer: (offer: RideOffer) => void;
  theme: ThemeMode;
  locale: Locale;
  t: Translations;
  heightClass?: string;
  focusCenter?: { lat: number; lng: number; label?: string } | null;
}) {
  const palette = getMapPalette(theme);
  const [openHubKey, setOpenHubKey] = useState<string | null>(null);
  const [previewRouteState, setPreviewRouteState] = useState<{
    offerId: number;
    coords: [number, number][];
  } | null>(null);

  // Group rides sharing the same pickup hub (~100m bucket) to avoid overlapping pins
  const hubs = useMemo<HubCluster[]>(() => {
    const map = new Map<string, HubCluster>();
    for (const offer of offers) {
      const coords =
        offer.departureLat != null && offer.departureLng != null
          ? { lat: offer.departureLat, lng: offer.departureLng }
          : findMatchingSpotCoords(offer.departure);
      if (!coords) continue;
      const key = `${coords.lat.toFixed(3)}_${coords.lng.toFixed(3)}`;
      const existing = map.get(key);
      if (existing) {
        existing.offers.push(offer);
      } else {
        map.set(key, { key, lat: coords.lat, lng: coords.lng, offers: [offer] });
      }
    }
    return Array.from(map.values());
  }, [offers]);

  // Gently preview polyline for hovered or active-hub offer without moving the camera!
  const previewTarget = useMemo(() => {
    if (hoveredOfferId) {
      return offers.find((o) => o.id === hoveredOfferId) ?? null;
    }
    if (openHubKey) {
      const hub = hubs.find((h) => h.key === openHubKey);
      return hub?.offers[0] ?? null;
    }
    return null;
  }, [hoveredOfferId, openHubKey, offers, hubs]);

  useEffect(() => {
    if (!previewTarget) return;
    let cancelled = false;
    const targetId = previewTarget.id;
    void fetchRealRoadRoute({
      originLabel: previewTarget.departure,
      destinationLabel: previewTarget.destination,
      originLat: previewTarget.departureLat,
      originLng: previewTarget.departureLng,
      destinationLat: previewTarget.destinationLat,
      destinationLng: previewTarget.destinationLng,
    }).then((route) => {
      if (cancelled) return;
      const coords =
        route?.coordinates && route.coordinates.length >= 2
          ? route.coordinates
          : decodeEncodedPolylineToLngLat(route?.encodedPolyline);
      setPreviewRouteState({ offerId: targetId, coords });
    });
    return () => {
      cancelled = true;
    };
  }, [previewTarget]);

  const loadingPreview = Boolean(
    previewTarget && previewRouteState?.offerId !== previewTarget.id
  );
  const previewRoute =
    previewTarget &&
    previewRouteState?.offerId === previewTarget.id &&
    previewRouteState.coords.length >= 2
      ? previewRouteState.coords
      : null;

  const allHubCoords = useMemo<[number, number][]>(() => {
    const base = hubs.map((h) => [h.lng, h.lat] as [number, number]);
    if (focusCenter) {
      base.push([focusCenter.lng, focusCenter.lat]);
    }
    return base;
  }, [hubs, focusCenter]);
  const boundsId = useMemo(
    () =>
      `hubs-${hubs.map((h) => h.key).join('|')}${focusCenter ? `-fc-${focusCenter.lat.toFixed(3)}` : ''}`,
    [hubs, focusCenter]
  );

  return (
    <MapErrorBoundary
      title={t.planner.mapFallbackTitle}
      body={t.planner.mapFallbackBody}
      reloadLabel={t.planner.reloadMap}
    >
      <div
        className={cn(
          'relative w-full overflow-hidden rounded-[var(--radius-container)] border border-border bg-surface',
          heightClass
        )}
      >
        <MapcnMap
          center={focusCenter ? [focusCenter.lng, focusCenter.lat] : DEFAULT_CENTER}
          zoom={focusCenter && hubs.length === 0 ? 13.5 : 10.5}
          theme={theme}
          className="h-full w-full"
        >
          <MapAutoResize />
          {hubs.length > 0 && <FitBoundsOnce coords={allHubCoords} boundsId={boundsId} />}
          <MapControls position="bottom-right" showZoom showCompass />

          {focusCenter && (
            <MapMarker longitude={focusCenter.lng} latitude={focusCenter.lat}>
              <MarkerContent>
                <div
                  title={focusCenter.label}
                  className="flex size-8 items-center justify-center rounded-full border-2 font-mono text-xs font-semibold shadow-[var(--shadow-elevated)]"
                  style={{
                    backgroundColor: palette.primary,
                    color: palette.primaryFg,
                    borderColor: palette.markerOutline,
                  }}
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                </div>
              </MarkerContent>
            </MapMarker>
          )}

          {loadingPreview && (
            <div className="pointer-events-none absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-2.5 py-1 text-[11px] font-medium text-ink-soft shadow-sm">
              <Spinner className="size-3 text-brand" />
            </div>
          )}

          {previewRoute && previewRoute.length >= 2 && (
            <>
              <MapRoute
                id="offers-hover-preview-casing"
                coordinates={previewRoute}
                color={palette.markerOutline}
                width={8}
                opacity={0.9}
                interactive={false}
              />
              <MapRoute
                id="offers-hover-preview"
                coordinates={previewRoute}
                color={palette.primary}
                width={4.5}
                opacity={1}
                interactive={false}
              />
            </>
          )}

          {hubs.map((hub) => {
            const isHighlighted =
              openHubKey === hub.key ||
              (hoveredOfferId != null &&
                hub.offers.some((o) => o.id === hoveredOfferId));
            const count = hub.offers.length;

            return (
              <MapMarker
                key={hub.key}
                longitude={hub.lng}
                latitude={hub.lat}
                onClick={() =>
                  setOpenHubKey((prev) => (prev === hub.key ? null : hub.key))
                }
              >
                <MarkerContent>
                  <button
                    type="button"
                    aria-label={t.planner.hubClusterLabel(count)}
                    className={cn(
                      'flex min-h-[36px] min-w-[36px] items-center justify-center gap-1 rounded-full border-2 px-2.5 font-mono text-xs font-semibold shadow-[var(--shadow-elevated)] transition-[transform,background-color,color,box-shadow] duration-150 hover:scale-105 active:scale-95',
                      isHighlighted && 'scale-110'
                    )}
                    style={{
                      backgroundColor: isHighlighted
                        ? palette.primary
                        : palette.markerNeutralBg,
                      color: isHighlighted
                        ? palette.primaryFg
                        : palette.markerNeutralFg,
                      borderColor: palette.markerOutline,
                    }}
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{count}</span>
                  </button>
                </MarkerContent>

                {openHubKey === hub.key && (
                  <MarkerPopup
                    closeButton
                    className="w-72 rounded-[var(--radius-container)] border border-border bg-surface p-4 text-ink shadow-[var(--shadow-elevated)]"
                  >
                    <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                      {t.planner.hubClusterLabel(count)}
                    </p>
                    <ul className="mt-2 max-h-56 space-y-2 overflow-y-auto">
                      {hub.offers.map((offer) => (
                        <li
                          key={offer.id}
                          className="rounded-[var(--radius-control)] border border-border bg-bg p-3 transition-colors duration-150 hover:border-brand/40"
                        >
                          <p className="truncate text-sm font-semibold text-ink">
                            → {offer.destination}
                          </p>
                          <div className="mt-1 flex items-center justify-between text-xs text-ink-soft">
                            <span className="truncate font-mono tabular-nums">
                              {offer.author.firstName} ·{' '}
                              {formatRideTime24(offer.departureTime, locale)}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1">
                              <Users className="h-3.5 w-3.5" aria-hidden="true" />
                              {t.offers.seatsLabel(offer.seats)}
                            </span>
                          </div>
                          <Button
                            variant="outline"
                            size="compact"
                            className="mt-2 w-full"
                            onClick={() => onSelectOffer(offer)}
                          >
                            {t.offers.viewDetails}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </MarkerPopup>
                )}
              </MapMarker>
            );
          })}
        </MapcnMap>
      </div>
    </MapErrorBoundary>
  );
}

/* =========================================================================
 * 2. RouteStudioMap — Shared Route & Smooth rAF Live-Tracking Map
 *    Used by both OfferDetail and TripPlannerView!
 * ========================================================================= */

export function RouteStudioMap({
  route,
  selectedRouteIndex = 0,
  onSelectRouteIndex,
  theme,
  t,
  heightClass = 'h-[360px] sm:h-[440px]',
  showLiveControls = true,
}: {
  route: PlannedRouteSummary | null;
  selectedRouteIndex?: number;
  onSelectRouteIndex?: (index: number) => void;
  theme: ThemeMode;
  t: Translations;
  heightClass?: string;
  showLiveControls?: boolean;
}) {
  const palette = getMapPalette(theme);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [playback, setPlayback] = useState<{
    key: string;
    playing: boolean;
    seedProgress: number;
    hudProgress: number;
  }>({ key: '', playing: false, seedProgress: 0, hudProgress: 0 });

  const routeOptions = useMemo<RouteOption[]>(() => {
    if (!route) return [];
    if (route.alternatives && route.alternatives.length > 0) {
      return route.alternatives;
    }
    const coords =
      route.coordinates && route.coordinates.length >= 2
        ? route.coordinates
        : decodeEncodedPolylineToLngLat(route.encodedPolyline);
    if (coords.length >= 2) {
      return [
        {
          coordinates: coords,
          distanceKm: route.distanceKm,
          durationMinutes: route.durationMinutes,
        },
      ];
    }
    return [
      {
        coordinates: [
          [route.origin.lng, route.origin.lat],
          [route.destination.lng, route.destination.lat],
        ],
        distanceKm: route.distanceKm,
        durationMinutes: route.durationMinutes,
      },
    ];
  }, [route]);

  const safeIndex = Math.min(
    Math.max(0, selectedRouteIndex),
    Math.max(0, routeOptions.length - 1)
  );
  const activeOption = routeOptions[safeIndex] ?? null;
  const activeCoords = useMemo<[number, number][]>(
    () => activeOption?.coordinates ?? [],
    [activeOption]
  );

  // Derived playback resets cleanly whenever route or selected alternative changes (zero effect!)
  const routeKey = route
    ? `${route.origin.lat.toFixed(4)}_${route.origin.lng.toFixed(4)}_${route.destination.lat.toFixed(4)}_${route.destination.lng.toFixed(4)}_${safeIndex}`
    : 'none';
  const playing = playback.key === routeKey ? playback.playing : false;
  const seedProgress = playback.key === routeKey ? playback.seedProgress : 0;
  const progress = playback.key === routeKey ? playback.hudProgress : 0;

  const handleHudTick = useCallback(
    (nextProgress: number) => {
      setPlayback((prev) =>
        prev.key === routeKey ? { ...prev, hudProgress: nextProgress } : prev
      );
    },
    [routeKey]
  );

  const handleArrived = useCallback(() => {
    setPlayback({
      key: routeKey,
      playing: false,
      seedProgress: 1,
      hudProgress: 1,
    });
  }, [routeKey]);

  const metrics = useMemo(() => {
    if (!activeOption) return null;
    return computeLiveTrackingMetrics(
      activeOption.durationMinutes,
      activeOption.distanceKm,
      progress
    );
  }, [activeOption, progress]);

  const handleTogglePlay = useCallback(() => {
    setPlayback((prev) => {
      const curPlaying = prev.key === routeKey ? prev.playing : false;
      const curProgress = prev.key === routeKey ? prev.hudProgress : 0;
      if (curProgress >= 0.99) {
        return {
          key: routeKey,
          playing: true,
          seedProgress: 0.001,
          hudProgress: 0.001,
        };
      }
      const nextSeed = curProgress <= 0 ? 0.001 : curProgress;
      return {
        key: routeKey,
        playing: !curPlaying,
        seedProgress: nextSeed,
        hudProgress: nextSeed,
      };
    });
  }, [routeKey]);

  const fitCoords = useMemo<[number, number][]>(() => {
    if (activeCoords.length >= 2) return activeCoords;
    if (route) {
      return [
        [route.origin.lng, route.origin.lat],
        [route.destination.lng, route.destination.lat],
      ];
    }
    return [];
  }, [activeCoords, route]);

  const originCoord: [number, number] | null = route
    ? [route.origin.lng, route.origin.lat]
    : null;
  const destCoord: [number, number] | null = route
    ? [route.destination.lng, route.destination.lat]
    : null;

  return (
    <MapErrorBoundary
      title={t.planner.mapFallbackTitle}
      body={t.planner.mapFallbackBody}
      reloadLabel={t.planner.reloadMap}
    >
      <div className="overflow-hidden rounded-[var(--radius-container)] border border-border bg-surface">
        <div className={cn('relative w-full', heightClass)}>
          <MapcnMap
            center={originCoord ?? DEFAULT_CENTER}
            zoom={11}
            theme={theme}
            className="h-full w-full"
          >
            <MapAutoResize />
            <FitBoundsOnce
              coords={fitCoords}
              boundsId={`${routeKey}_${route?.source ?? 'none'}_${activeCoords.length}`}
            />
            <MapControls position="bottom-right" showZoom showCompass />

            {/* Unselected alternatives rendered first with subtle casing */}
            {routeOptions.map((opt, idx) => {
              if (idx === safeIndex || opt.coordinates.length < 2) return null;
              return (
                <React.Fragment key={`alt-${idx}`}>
                  <MapRoute
                    id={`route-alt-${idx}-casing`}
                    coordinates={opt.coordinates}
                    color={palette.markerOutline}
                    width={6.5}
                    opacity={0.75}
                    beforeId="route-layer-route-active-casing"
                    interactive={false}
                  />
                  <MapRoute
                    id={`route-alt-${idx}`}
                    coordinates={opt.coordinates}
                    color={palette.routeAlt}
                    width={3.5}
                    opacity={0.8}
                    beforeId="route-layer-route-active-casing"
                    interactive={Boolean(onSelectRouteIndex)}
                    onClick={
                      onSelectRouteIndex
                        ? () => onSelectRouteIndex(idx)
                        : undefined
                    }
                  />
                </React.Fragment>
              );
            })}

            {/* Selected active route — Waze/Uber double-cased crisp blue line */}
            {activeCoords.length >= 2 && (
              <>
                <MapRoute
                  id="route-active-casing"
                  coordinates={activeCoords}
                  color={palette.markerOutline}
                  width={9}
                  opacity={0.95}
                  interactive={false}
                />
                <MapRoute
                  id="route-active"
                  coordinates={activeCoords}
                  color={palette.primary}
                  width={5}
                  opacity={1}
                  active
                  interactive={false}
                />
              </>
            )}

            {/* Origin A Marker — always shown even when estimated */}
            {originCoord && (
              <MapMarker longitude={originCoord[0]} latitude={originCoord[1]}>
                <MarkerContent>
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 font-mono text-xs font-bold shadow-[var(--shadow-elevated)]"
                    style={{
                      backgroundColor: palette.markerNeutralBg,
                      color: palette.markerNeutralFg,
                      borderColor: palette.markerOutline,
                    }}
                  >
                    A
                  </div>
                </MarkerContent>
              </MapMarker>
            )}

            {/* Destination B Marker */}
            {destCoord && (
              <MapMarker longitude={destCoord[0]} latitude={destCoord[1]}>
                <MarkerContent>
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 font-mono text-xs font-bold shadow-[var(--shadow-elevated)]"
                    style={{
                      backgroundColor: palette.primary,
                      color: palette.primaryFg,
                      borderColor: palette.markerOutline,
                    }}
                  >
                    B
                  </div>
                </MarkerContent>
              </MapMarker>
            )}

            {/* Live animated vehicle marker */}
            {showLiveControls && activeCoords.length >= 2 && (
              <LiveVehicleMarker
                coordinates={activeCoords}
                playing={playing}
                speed={speed}
                seedProgress={seedProgress}
                routeKey={routeKey}
                theme={theme}
                onHudTick={handleHudTick}
                onArrived={handleArrived}
              />
            )}
          </MapcnMap>
        </div>

        {/* Non-overlapping docked control bar below map (zero collision on 375px!) */}
        {showLiveControls && activeOption && metrics && (
          <div className="border-t border-border bg-surface px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="compact"
                  onClick={handleTogglePlay}
                >
                  {playing ? (
                    <Pause className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>
                    {playing
                      ? t.planner.liveTrackingPause
                      : progress >= 0.99
                        ? t.planner.liveTrackingReset
                        : t.planner.liveTrackingPlay}
                  </span>
                </Button>

                <Tooltip content={t.planner.liveTrackingSpeed}>
                  <Button
                    variant="ghost"
                    size="compact"
                    aria-label={t.planner.liveTrackingSpeed}
                    onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
                    className="font-mono text-xs"
                  >
                    {speed}×
                  </Button>
                </Tooltip>

                {progress > 0 && (
                  <Tooltip content={t.planner.liveTrackingReset}>
                    <Button
                      variant="ghost"
                      size="compact"
                      aria-label={t.planner.liveTrackingReset}
                      onClick={() =>
                        setPlayback({
                          key: routeKey,
                          playing: false,
                          seedProgress: 0,
                          hudProgress: 0,
                        })
                      }
                    >
                      <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  </Tooltip>
                )}
              </div>

              <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-ink-soft">
                {progress > 0 && progress < 1 && (
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink">
                    {Math.round(progress * 100)}%
                  </span>
                )}
                {metrics.status === 'arrived' ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-success">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.planner.liveTrackingArrived}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Navigation className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    {t.planner.remainingLabel(
                      metrics.remainingMinutes,
                      metrics.remainingKm
                    )}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-2">
              <Slider
                value={[Math.round(progress * 100)]}
                min={0}
                max={100}
                aria-label={t.planner.liveTrackingPlay}
                onValueChange={(val) => {
                  const num = Array.isArray(val) ? val[0] : val;
                  const nextVal = Math.max(0, Math.min(1, num / 100));
                  setPlayback({
                    key: routeKey,
                    playing: false,
                    seedProgress: nextVal,
                    hudProgress: nextVal,
                  });
                }}
              />
            </div>

            {route?.source === 'estimated' && (
              <p className="mt-2 text-xs text-ink-soft">
                {t.planner.estimatedBanner}
              </p>
            )}
          </div>
        )}
      </div>
    </MapErrorBoundary>
  );
}

/* =========================================================================
 * 3. LocationAutocompleteField — Universal Place, Street & CSSDA Picker
 * ========================================================================= */

interface PlaceSuggestion {
  key: string;
  label: string;
  subtitle: string;
  lat: number | null;
  lng: number | null;
}

interface NominatimAddress {
  house_number?: string;
  road?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state?: string;
}

interface NominatimResultItem {
  place_id?: number;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: NominatimAddress;
}

function formatNominatimSuggestion(item: NominatimResultItem): PlaceSuggestion | null {
  const lat = item.lat ? Number(item.lat) : Number.NaN;
  const lng = item.lon ? Number(item.lon) : Number.NaN;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const addr = item.address ?? {};
  const city = addr.city || addr.town || addr.village || addr.municipality || '';
  const street = addr.road
    ? `${addr.house_number ? `${addr.house_number} ` : ''}${addr.road}`
    : '';
  const firstSegment = (item.display_name || '').split(',')[0]?.trim() || '';
  const baseLabel = item.name?.trim() || street || firstSegment;
  if (!baseLabel) return null;

  const label =
    city && !baseLabel.toLowerCase().includes(city.toLowerCase())
      ? `${baseLabel}, ${city}`
      : baseLabel;
  const subtitleParts = [city || addr.county || '', addr.state || ''].filter(
    Boolean
  );
  const fallbackSub = (item.display_name || '')
    .split(',')
    .slice(1, 3)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');

  return {
    key: `osm-${item.place_id ?? `${lat}-${lng}`}`,
    label,
    subtitle: subtitleParts.join(', ') || fallbackSub || 'Québec',
    lat,
    lng,
  };
}

export function LocationAutocompleteField({
  id,
  label,
  value,
  placeholder,
  onChange,
  onBlur,
  schools = [],
  error,
  required = true,
  optionalTag,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (
    nextLabel: string,
    coords?: { lat: number | null; lng: number | null }
  ) => void;
  onBlur?: () => void;
  schools?: SchoolItem[];
  error?: string;
  required?: boolean;
  optionalTag?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searchingQuery, setSearchingQuery] = useState<string | null>(null);
  const [remoteState, setRemoteState] = useState<{
    query: string;
    items: PlaceSuggestion[];
  }>({ query: '', items: [] });
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = `${id}-listbox`;

  useEffect(() => {
    const q = value.trim();
    if (!open || q.length < 3) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearchingQuery(q);
      const hasRegion = /,?\s*(qu[eé]bec|qc|canada)\b/i.test(q);
      const qualified = hasRegion ? q : `${q}, Québec, Canada`;
      const url =
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=ca` +
        `&viewbox=-74.8,46.4,-72.5,45.0&q=${encodeURIComponent(qualified)}`;
      fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'Accept-Language': 'fr,en' },
      })
        .then((res) => (res.ok ? res.json() : []))
        .then((raw: NominatimResultItem[]) => {
          const parsed = Array.isArray(raw)
            ? raw
                .map(formatNominatimSuggestion)
                .filter((x): x is PlaceSuggestion => x !== null)
            : [];
          setRemoteState({ query: q, items: parsed });
        })
        .catch(() => {
          // Keep local suggestions silently on abort/network errors
        })
        .finally(() => {
          setSearchingQuery((cur) => (cur === q ? null : cur));
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, value]);

  const searchingRemote =
    open && value.trim().length >= 3 && searchingQuery === value.trim();

  const localSuggestions = useMemo(() => {
    const q = stripDiacritics(value);
    const pool: PlaceSuggestion[] = [
      ...QUEBEC_CAMPUS_SPOTS.map((s) => ({
        key: `spot-${s.id}`,
        label: s.label,
        subtitle: s.transitNote ?? s.city,
        lat: s.lat,
        lng: s.lng,
      })),
      ...schools.map((s) => ({
        key: `school-${s.id}`,
        label: s.name,
        subtitle: s.campusLocation,
        lat: s.lat,
        lng: s.lng,
      })),
    ];

    const seen = new Set<string>();
    const deduped = pool.filter((item) => {
      const k = stripDiacritics(item.label);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    if (!q) return deduped.slice(0, 6);
    return deduped
      .filter(
        (item) =>
          stripDiacritics(item.label).includes(q) ||
          stripDiacritics(item.subtitle).includes(q)
      )
      .slice(0, 4);
  }, [value, schools]);

  const suggestions = useMemo(() => {
    const trimmed = value.trim();
    const remoteItems =
      trimmed.length >= 3 && remoteState.query === trimmed
        ? remoteState.items
        : [];
    if (remoteItems.length === 0) return localSuggestions;

    const seen = new Set(localSuggestions.map((l) => stripDiacritics(l.label)));
    const merged = [...localSuggestions];
    for (const r of remoteItems) {
      const norm = stripDiacritics(r.label);
      if (!seen.has(norm)) {
        seen.add(norm);
        merged.push(r);
      }
      if (merged.length >= 7) break;
    }
    return merged;
  }, [localSuggestions, remoteState, value]);

  return (
    <div className="relative space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
        </label>
        {!required && optionalTag && (
          <span className="text-xs text-ink-soft">{optionalTag}</span>
        )}
      </div>

      <div className="relative">
        <MapPin
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={listboxId}
          aria-activedescendant={
            open && activeIndex >= 0 && suggestions[activeIndex]
              ? `${id}-option-${activeIndex}`
              : undefined
          }
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(-1);
          }}
          onBlur={() => {
            setTimeout(() => {
              setOpen(false);
              setActiveIndex(-1);
            }, 160);
            onBlur?.();
          }}
          onKeyDown={(e) => {
            if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              setOpen(true);
              setActiveIndex(0);
              e.preventDefault();
              return;
            }
            if (!open || suggestions.length === 0) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((prev) => (prev + 1) % suggestions.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((prev) =>
                prev <= 0 ? suggestions.length - 1 : prev - 1
              );
            } else if (e.key === 'Enter' && activeIndex >= 0) {
              const selected = suggestions[activeIndex];
              if (selected) {
                e.preventDefault();
                onChange(selected.label, {
                  lat: selected.lat,
                  lng: selected.lng,
                });
                setOpen(false);
                setActiveIndex(-1);
              }
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setOpen(false);
              setActiveIndex(-1);
            }
          }}
          onChange={(e) => {
            const next = e.target.value;
            const matched = findMatchingSpotCoords(next);
            onChange(next, {
              lat: matched?.lat ?? null,
              lng: matched?.lng ?? null,
            });
            setOpen(true);
            setActiveIndex(-1);
          }}
          className={cn(
            'h-10 w-full rounded-[var(--radius-control)] border bg-surface pl-9 pr-8 text-sm text-ink placeholder:text-ink-soft/75 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
            error ? 'border-danger' : 'border-border'
          )}
        />
        {searchingRemote ? (
          <Spinner
            className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-brand"
            aria-hidden="true"
          />
        ) : (
          value.length > 0 && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={`${label}: ×`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange('', { lat: null, lng: null });
                setActiveIndex(-1);
                setOpen(true);
                inputRef.current?.focus();
              }}
              className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[var(--radius-control)] text-ink-soft transition-[transform,background-color,color] duration-150 hover:bg-surface-muted hover:text-ink active:scale-90"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && suggestions.length > 0 && (
          <motion.ul
            id={listboxId}
            role="listbox"
            aria-label={label}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-[var(--radius-control)] border border-border bg-surface p-1 shadow-[var(--shadow-elevated)]"
          >
            {suggestions.map((item, idx) => {
              const isHighlighted = idx === activeIndex;
              return (
                <li
                  key={item.key}
                  id={`${id}-option-${idx}`}
                  role="option"
                  aria-selected={isHighlighted}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onChange(item.label, { lat: item.lat, lng: item.lng });
                      setOpen(false);
                      setActiveIndex(-1);
                    }}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={cn(
                      'flex min-h-[40px] w-full items-start gap-2.5 rounded-[var(--radius-control)] px-2.5 py-1.5 text-left transition-[transform,background-color] duration-150 active:scale-[0.99]',
                      isHighlighted ? 'bg-brand/10' : 'hover:bg-surface-muted'
                    )}
                  >
                    <MapPin
                      className={cn(
                        'mt-0.5 h-3.5 w-3.5 shrink-0 transition-colors duration-150',
                        isHighlighted ? 'text-brand' : 'text-ink-soft'
                      )}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">
                        {item.label}
                      </span>
                      <span className="block text-xs text-ink-soft">
                        {item.subtitle}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>

      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
