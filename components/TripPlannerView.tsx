'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  Check,
  ChevronRight,
  Clock,
  Maximize2,
  Minimize2,
  Navigation,
  Route,
  Users,
} from 'lucide-react';
import type { PlannedRouteSummary } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { RouteStudioMap } from '@/components/MapsWorkspace';
import { CssdaPlaceCombobox } from '@/components/CssdaPlaceCombobox';
import { OpenStreetMapLogo } from '@/components/BrandLogos';
import { Tooltip } from '@/components/Tooltip';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { fetchRealRoadRoute } from '@/lib/route-client';
import {
  findMatchingSpotCoords,
  matchOffersToCorridor,
} from '@/lib/ridemate-rules';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const QUICK_CORRIDORS = [
  {
    id: 'repentigny-cfpr',
    label: 'Repentigny → CFP des Riverains',
    origin: 'Repentigny — Secteur Le Gardeur',
    destination: 'Centre de formation professionnelle des Riverains (CFPR)',
  },
  {
    id: 'mascouche-moulins',
    label: 'Mascouche → CFP des Moulins',
    origin: 'Mascouche — Centre-ville',
    destination: 'Centre de formation professionnelle des Moulins — Terrebonne',
  },
  {
    id: 'corbeil-felix',
    label: 'Armand-Corbeil → Félix-Leclerc',
    origin: 'École secondaire Armand-Corbeil',
    destination: 'École secondaire Félix-Leclerc',
  },
  {
    id: 'terrebonne-industries',
    label: 'Terrebonne → Mascouche (Industries)',
    origin: 'Terrebonne — Boul. des Seigneurs',
    destination: 'Centre de formation professionnelle des Moulins — Édifice des Industries',
  },
];

export function TripPlannerView() {
  const searchParams = useSearchParams();
  const initialOrigin =
    searchParams.get('origin') || 'Repentigny — Secteur Le Gardeur';
  const initialDest =
    searchParams.get('destination') ||
    'Centre de formation professionnelle des Riverains (CFPR)';
  const parsedOLat = Number(searchParams.get('oLat'));
  const parsedOLng = Number(searchParams.get('oLng'));
  const parsedDLat = Number(searchParams.get('dLat'));
  const parsedDLng = Number(searchParams.get('dLng'));
  const initialOriginCoords =
    searchParams.has('oLat') &&
    searchParams.has('oLng') &&
    Number.isFinite(parsedOLat) &&
    Number.isFinite(parsedOLng)
      ? { lat: parsedOLat, lng: parsedOLng }
      : findMatchingSpotCoords(initialOrigin) ?? { lat: null, lng: null };
  const initialDestCoords =
    searchParams.has('dLat') &&
    searchParams.has('dLng') &&
    Number.isFinite(parsedDLat) &&
    Number.isFinite(parsedDLng)
      ? { lat: parsedDLat, lng: parsedDLng }
      : findMatchingSpotCoords(initialDest) ?? { lat: null, lng: null };

  return (
    <TripPlannerInner
      key={`${initialOrigin}|${initialDest}|${initialOriginCoords.lat ?? ''}|${initialDestCoords.lat ?? ''}`}
      initialOrigin={initialOrigin}
      initialDest={initialDest}
      initialOriginCoords={initialOriginCoords}
      initialDestCoords={initialDestCoords}
    />
  );
}

