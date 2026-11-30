'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpDown,
  Car,
  Compass,
  Maximize2,
  Minimize2,
  Navigation,
  PlusCircle,
  Route,
  Sparkles,
  Star,
} from 'lucide-react';
import type { Locale } from '../lib/ridemate-rules';
import {
  formatRideDate,
  formatRideTime24,
  type Translations,
} from '../lib/i18n';
import { fetchRealRoadRoute } from '../lib/route-client';
import { getQuickDriverRating } from '../lib/driver-track-record';
import { EDITORIAL_EASE } from '../lib/motion-presets';
import type {
  DriverReview,
  PlannedRouteSummary,
  PublicAuthor,
  RideOffer,
  ThemeMode,
} from './types';
import {
  LocationAutocompleteField,
  TripPlannerMap,
} from './MapsWorkspace';
import { Tooltip } from './Tooltip';
import { GoogleMapsLogo } from './BrandLogos';

const QUICK_CORRIDORS = [
  {
    id: 'longueuil-udem',
    label: 'Longueuil → UdeM',
    origin: 'Métro Longueuil–Université-de-Sherbrooke',
    destination: 'Pavillon Roger-Gaudry — Université de Montréal',
    oLat: 45.5252,
    oLng: -73.5219,
    dLat: 45.5017,
    dLng: -73.6157,
  },
  {
    id: 'laval-concordia',
    label: 'Laval → Concordia',
    origin: 'Métro Montmorency — Laval',
    destination: 'Université Concordia — Campus SGW',
    oLat: 45.5585,
    oLng: -73.7216,
    dLat: 45.4972,
    dLng: -73.5789,
  },
  {
    id: 'brossard-ets',
    label: 'Brossard → ÉTS',
    origin: 'Station REM Brossard',
    destination: 'ÉTS — École de technologie supérieure',
    oLat: 45.4368,
    oLng: -73.4426,
    dLat: 45.4945,
    dLng: -73.5625,
  },
  {
    id: 'berri-mcgill',
    label: 'Berri-UQAM → McGill',
    origin: 'Métro Berri-UQAM — Montréal',
    destination: 'Université McGill — Portail Roddick',
    oLat: 45.5152,
    oLng: -73.5612,
    dLat: 45.5048,
    dLng: -73.5772,
  },
];

