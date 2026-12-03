'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import Markdown from 'react-markdown';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Bookmark,
  BookmarkCheck,
  Car,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Globe,
  MapPin,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import {
  computeHaversineKm,
  estimateDrivingMinutes,
  localizeSchoolName,
  type Locale,
} from '../lib/ridemate-rules';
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
  PublicAuthor,
  RideOffer,
  ThemeMode,
  UserProfile,
} from './types';
import { RideDetailMap } from './MapsWorkspace';
import { Tooltip } from './Tooltip';

const PREF_LABELS: Record<Locale, Record<string, string>> = {
  fr: {
    non_fumeur: 'Non-fumeur',
    bagages: 'Espace sac / bagages',
    musique_calme: 'Musique calme',
    detour_flexible: 'Détour flexible',
    ponctuel: 'Départ ponctuel',
  },
  en: {
    non_fumeur: 'Non-smoking',
    bagages: 'Backpack / trunk space',
    musique_calme: 'Calm music',
    detour_flexible: 'Flexible pickup',
    ponctuel: 'Punctual departure',
  },
};

export function OfferDetail({
  offer,
  currentUser,
  locale,
  theme = 'light',
  t,
  mapsApiKey,
  customReviews = [],
  onBack,
  onContact,
  onViewDriver,
  onRequireAuth,
  onReportOffer,
  onBlockDriver,
  isFavorite = false,
  onToggleFavorite,
  onCheckReservation,
  onToggleReservation,
}: {
  offer: RideOffer;
  currentUser: UserProfile | null;
  locale: Locale;
  theme?: ThemeMode;
  t: Translations;
  mapsApiKey: string;
  customReviews?: DriverReview[];
  onBack: () => void;
  onContact: (offer: RideOffer) => void;
  onViewDriver?: (author: PublicAuthor) => void;
  onRequireAuth: () => void;
  onReportOffer: (offerId: number) => void;
  onBlockDriver: (driverId: number, driverFirstName: string) => Promise<void>;
  isFavorite?: boolean;
  onToggleFavorite?: (offer: RideOffer) => Promise<void>;
  onCheckReservation?: (offerId: number) => Promise<boolean>;
  onToggleReservation?: (offer: RideOffer, reserve: boolean) => Promise<boolean>;
}) {
  const isOwnOffer = currentUser?.id === offer.authorId;
  const driverInitials = offer.author.firstName.slice(0, 2).toUpperCase();
  const driverStats = getQuickDriverRating(offer.author, customReviews);

  const [isReserved, setIsReserved] = useState(false);
  const [reservingSeat, setReservingSeat] = useState(false);

  useEffect(() => {
    let active = true;
    if (!currentUser || isOwnOffer || !onCheckReservation) {
      queueMicrotask(() => {
        if (active) setIsReserved(false);
      });
      return () => {
        active = false;
      };
    }
    void onCheckReservation(offer.id).then((reserved) => {
      if (active) setIsReserved(reserved);
    });
    return () => {
      active = false;
    };
  }, [currentUser, isOwnOffer, offer.id, onCheckReservation]);

  // Real OpenStreetMap road polyline & ETA via shared route cache
  const [routePolyline, setRoutePolyline] = useState<string | null>(null);
  const [routeCoordinates, setRouteCoordinates] = useState<
    [number, number][] | null
  >(null);
  const [routeDistanceKm, setRouteDistanceKm] = useState<number | null>(null);
  const [routeDurationMin, setRouteDurationMin] = useState<number | null>(null);
  const [routeLoading, setRouteLoading] = useState(true);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setRouteLoading(true);
    });
    void fetchRealRoadRoute({
      originLabel: offer.departure,
      destinationLabel: offer.destination,
      originLat: offer.departureLat,
      originLng: offer.departureLng,
      destinationLat: offer.destinationLat,
      destinationLng: offer.destinationLng,
    }).then((route) => {
      if (!active) return;
      if (route) {
        setRoutePolyline(route.encodedPolyline ?? null);
        setRouteCoordinates(
          Array.isArray(route.coordinates) && route.coordinates.length >= 2
            ? route.coordinates
            : null
        );
        setRouteDistanceKm(route.distanceKm ?? null);
        setRouteDurationMin(route.durationMinutes ?? null);
      }
      setRouteLoading(false);
    });
    return () => {
      active = false;
    };
  }, [
    offer.id,
    offer.departure,
    offer.destination,
    offer.departureLat,
    offer.departureLng,
    offer.destinationLat,
    offer.destinationLng,
  ]);

  const fallbackKm =
    typeof offer.departureLat === 'number' &&
    typeof offer.departureLng === 'number' &&
    typeof offer.destinationLat === 'number' &&
    typeof offer.destinationLng === 'number'
      ? Math.round(
          computeHaversineKm(
            { lat: offer.departureLat, lng: offer.departureLng },
            { lat: offer.destinationLat, lng: offer.destinationLng }
          ) *
            1.24 *
            10
        ) / 10
      : null;

  const displayKm = routeDistanceKm ?? fallbackKm;
  const displayMin =
    routeDurationMin ??
    (displayKm !== null ? estimateDrivingMinutes(displayKm) : null);

  // Gemini Maps Grounding state (Safe Public Meeting Spots)
  const [spotsLoading, setSpotsLoading] = useState(false);
  const [spotsText, setSpotsText] = useState<string | null>(null);
  const [spotsLinks, setSpotsLinks] = useState<
    Array<{ title: string; uri: string }>
  >([]);
  const [spotsError, setSpotsError] = useState<string | null>(null);

  // Gemini Search Grounding state (Commute Advisories & Quebec Rules)
  const [infoLoading, setInfoLoading] = useState(false);
  const [infoText, setInfoText] = useState<string | null>(null);
  const [infoSources, setInfoSources] = useState<
    Array<{ title: string; uri: string }>
  >([]);
  const [infoError, setInfoError] = useState<string | null>(null);

  const [blocking, setBlocking] = useState(false);

  const fetchMeetingSpots = async () => {
    setSpotsLoading(true);
    setSpotsError(null);
    try {
      const res = await fetch('/api/grounding/meeting-spots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location: offer.departure,
          destination: offer.destination,
          lat: offer.departureLat ?? 45.5017,
          lng: offer.departureLng ?? -73.6157,
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSpotsError(data.error || t.common.errorGeneric);
        return;
      }
      setSpotsText(data.text || '');
      setSpotsLinks(Array.isArray(data.places) ? data.places : []);
    } catch {
      setSpotsError(t.common.errorGeneric);
    } finally {
      setSpotsLoading(false);
    }
  };

  const fetchCampusInfo = async (mode: 'transit' | 'rules') => {
    setInfoLoading(true);
    setInfoError(null);
    try {
      const res = await fetch('/api/grounding/campus-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          departure: offer.departure,
          destination: offer.destination,
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInfoError(data.error || t.common.errorGeneric);
        return;
      }
      setInfoText(data.text || '');
      setInfoSources(Array.isArray(data.sources) ? data.sources : []);
    } catch {
      setInfoError(t.common.errorGeneric);
    } finally {
      setInfoLoading(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-7">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink min-h-[44px] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.offers.backToList}</span>
        </motion.button>

        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-mono tabular-nums text-ink-soft">
          <span className="font-semibold text-brand">
            {formatRideDate(offer.departureTime, locale)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-ink">
            {formatRideTime24(offer.departureTime, locale)}
          </span>
          {displayKm !== null && displayMin !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-ink">
                ~{displayKm} km · {displayMin} min
              </span>
            </>
          )}
        </div>
      </div>

      {/* Optional Ride / Vehicle Photo Banner */}
      {offer.photoUrl && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
          className="rounded-3xl overflow-hidden border border-border bg-surface-muted max-h-[340px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={offer.photoUrl}
            alt={offer.vehicleModel || `${offer.departure} → ${offer.destination}`}
            className="w-full h-[240px] sm:h-[320px] object-cover"
          />
        </motion.div>
      )}

      {/* Full-Width Single-Column Editorial Offer Workspace: Panoramic Map First -> Driver Notes & Public Profile -> Vehicle & Contact */}
      <div className="bg-surface border border-border rounded-3xl p-6 sm:p-8 lg:p-10 space-y-8 shadow-xs">
        {/* Route Title & Key Trip Metadata */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-ink-soft">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Users className="w-4 h-4 text-brand" />
              {t.offers.seatsLabel(offer.seats)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium">{t.offers.status[offer.status]}</span>
            {displayMin !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-ink font-medium">
                  <Clock className="w-4 h-4 text-highlight" />
                  {displayMin} min
                </span>
              </>
            )}
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold text-ink leading-[1.15]">
            {offer.departure}{' '}
            <span className="text-ink-soft font-normal">→</span>{' '}
            {offer.destination}
          </h1>
        </div>

        {/* 1. Full-Width Panoramic Interactive MapLibre Street Route A -> B directly above Driver Notes */}
        <RideDetailMap
          offer={offer}
          locale={locale}
          theme={theme}
          mapsApiKey={mapsApiKey}
          heightClass="h-[440px] lg:h-[520px]"
          encodedPolyline={routePolyline}
          routeCoordinates={routeCoordinates}
          routeDistanceKm={displayKm}
          routeDurationMin={displayMin}
          routeLoading={routeLoading}
        />

        {/* 2. Précisions du conducteur + Clickable Dedicated Driver Profile */}
        <div className="border-t border-border pt-8 space-y-5">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
            {locale === 'fr'
              ? `Précisions du conducteur · ${offer.author.firstName}`
              : `Driver notes · ${offer.author.firstName}`}
          </h2>

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => onViewDriver?.(offer.author)}
            className="w-full text-left p-5 sm:p-6 rounded-2xl border border-border bg-bg hover:border-brand transition-colors group"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-brand text-brand-fg font-display font-bold text-lg flex items-center justify-center shrink-0">
                {driverInitials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-display text-lg sm:text-xl font-semibold text-ink group-hover:text-brand transition-colors truncate">
                    {offer.author.firstName}
                  </p>
                  {offer.author.emailVerified && (
                    <CheckCircle2
                      className="w-4 h-4 text-success shrink-0"
                      aria-label={t.auth.verifiedBadge}
                    />
                  )}
                </div>
                <p className="text-sm text-ink-soft truncate">
                  {localizeSchoolName(offer.author.schoolName, locale)}
                </p>
                <div className="flex flex-wrap items-center gap-2.5 mt-1.5">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-ink font-mono tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-highlight text-highlight" />
                    {driverStats.rating.toFixed(1)}
                  </span>
                  <span className="text-xs text-ink-soft">
                    · {driverStats.completedRides}{' '}
                    {locale === 'fr' ? 'covoiturages' : 'carpools'}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand whitespace-nowrap shrink-0">
                <span className="hidden sm:inline">
                  {locale === 'fr' ? 'Voir le profil' : 'View profile'}
                </span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </div>
          </motion.button>

          <p className="text-base text-ink leading-relaxed max-w-[72ch]">
            {offer.description || t.offers.noNotes}
          </p>

          {/* Ride Preferences Checklist */}
          {offer.ridePreferences.length > 0 && (
            <div className="pt-2 space-y-2.5">
              <h3 className="text-xs font-semibold text-ink-soft flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-highlight" />
                <span>
                  {locale === 'fr'
                    ? 'Conditions et confort du trajet'
                    : 'Ride preferences & comfort'}
                </span>
              </h3>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink">
                {offer.ridePreferences.map((pref) => (
                  <span
                    key={pref}
                    className="inline-flex items-center gap-1.5 font-medium"
                  >
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                    <span>{PREF_LABELS[locale][pref] || pref}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 3. Véhicule du trajet & Connection / Contact Actions */}
        <div className="border-t border-border pt-8 space-y-5">
          <div className="p-5 sm:p-6 rounded-2xl bg-bg border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-ink-soft flex items-center gap-1.5">
                <Car className="w-4 h-4 text-brand" />
                <span>
                  {locale === 'fr' ? 'Véhicule du trajet' : 'Ride vehicle'}
                </span>
              </p>
              <p className="font-display text-lg font-semibold text-ink">
                {offer.vehicleModel ||
                  (locale === 'fr'
                    ? 'Véhicule confirmé par message'
                    : 'Vehicle confirmed in chat')}
                {offer.vehicleColor ? (
                  <span className="font-sans text-sm font-normal text-ink-soft">
                    {' '}
                    · {offer.vehicleColor}
                  </span>
                ) : null}
              </p>
            </div>

            {currentUser && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success bg-success/10 border border-success/25 px-3.5 py-1.5 rounded-xl self-start sm:self-center whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{locale === 'fr' ? 'Connecté' : 'Signed in'}</span>
              </span>
            )}
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3.5">
            {isOwnOffer ? (
              <div className="flex-1 p-4 rounded-xl bg-bg border border-border text-sm font-medium text-ink-soft text-center">
                {t.offers.ownOfferNote}
              </div>
            ) : currentUser ? (
              <>
                {onToggleReservation && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.008 }}
                    whileTap={{ scale: 0.985 }}
                    disabled={
                      reservingSeat ||
                      (!isReserved && (offer.status !== 'open' || offer.seats < 1))
                    }
                    onClick={async () => {
                      setReservingSeat(true);
                      try {
                        const next = await onToggleReservation(offer, !isReserved);
                        setIsReserved(next);
                      } finally {
                        setReservingSeat(false);
                      }
                    }}
                    className={`flex-1 min-h-[52px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm sm:text-base font-semibold rounded-xl border transition-colors whitespace-nowrap disabled:opacity-50 ${
                      isReserved
                        ? 'bg-emerald-600/12 text-emerald-700 dark:text-emerald-300 border-emerald-600/35 hover:bg-emerald-600/20'
                        : 'bg-ink text-bg border-ink hover:opacity-90'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {reservingSeat
                        ? t.common.loading
                        : isReserved
                          ? locale === 'fr'
                            ? 'Place réservée · Annuler'
                            : 'Seat reserved · Cancel'
                          : locale === 'fr'
                            ? 'Réserver ma place (1 clic)'
                            : 'Reserve 1 seat'}
                    </span>
                  </motion.button>
                )}
                <Tooltip
                  className="flex-1 flex"
                  content={
                    locale === 'fr'
                      ? 'Ouvrir le parcours complet de demande de place et message privé'
                      : 'Start the guided seat request & private message flow'
                  }
                >
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.008 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => onContact(offer)}
                    disabled={offer.status !== 'open' && !isReserved}
                    className="w-full min-h-[52px] inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm sm:text-base font-semibold text-brand-fg bg-brand hover:bg-brand-hover disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    <span>
                      {t.offers.contactDriver} {offer.author.firstName}
                    </span>
                  </motion.button>
                </Tooltip>
              </>
            ) : (
              <motion.button
                type="button"
                whileHover={{ scale: 1.008 }}
                whileTap={{ scale: 0.985 }}
                onClick={onRequireAuth}
                className="flex-1 min-h-[52px] inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm sm:text-base font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>{t.offers.signInToContact}</span>
              </motion.button>
            )}

            {onToggleFavorite && (
              <Tooltip
                className="sm:w-auto flex"
                content={
                  isFavorite
                    ? t.offers.removeFavorite
                    : t.offers.saveFavorite
                }
              >
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => void onToggleFavorite(offer)}
                  aria-pressed={isFavorite}
                  className={`w-full sm:w-auto min-h-[52px] inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                    isFavorite
                      ? 'text-highlight bg-highlight/10 border-highlight/35 hover:bg-highlight/15'
                      : 'text-ink bg-surface border-border hover:border-brand hover:text-brand'
                  }`}
                >
                  <motion.span
                    key={isFavorite ? 'saved' : 'unsaved'}
                    initial={{ scale: 0.7 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 20 }}
                    className="inline-flex"
                  >
                    {isFavorite ? (
                      <BookmarkCheck className="w-4 h-4" />
                    ) : (
                      <Bookmark className="w-4 h-4" />
                    )}
                  </motion.span>
                  <span>
                    {isFavorite ? t.offers.savedLabel : t.offers.saveFavorite}
                  </span>
                </motion.button>
              </Tooltip>
            )}
          </div>

          {/* Cost-Sharing & Safety Checklist */}
          <div className="space-y-3 pt-2 text-sm text-ink-soft leading-relaxed max-w-[75ch]">
            <p>{t.offers.costSharingNotice}</p>
            <div className="p-4 rounded-2xl bg-bg border border-border flex gap-3 text-ink text-xs sm:text-sm">
              <ShieldAlert className="w-4 h-4 text-highlight shrink-0 mt-0.5" />
              <span>{t.offers.safetyNotice}</span>
            </div>
            <p className="text-xs text-ink-soft">
              {t.offers.privacyProtectedNote}
            </p>
          </div>

          {/* Report & Block */}
          {currentUser && !isOwnOffer && (
            <div className="border-t border-border pt-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => onReportOffer(offer.id)}
                className="inline-flex items-center gap-2 text-ink-soft hover:text-ink min-h-[40px] transition-colors"
              >
                <Flag className="w-4 h-4 text-highlight" />
                <span>{t.offers.reportOffer}</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={blocking}
                onClick={async () => {
                  setBlocking(true);
                  try {
                    await onBlockDriver(
                      offer.authorId,
                      offer.author.firstName
                    );
                  } finally {
                    setBlocking(false);
                  }
                }}
                className="inline-flex items-center gap-2 text-ink-soft hover:text-danger min-h-[40px] transition-colors"
              >
                <Ban className="w-4 h-4" />
                <span>{t.offers.blockDriver}</span>
              </motion.button>
            </div>
          )}
        </div>
      </div>

      {/* Grounded Practical Helpers — Full-Width Spacious Single Column */}
      <div className="space-y-5">
        <div className="bg-surface border border-border rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-ink">
              <MapPin className="w-5 h-5 text-brand" />
              <h2 className="font-display text-xl font-semibold">
                {t.grounding.meetingSpotsTitle}
              </h2>
            </div>
            <p className="text-sm text-ink-soft leading-relaxed max-w-[70ch]">
              {t.grounding.meetingSpotsSubtitle}
            </p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => void fetchMeetingSpots()}
            disabled={spotsLoading}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-ink bg-bg hover:border-brand border border-border rounded-xl transition-colors whitespace-nowrap"
          >
            {spotsLoading
              ? t.grounding.meetingSpotsLoading
              : t.grounding.meetingSpotsButton}
          </motion.button>

          {spotsError && (
            <p role="alert" className="text-xs text-danger">
              {spotsError}
            </p>
          )}

          {spotsText && (
            <div className="pt-3 border-t border-border space-y-3">
              <div className="prose prose-sm dark:prose-invert max-w-[75ch] text-sm leading-relaxed text-ink">
                <Markdown>{spotsText}</Markdown>
              </div>
              {spotsLinks.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-border">
                  <p className="text-xs font-semibold text-ink">
                    {t.grounding.mapsLinksLabel}
                  </p>
                  <ul className="space-y-1.5">
                    {spotsLinks.map((place) => (
                      <li key={place.uri}>
                        <a
                          href={place.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span>{place.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="bg-surface border border-border rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-ink">
              <Globe className="w-5 h-5 text-brand" />
              <h2 className="font-display text-xl font-semibold">
                {t.grounding.campusInfoTitle}
              </h2>
            </div>
            <p className="text-sm text-ink-soft leading-relaxed max-w-[70ch]">
              {t.grounding.campusInfoSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => void fetchCampusInfo('transit')}
              disabled={infoLoading}
              className="min-h-[44px] px-4 py-2.5 text-sm font-semibold text-ink bg-bg hover:border-brand border border-border rounded-xl transition-colors whitespace-nowrap"
            >
              {infoLoading
                ? t.grounding.campusInfoLoading
                : t.grounding.campusInfoTransitBtn}
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => void fetchCampusInfo('rules')}
              disabled={infoLoading}
              className="min-h-[44px] px-4 py-2.5 text-sm font-semibold text-ink bg-bg hover:border-brand border border-border rounded-xl transition-colors whitespace-nowrap"
            >
              {t.grounding.campusInfoRulesBtn}
            </motion.button>
          </div>

          {infoError && (
            <p role="alert" className="text-xs text-danger">
              {infoError}
            </p>
          )}

          {infoText && (
            <div className="pt-3 border-t border-border space-y-3">
              <div className="prose prose-sm dark:prose-invert max-w-[75ch] text-sm leading-relaxed text-ink">
                <Markdown>{infoText}</Markdown>
              </div>
              {infoSources.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-border">
                  <p className="text-xs font-semibold text-ink">
                    {t.grounding.sourcesLabel}
                  </p>
                  <ul className="space-y-1.5">
                    {infoSources.slice(0, 5).map((src) => (
                      <li key={src.uri}>
                        <a
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate max-w-[340px]">
                            {src.title}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