function TripPlannerInner({
  initialOrigin,
  initialDest,
  initialOriginCoords,
  initialDestCoords,
}: {
  initialOrigin: string;
  initialDest: string;
  initialOriginCoords: { lat: number | null; lng: number | null };
  initialDestCoords: { lat: number | null; lng: number | null };
}) {
  const router = useAppRouter();
  const { t, locale, theme } = useThemeLocale();
  const { schools, publicOffers } = useRideMateStore();

  const [origin, setOrigin] = useState(initialOrigin);
  const [destination, setDestination] = useState(initialDest);
  const [originCoords, setOriginCoords] = useState<{
    lat: number | null;
    lng: number | null;
  }>(initialOriginCoords);
  const [destCoords, setDestCoords] = useState<{
    lat: number | null;
    lng: number | null;
  }>(initialDestCoords);

  const [route, setRoute] = useState<PlannedRouteSummary | null>(null);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [computing, setComputing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [swapSpin, setSwapSpin] = useState(0);

  const reqSeqRef = useRef(0);

  const computeRoute = useCallback(
    async (
      oLabel: string,
      dLabel: string,
      oCoords?: { lat: number | null; lng: number | null },
      dCoords?: { lat: number | null; lng: number | null }
    ) => {
      const seq = ++reqSeqRef.current;
      setComputing(true);
      try {
        const resolvedO =
          oCoords && oCoords.lat != null && oCoords.lng != null
            ? oCoords
            : findMatchingSpotCoords(oLabel) ?? { lat: null, lng: null };
        const resolvedD =
          dCoords && dCoords.lat != null && dCoords.lng != null
            ? dCoords
            : findMatchingSpotCoords(dLabel) ?? { lat: null, lng: null };

        const planned = await fetchRealRoadRoute({
          originLabel: oLabel,
          destinationLabel: dLabel,
          originLat: resolvedO.lat,
          originLng: resolvedO.lng,
          destinationLat: resolvedD.lat,
          destinationLng: resolvedD.lng,
        });
        if (seq !== reqSeqRef.current) return;
        setRoute(planned);
        setSelectedRouteIndex(0);
      } finally {
        if (seq === reqSeqRef.current) setComputing(false);
      }
    },
    []
  );

  // Compute cleanly for the exact URL corridor on mount
  useEffect(() => {
    let cancelled = false;
    void fetchRealRoadRoute({
      originLabel: initialOrigin,
      destinationLabel: initialDest,
      originLat: initialOriginCoords.lat,
      originLng: initialOriginCoords.lng,
      destinationLat: initialDestCoords.lat,
      destinationLng: initialDestCoords.lng,
    }).then((planned) => {
      if (!cancelled) {
        setRoute(planned);
        setSelectedRouteIndex(0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialOrigin, initialDest, initialOriginCoords, initialDestCoords]);

  const activeOption = useMemo(() => {
    if (!route) return null;
    if (route.alternatives && route.alternatives[selectedRouteIndex]) {
      return route.alternatives[selectedRouteIndex];
    }
    return {
      coordinates: route.coordinates ?? [],
      distanceKm: route.distanceKm,
      durationMinutes: route.durationMinutes,
    };
  }, [route, selectedRouteIndex]);

  // Real Haversine corridor matching (no 4-char word false positives!)
  const matchingOffers = useMemo(() => {
    if (!route) return [];
    return matchOffersToCorridor(publicOffers, route.origin, route.destination);
  }, [publicOffers, route]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void computeRoute(origin, destination, originCoords, destCoords);
  };

  const handleSwap = () => {
    setSwapSpin((n) => n + 1);
    const nextO = destination;
    const nextD = origin;
    const nextOC = destCoords;
    const nextDC = originCoords;
    setOrigin(nextO);
    setDestination(nextD);
    setOriginCoords(nextOC);
    setDestCoords(nextDC);
    void computeRoute(nextO, nextD, nextOC, nextDC);
  };

  const handleQuickCorridor = (corridor: (typeof QUICK_CORRIDORS)[number]) => {
    const oC = findMatchingSpotCoords(corridor.origin) ?? {
      lat: null,
      lng: null,
    };
    const dC = findMatchingSpotCoords(corridor.destination) ?? {
      lat: null,
      lng: null,
    };
    setOrigin(corridor.origin);
    setDestination(corridor.destination);
    setOriginCoords(oC);
    setDestCoords(dC);
    void computeRoute(corridor.origin, corridor.destination, oC, dC);
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
            <OpenStreetMapLogo className="h-4 w-4" />
            <span>{t.planner.poweredByOsm}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {t.planner.heading}
          </h1>
          <p className="max-w-[65ch] text-sm text-ink-soft">
            {t.planner.subheading}
          </p>
        </div>

        <Tooltip
          content={expanded ? t.planner.collapseMap : t.planner.expandMap}
        >
          <Button
            variant="outline"
            size="compact"
            onClick={() => setExpanded((e) => !e)}
          >
            {expanded ? (
              <>
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
                {t.planner.collapseMap}
              </>
            ) : (
              <>
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
                {t.planner.expandMap}
              </>
            )}
          </Button>
        </Tooltip>
      </header>

      {/* Main Layout (pure CSS Grid — no Framer Motion layout stretch on WebGL!) */}
      <div
        className={cn(
          'mt-5 grid grid-cols-1 gap-5',
          !expanded && 'lg:grid-cols-12'
        )}
      >
        {/* Controls & Route Summary */}
        <div className={cn('space-y-4', !expanded && 'lg:col-span-5')}>
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="planner-origin" className="text-xs font-medium text-ink-soft">
                {t.planner.originLabel}
              </Label>
              <CssdaPlaceCombobox
                id="planner-origin"
                value={origin}
                placeholder={t.publish.departurePlaceholder}
                schools={schools}
                variant="departure"
                onChange={(val) => {
                  setOrigin(val);
                  const matched = findMatchingSpotCoords(val);
                  setOriginCoords(
                    matched
                      ? { lat: matched.lat, lng: matched.lng }
                      : { lat: null, lng: null }
                  );
                }}
              />
            </div>

            {/* Swap always available, even when map is expanded */}
            <div className="flex justify-end">
              <Tooltip content={t.offers.swapAria}>
                <Button
                  variant="ghost"
                  size="compact"
                  onClick={handleSwap}
                  aria-label={t.offers.swapAria}
                >
                  <motion.span
                    animate={{ rotate: swapSpin * 180 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="inline-flex"
                  >
                    <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                  </motion.span>
                  {t.offers.swapAria}
                </Button>
              </Tooltip>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="planner-destination" className="text-xs font-medium text-ink-soft">
                {t.planner.destinationLabel}
              </Label>
              <CssdaPlaceCombobox
                id="planner-destination"
                value={destination}
                placeholder={t.publish.destinationPlaceholder}
                schools={schools}
                variant="destination"
                onChange={(val) => {
                  setDestination(val);
                  const matched = findMatchingSpotCoords(val);
                  setDestCoords(
                    matched
                      ? { lat: matched.lat, lng: matched.lng }
                      : { lat: null, lng: null }
                  );
                }}
              />
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="touch"
                loading={computing}
                className="w-full"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                {t.planner.computeButton}
              </Button>
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                {t.planner.quickCorridorsLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_CORRIDORS.map((cor) => {
                  const isActive =
                    origin === cor.origin && destination === cor.destination;
                  return (
                    <button
                      key={cor.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleQuickCorridor(cor)}
                      className={cn(
                        'min-h-[36px] rounded-full border px-3 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96]',
                        isActive
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border bg-bg text-ink-soft hover:text-ink'
                      )}
                    >
                      {cor.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </form>

          {/* Synchronized Route Summary + Alternatives Selector */}
          {route && activeOption && (
            <motion.div
              key={`${route.distanceKm}-${route.durationMinutes}-${selectedRouteIndex}`}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="space-y-4 rounded-[var(--radius-container)] border border-border bg-surface p-6"
            >
              <h2 className="font-display text-xl font-semibold text-ink">
                {t.planner.routeSummaryTitle}
              </h2>

              <dl className="grid grid-cols-3 gap-4 border-y border-border py-4">
                <div>
                  <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
                    ETA
                  </dt>
                  <dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
                    {activeOption.durationMinutes} {t.common.minutesUnit}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
                    Distance
                  </dt>
                  <dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
                    {activeOption.distanceKm} {t.common.kmUnit}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
                    {t.nav.offers}
                  </dt>
                  <dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
                    {matchingOffers.length > 0 ? (
                      <a
                        href="#matching-rides"
                        className="transition-colors duration-150 hover:text-brand"
                      >
                        {matchingOffers.length}
                      </a>
                    ) : (
                      <span>{matchingOffers.length}</span>
                    )}
                  </dd>
                </div>
              </dl>

              {route.alternatives && route.alternatives.length > 1 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                    {t.planner.alternativesLabel}
                  </p>
                  <div className="space-y-2">
                    {route.alternatives.map((opt, idx) => {
                      const selected = idx === selectedRouteIndex;
                      return (
                        <button
                          key={idx}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSelectedRouteIndex(idx)}
                          className={cn(
                            'flex min-h-[44px] w-full items-center justify-between rounded-[var(--radius-control)] border px-4 py-2 text-sm transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.98]',
                            selected
                              ? 'border-brand bg-brand/10 font-semibold text-ink'
                              : 'border-border bg-bg text-ink-soft hover:text-ink'
                          )}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {selected && (
                              <Check
                                className="h-3.5 w-3.5 text-brand"
                                aria-hidden="true"
                              />
                            )}
                            {t.planner.routeOptionLabel(idx)}
                          </span>
                          <span className="font-mono text-xs tabular-nums">
                            {opt.durationMinutes} {t.common.minutesUnit} ·{' '}
                            {opt.distanceKm} {t.common.kmUnit}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </div>

        {/* Interactive Map Column */}
        <div className={cn('relative', !expanded && 'lg:col-span-7')}>
          {computing && (
            <div className="pointer-events-none absolute top-3 right-3 z-20 inline-flex items-center gap-2 rounded-full border border-border bg-surface/95 px-3 py-1.5 text-xs font-medium text-ink shadow-sm backdrop-blur-sm">
              <Spinner className="size-3.5 text-brand" aria-hidden="true" />
              <span>{t.planner.computeButton}</span>
            </div>
          )}
          <RouteStudioMap
            route={route}
            selectedRouteIndex={selectedRouteIndex}
            onSelectRouteIndex={setSelectedRouteIndex}
            theme={theme}
            t={t}
            heightClass={expanded ? 'h-[560px]' : 'h-[440px] lg:h-[520px]'}
          />
        </div>
      </div>

      {/* Geographically Matched Student Rides (Haversine) */}
      <section
        id="matching-rides"
        className="mt-12 scroll-mt-16 space-y-6 border-t border-border pt-10"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-2xl font-semibold text-ink">
                {t.planner.matchingTitle(matchingOffers.length)}
              </h2>
              <Badge variant="neutral">{t.planner.simulationBadge}</Badge>
            </div>
            <p className="text-xs text-ink-soft">{t.planner.simulationNotice}</p>
          </div>
          <Button
            variant="outline"
            onClick={() =>
              router.push(
                `/trajets?from=${encodeURIComponent(origin)}&to=${encodeURIComponent(destination)}`
              )
            }
          >
            {t.planner.browseAllRidesCta}
          </Button>
        </div>

        {matchingOffers.length === 0 ? (
          <EmptyState
            variant="no-results"
            title={t.planner.matchingEmptyTitle}
            body={t.planner.matchingEmptyBody}
            actionLabel={t.planner.browseAllRidesCta}
            onAction={() => router.push('/trajets')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {matchingOffers.map((offer) => (
              <Link
                key={offer.id}
                href={`/trajets/${offer.id}`}
                className="group flex flex-col justify-between rounded-[var(--radius-container)] border border-border bg-surface p-5 transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/50 hover:shadow-[var(--shadow-elevated)] active:scale-[0.99]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-mono text-sm font-semibold tabular-nums text-ink">
                      <Clock className="h-4 w-4 text-brand" aria-hidden="true" />
                      {formatRideTime24(offer.departureTime, locale)}
                      <span className="font-normal text-ink-soft">
                        · {formatRideDate(offer.departureTime, locale)}
                      </span>
                    </span>
                    <Badge variant="success">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {t.offers.seatsLabel(offer.seats)}
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-stretch gap-3">
                    <div
                      className="flex flex-col items-center py-1"
                      aria-hidden="true"
                    >
                      <span className="h-2.5 w-2.5 rounded-full border-2 border-ink bg-surface" />
                      <span className="my-1 w-px flex-1 bg-border" />
                      <span className="h-2.5 w-2.5 rounded-full bg-brand" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-sm font-semibold text-ink">
                        {offer.departure}
                      </p>
                      <p className="truncate text-sm font-medium text-ink-soft">
                        {offer.destination}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-ink-soft">
                  <span className="truncate">
                    {offer.author.firstName} · {offer.author.schoolName}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-mono tabular-nums">
                    <Route className="h-3.5 w-3.5" aria-hidden="true" />
                    {offer.estimatedKm ?? 10} {t.common.kmUnit} · ~
                    {Math.max(4, Math.round((offer.estimatedKm ?? 10) * 1.6 + 2))}{' '}
                    {t.common.minutesUnit}
                    <ChevronRight
                      className="h-4 w-4 text-ink-soft transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