export function TripPlannerView({
  offers,
  locale,
  theme = 'light',
  t,
  mapsApiKey,
  customReviews = [],
  initialOrigin = 'Métro Longueuil–Université-de-Sherbrooke',
  initialDestination = 'Pavillon Roger-Gaudry — Université de Montréal',
  onSelectOffer,
  onViewDriver,
  onPublishPlannedRoute,
  onOpenOffers,
}: {
  offers: RideOffer[];
  locale: Locale;
  theme?: ThemeMode;
  t: Translations;
  mapsApiKey: string;
  customReviews?: DriverReview[];
  initialOrigin?: string;
  initialDestination?: string;
  onSelectOffer: (offer: RideOffer) => void;
  onViewDriver?: (author: PublicAuthor) => void;
  onPublishPlannedRoute: (prefill: {
    departure: string;
    destination: string;
    departureLat: number | null;
    departureLng: number | null;
    destinationLat: number | null;
    destinationLng: number | null;
  }) => void;
  onOpenOffers: () => void;
}) {
  const [origin, setOrigin] = useState(initialOrigin);
  const [originLat, setOriginLat] = useState<number | null>(45.5252);
  const [originLng, setOriginLng] = useState<number | null>(-73.5219);

  const [destination, setDestination] = useState(initialDestination);
  const [destLat, setDestLat] = useState<number | null>(45.5017);
  const [destLng, setDestLng] = useState<number | null>(-73.6157);

  const [route, setRoute] = useState<PlannedRouteSummary | null>(null);
  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [swapSpin, setSwapSpin] = useState(0);
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [activeCorridorId, setActiveCorridorId] = useState<string | null>(
    'longueuil-udem'
  );

  const computeRoute = async (params?: {
    oLabel: string;
    dLabel: string;
    oLat: number | null;
    oLng: number | null;
    dLat: number | null;
    dLng: number | null;
  }) => {
    const oLabel = params?.oLabel ?? origin;
    const dLabel = params?.dLabel ?? destination;
    if (!oLabel.trim() || !dLabel.trim()) return;

    setPlanning(true);
    setPlanError(null);
    try {
      const planned = await fetchRealRoadRoute({
        originLabel: oLabel,
        destinationLabel: dLabel,
        originLat: params ? params.oLat : originLat,
        originLng: params ? params.oLng : originLng,
        destinationLat: params ? params.dLat : destLat,
        destinationLng: params ? params.dLng : destLng,
      });
      if (!planned) {
        setPlanError(t.common.errorGeneric);
        return;
      }
      setRoute(planned);
    } catch {
      setPlanError(t.common.errorGeneric);
    } finally {
      setPlanning(false);
    }
  };

  // Auto-plan the default corridor on initial entry
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void computeRoute({
        oLabel: initialOrigin,
        dLabel: initialDestination,
        oLat: 45.5252,
        oLng: -73.5219,
        dLat: 45.5017,
        dLng: -73.6157,
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwap = () => {
    setSwapSpin((s) => s + 180);
    setActiveCorridorId(null);
    const prevO = origin;
    const prevOLat = originLat;
    const prevOLng = originLng;
    setOrigin(destination);
    setOriginLat(destLat);
    setOriginLng(destLng);
    setDestination(prevO);
    setDestLat(prevOLat);
    setDestLng(prevOLng);
    void computeRoute({
      oLabel: destination,
      dLabel: prevO,
      oLat: destLat,
      oLng: destLng,
      dLat: prevOLat,
      dLng: prevOLng,
    });
  };

  const handleQuickCorridor = (c: (typeof QUICK_CORRIDORS)[number]) => {
    setActiveCorridorId(c.id);
    setOrigin(c.origin);
    setOriginLat(c.oLat);
    setOriginLng(c.oLng);
    setDestination(c.destination);
    setDestLat(c.dLat);
    setDestLng(c.dLng);
    void computeRoute({
      oLabel: c.origin,
      dLabel: c.destination,
      oLat: c.oLat,
      oLng: c.oLng,
      dLat: c.dLat,
      dLng: c.dLng,
    });
  };

  const matchingOffers = useMemo(() => {
    const oTokens = origin
      .toLowerCase()
      .split(/[\s—–,-]+/)
      .filter((w) => w.length >= 4);
    const dTokens = destination
      .toLowerCase()
      .split(/[\s—–,-]+/)
      .filter((w) => w.length >= 4);

    const scored = offers.map((offer) => {
      const dep = offer.departure.toLowerCase();
      const dst = offer.destination.toLowerCase();
      let score = 0;
      if (oTokens.some((tok) => dep.includes(tok))) score += 2;
      if (dTokens.some((tok) => dst.includes(tok))) score += 2;
      return { offer, score };
    });

    const matches = scored
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.offer);

    return matches.length > 0 ? matches : offers.slice(0, 4);
  }, [offers, origin, destination]);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-brand">
            <GoogleMapsLogo className="w-4 h-4" />
            <span>
              {locale === 'fr'
                ? 'Studio de planification cartographique OpenStreetMap'
                : 'Interactive Campus Map Studio'}
            </span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink leading-[1.15]">
            {locale === 'fr'
              ? 'Planifiez et suivez votre trajet A → B en direct'
              : 'Plan & track your campus route live on the map'}
          </h1>
          <p className="text-sm sm:text-base text-ink-soft max-w-[68ch]">
            {locale === 'fr'
              ? 'Comparez les vrais itinéraires routiers calibrés pour Montréal, testez le suivi temps réel et contactez directement un étudiant sur votre corridor.'
              : 'Compare real Montreal-calibrated street routes, run real-time tracking, and connect directly with student drivers on your corridor.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setIsMapExpanded((v) => !v)}
            className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold text-ink bg-surface border border-border hover:border-brand rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            {isMapExpanded ? (
              <>
                <Minimize2 className="w-4 h-4 text-brand" />
                <span>
                  {locale === 'fr' ? 'Vue combinée' : 'Split view'}
                </span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4 text-brand" />
                <span>
                  {locale === 'fr' ? 'Agrandir la carte' : 'Expand map'}
                </span>
              </>
            )}
          </motion.button>

          <Tooltip
            content={
              locale === 'fr'
                ? 'Voir toutes les offres disponibles sous forme de liste et carte'
                : 'Switch to the complete list of available campus rides'
            }
            align="end"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onOpenOffers}
              className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold text-ink bg-surface border border-border hover:border-brand rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-brand" />
              <span>
                {locale === 'fr'
                  ? 'Voir toutes les offres'
                  : 'View all rides'}
              </span>
            </motion.button>
          </Tooltip>
        </div>
      </div>

      {/* Quick Montreal Campus Corridors Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-ink-soft mr-1">
          {locale === 'fr' ? 'Corridors populaires :' : 'Popular corridors:'}
        </span>
        {QUICK_CORRIDORS.map((c) => {
          const active = activeCorridorId === c.id;
          return (
            <motion.button
              key={c.id}
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => handleQuickCorridor(c)}
              className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                active
                  ? 'border-brand bg-brand text-brand-fg'
                  : 'border-border bg-surface text-ink hover:border-brand'
              }`}
            >
              {c.label}
            </motion.button>
          );
        })}
      </div>

      {/* Main Amplified Planner Workspace: Controls + Large Panoramic Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Card (Full-width compact strip when expanded, 4 cols normally) */}
        <motion.div
          layout
          transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
          className={`${
            isMapExpanded ? 'lg:col-span-12' : 'lg:col-span-4'
          } bg-surface border border-border rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs`}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void computeRoute();
            }}
            className="space-y-4"
          >
            <div
              className={
                isMapExpanded
                  ? 'grid grid-cols-1 md:grid-cols-2 gap-4 items-start'
                  : 'space-y-4'
              }
            >
              <LocationAutocompleteField
                id="planner-origin"
                label={
                  locale === 'fr'
                    ? 'Point de départ (A)'
                    : 'Pickup / Departure (A)'
                }
                value={origin}
                placeholder={t.publish.departurePlaceholder}
                mapsApiKey={mapsApiKey}
                quickPickLabel={
                  locale === 'fr'
                    ? 'Points de départ rapides'
                    : 'Quick pickup hubs'
                }
                onChange={(val, lat, lng) => {
                  setActiveCorridorId(null);
                  setOrigin(val);
                  setOriginLat(lat);
                  setOriginLng(lng);
                }}
              />

              {!isMapExpanded && (
                <div className="flex justify-end -my-2">
                  <Tooltip
                    content={
                      locale === 'fr'
                        ? 'Inverser le point de départ et la destination'
                        : 'Swap departure and destination'
                    }
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={handleSwap}
                      aria-label={
                        locale === 'fr'
                          ? 'Inverser départ et destination'
                          : 'Swap departure and destination'
                      }
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-ink bg-bg border border-border hover:border-brand rounded-xl inline-flex items-center gap-1.5 transition-colors"
                    >
                      <motion.span
                        animate={{ rotate: swapSpin }}
                        transition={{ duration: 0.32, ease: EDITORIAL_EASE }}
                        className="inline-flex"
                      >
                        <ArrowUpDown className="w-3.5 h-3.5 text-brand" />
                      </motion.span>
                      <span>{locale === 'fr' ? 'Inverser' : 'Swap'}</span>
                    </motion.button>
                  </Tooltip>
                </div>
              )}

              <LocationAutocompleteField
                id="planner-destination"
                label={
                  locale === 'fr'
                    ? 'Campus de destination (B)'
                    : 'Campus destination (B)'
                }
                value={destination}
                placeholder={t.publish.destinationPlaceholder}
                mapsApiKey={mapsApiKey}
                quickPickLabel={
                  locale === 'fr' ? 'Campus fréquents' : 'Popular campuses'
                }
                onChange={(val, lat, lng) => {
                  setActiveCorridorId(null);
                  setDestination(val);
                  setDestLat(lat);
                  setDestLng(lng);
                }}
              />
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <Tooltip
                className="flex-1 flex"
                content={
                  locale === 'fr'
                    ? 'Trace votre trajet A → B sur la carte interactive : choisissez un départ et un campus, comparez les itinéraires alternatifs et lancez le suivi temps réel.'
                    : 'Plots your A → B campus route on the live interactive map: compare alternative driving paths, toggle live tracking, and click matching student pins.'
                }
              >
                <motion.button
                  type="submit"
                  disabled={planning}
                  whileHover={{ scale: 1.008 }}
                  whileTap={{ scale: 0.985 }}
                  className="w-full min-h-[48px] px-5 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Route className="w-4 h-4 shrink-0" />
                  <span>
                    {planning
                      ? locale === 'fr'
                        ? 'Calcul du trajet…'
                        : 'Calculating route…'
                      : locale === 'fr'
                        ? 'Planifier le trajet A → B'
                        : 'Plan your A → B campus route'}
                  </span>
                </motion.button>
              </Tooltip>

              <Tooltip
                content={
                  locale === 'fr'
                    ? 'Lancer le parcours guidé de publication pré-rempli avec cet itinéraire'
                    : 'Launch the 4-step Publish wizard pre-filled with this exact route'
                }
              >
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() =>
                    onPublishPlannedRoute({
                      departure: origin,
                      destination,
                      departureLat: route?.origin.lat ?? originLat,
                      departureLng: route?.origin.lng ?? originLng,
                      destinationLat: route?.destination.lat ?? destLat,
                      destinationLng: route?.destination.lng ?? destLng,
                    })
                  }
                  className="min-h-[48px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-ink bg-bg border border-border hover:border-brand rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <PlusCircle className="w-4 h-4 text-highlight" />
                  <span>
                    {locale === 'fr' ? 'Publier ce trajet' : 'Post this ride'}
                  </span>
                </motion.button>
              </Tooltip>
            </div>

            {planError && (
              <p role="alert" className="text-xs font-medium text-danger">
                {planError}
              </p>
            )}
          </form>

          {/* Route Summary Metrics */}
          {route && (
            <div className="p-4 rounded-2xl bg-bg border border-border space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-brand shrink-0" />
                  <span>
                    {locale === 'fr'
                      ? 'Estimation Montréal'
                      : 'Montreal estimate'}
                  </span>
                </span>
                <span className="text-xs font-mono font-bold text-brand tabular-nums whitespace-nowrap shrink-0">
                  {route.durationMinutes} min · {route.distanceKm} km
                </span>
              </div>
              <p className="text-xs text-ink-soft leading-relaxed">
                {locale === 'fr'
                  ? `En partageant les frais d’essence avec 2 étudiants sur ${route.distanceKm} km, chacun économise sur son déplacement tout en respectant le cadre non lucratif du Québec.`
                  : `Sharing fuel expenses with 2 classmates over ${route.distanceKm} km cuts everyone’s commute cost within Quebec’s non-profit carpooling rules.`}
              </p>
            </div>
          )}

          {/* How It Works Compact Preview */}
          {!isMapExpanded && (
            <div className="pt-2 border-t border-border space-y-2.5">
              <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-highlight" />
                <span>
                  {locale === 'fr'
                    ? 'Planifier en 3 gestes'
                    : 'Plan in 3 quick steps'}
                </span>
              </p>
              <div className="grid grid-cols-3 gap-2 text-[11px] text-ink-soft">
                <div className="p-2.5 rounded-xl bg-bg border border-border">
                  <p className="font-semibold text-ink">1. Tracer</p>
                  <p className="mt-0.5">
                    {locale === 'fr'
                      ? 'Départ & campus.'
                      : 'Origin & campus.'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-bg border border-border">
                  <p className="font-semibold text-ink">2. Comparer</p>
                  <p className="mt-0.5">
                    {locale === 'fr'
                      ? 'Itinéraires OSM.'
                      : 'OSM routes.'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-bg border border-border">
                  <p className="font-semibold text-ink">3. Réserver</p>
                  <p className="mt-0.5">
                    {locale === 'fr'
                      ? 'Écrire au conducteur.'
                      : 'Message driver.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </motion.div>

        {/* Right Amplified Panoramic Interactive MapLibre Street Map */}
        <motion.div
          layout
          transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
          className={`${
            isMapExpanded ? 'lg:col-span-12' : 'lg:col-span-8'
          } space-y-5`}
        >
          <TripPlannerMap
            route={route}
            matchingOffers={matchingOffers}
            locale={locale}
            theme={theme}
            mapsApiKey={mapsApiKey}
            customReviews={customReviews}
            loading={planning}
            heightClass={
              isMapExpanded
                ? 'h-[580px] lg:h-[680px]'
                : 'h-[520px] lg:h-[620px]'
            }
            onSelectOffer={onSelectOffer}
            onViewDriver={onViewDriver}
          />

          {/* Matching Rides Along This Corridor */}
          <div className="bg-surface border border-border rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg sm:text-xl font-semibold text-ink">
                {locale === 'fr'
                  ? `Trajets étudiants compatibles (${matchingOffers.length})`
                  : `Matching student rides (${matchingOffers.length})`}
              </h2>
              <span className="text-xs text-ink-soft">
                {locale === 'fr'
                  ? 'Cliquez sur un trajet ou un conducteur'
                  : 'Click any ride or driver'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {matchingOffers.slice(0, 4).map((offer) => {
                const quickRating = getQuickDriverRating(
                  offer.author,
                  customReviews
                );
                return (
                  <motion.div
                    key={offer.id}
                    whileHover={{ y: -2 }}
                    className="p-4 rounded-2xl border border-border bg-bg hover:border-brand transition-colors space-y-2"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectOffer(offer)}
                      className="w-full text-left space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums text-ink-soft">
                        <span className="font-semibold text-brand">
                          {formatRideDate(offer.departureTime, locale)} ·{' '}
                          {formatRideTime24(offer.departureTime, locale)}
                        </span>
                        <span className="font-sans font-semibold text-ink">
                          {t.offers.seatsLabel(offer.seats)}
                        </span>
                      </div>
                      <p className="font-display text-base font-semibold text-ink line-clamp-1">
                        {offer.departure} → {offer.destination}
                      </p>
                    </button>

                    <div className="flex items-center justify-between text-xs text-ink-soft pt-1">
                      <button
                        type="button"
                        onClick={() => onViewDriver?.(offer.author)}
                        aria-label={
                          locale === 'fr'
                            ? `Voir le profil public de ${offer.author.firstName}`
                            : `View ${offer.author.firstName}'s public profile`
                        }
                        className="truncate inline-flex items-center gap-1.5 hover:text-brand transition-colors"
                      >
                        <Car className="w-3.5 h-3.5 text-brand shrink-0" />
                        <span className="truncate font-semibold text-ink">
                          {offer.author.firstName}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-highlight font-mono font-semibold shrink-0">
                          <Star className="w-3 h-3 fill-highlight text-highlight" />
                          {quickRating.rating.toFixed(1)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectOffer(offer)}
                        aria-label={
                          locale === 'fr'
                            ? `Voir le trajet ${offer.departure} vers ${offer.destination}`
                            : `View ride ${offer.departure} to ${offer.destination}`
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline shrink-0"
                      >
                        <span>{locale === 'fr' ? 'Voir' : 'View'}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
