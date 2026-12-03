'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Bookmark,
  BookmarkCheck,
  Calendar,
  Car,
  CheckCircle2,
  Columns2,
  List,
  Map as MapIcon,
  Plus,
  RotateCcw,
  Route,
  Search,
  Star,
} from 'lucide-react';
import { localizeSchoolName, type Locale } from '../lib/ridemate-rules';
import {
  formatRideDate,
  formatRideTime24,
  type Translations,
} from '../lib/i18n';
import { getQuickDriverRating } from '../lib/driver-track-record';
import { EDITORIAL_SPRING } from '../lib/motion-presets';
import type {
  DriverReview,
  PublicAuthor,
  RideOffer,
  ThemeMode,
} from './types';
import { CampusOffersMap } from './MapsWorkspace';
import { Tooltip } from './Tooltip';

export function OffersBoard({
  offers,
  loading,
  error,
  locale,
  theme = 'light',
  t,
  mapsApiKey,
  departureFilter,
  destinationFilter,
  dateFilter,
  onDepartureFilterChange,
  onDestinationFilterChange,
  onDateFilterChange,
  onClearFilters,
  onSelectOffer,
  onViewDriver,
  customReviews = [],
  onPublishClick,
  onOpenPlanner,
  favoriteIds = [],
  onToggleFavorite,
}: {
  offers: RideOffer[];
  loading: boolean;
  error: string | null;
  locale: Locale;
  theme?: ThemeMode;
  t: Translations;
  mapsApiKey: string;
  departureFilter: string;
  destinationFilter: string;
  dateFilter: string;
  onDepartureFilterChange: (v: string) => void;
  onDestinationFilterChange: (v: string) => void;
  onDateFilterChange: (v: string) => void;
  onClearFilters: () => void;
  onSelectOffer: (offer: RideOffer) => void;
  onViewDriver?: (author: PublicAuthor) => void;
  customReviews?: DriverReview[];
  onPublishClick: () => void;
  onOpenPlanner?: () => void;
  favoriteIds?: number[];
  onToggleFavorite?: (offer: RideOffer) => Promise<void>;
}) {
  const [displayMode, setDisplayMode] = useState<'split' | 'list' | 'map'>(
    'split'
  );
  const [hoveredOfferId, setHoveredOfferId] = useState<number | null>(null);

  const hasFilters = Boolean(
    departureFilter.trim() || destinationFilter.trim() || dateFilter.trim()
  );

  const renderRideCard = (offer: RideOffer) => {
    const isSaved = favoriteIds.includes(offer.id);
    const driverInitials = offer.author.firstName.slice(0, 2).toUpperCase();
    const driverStats = getQuickDriverRating(offer.author, customReviews);

    return (
      <article
        key={offer.id}
        role="button"
        tabIndex={0}
        onClick={() => onSelectOffer(offer)}
        onMouseEnter={() => setHoveredOfferId(offer.id)}
        onMouseLeave={() =>
          setHoveredOfferId((prev) => (prev === offer.id ? null : prev))
        }
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectOffer(offer);
          }
        }}
        aria-label={`${offer.departure} → ${offer.destination}, ${offer.author.firstName}`}
        className="group p-5 hover:bg-surface-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand transition-colors cursor-pointer"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0 flex-1">
            {/* Quiet 1-line unboxed timing & seat metadata */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-soft font-mono tabular-nums">
              <span className="font-semibold text-brand">
                {formatRideDate(offer.departureTime, locale)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-ink">
                {formatRideTime24(offer.departureTime, locale)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-sans text-ink font-medium">
                {t.offers.seatsLabel(offer.seats)}
              </span>
            </div>

            {/* Primary Route Headline */}
            <h2 className="font-display text-base sm:text-lg font-semibold text-ink group-hover:text-brand transition-colors leading-snug">
              {offer.departure}{' '}
              <span className="text-ink-soft font-normal mx-1">→</span>{' '}
              {offer.destination}
            </h2>

            {/* Optional Description */}
            {offer.description && (
              <p className="text-sm text-ink-soft line-clamp-2 max-w-2xl">
                {offer.description}
              </p>
            )}

            {/* Directly Below Description: Clickable Driver Profile + Vehicle */}
            <div className="pt-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Tooltip
                  align="start"
                  content={
                    locale === 'fr'
                      ? `Voir le profil public et l’historique de covoiturage de ${offer.author.firstName}`
                      : `View ${offer.author.firstName}’s public carpool track record & reviews`
                  }
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewDriver?.(offer.author);
                    }}
                    aria-label={
                      locale === 'fr'
                        ? `Voir le profil et les avis de ${offer.author.firstName}`
                        : `View profile and reviews of ${offer.author.firstName}`
                    }
                    className="flex items-center gap-2.5 min-w-0 text-left rounded-lg pr-2 py-0.5 -ml-0.5 hover:bg-surface-muted transition-colors"
                  >
                    <div className="w-8 h-8 rounded-full bg-brand text-brand-fg text-xs font-bold flex items-center justify-center shrink-0">
                      {driverInitials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-ink">
                        <span className="truncate hover:text-brand hover:underline">
                          {offer.author.firstName}
                        </span>
                        {offer.author.emailVerified && (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-success shrink-0"
                            aria-label={t.auth.verifiedBadge}
                          />
                        )}
                        <span className="inline-flex items-center gap-0.5 font-mono text-highlight">
                          <Star className="w-3 h-3 fill-current shrink-0" />
                          <span>{driverStats.rating.toFixed(1)}</span>
                          <span className="text-ink-soft font-sans font-normal">
                            ({driverStats.completedRides})
                          </span>
                        </span>
                        <span className="text-ink-soft font-normal">·</span>
                        <span className="text-ink-soft font-normal truncate">
                          {localizeSchoolName(offer.author.schoolName, locale)}
                        </span>
                      </div>
                      {(offer.vehicleModel || offer.vehicleColor) && (
                        <p className="text-xs text-ink font-medium flex items-center gap-1.5 mt-0.5">
                          <Car className="w-3.5 h-3.5 text-brand shrink-0" />
                          <span className="truncate">
                            {offer.vehicleModel ||
                              (locale === 'fr'
                                ? 'Véhicule étudiant'
                                : 'Student car')}
                            {offer.vehicleColor ? ` · ${offer.vehicleColor}` : ''}
                          </span>
                        </p>
                      )}
                    </div>
                  </button>
                </Tooltip>
              </div>

              <span className="text-xs font-semibold text-brand opacity-85 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all whitespace-nowrap">
                {locale === 'fr' ? 'Ouvrir le trajet →' : 'Open ride →'}
              </span>
            </div>
          </div>

          {/* Right Column: Optional Thumbnail + Animated Save Favorite Button */}
          <div className="flex flex-col items-end gap-2 shrink-0">
            {onToggleFavorite && (
              <Tooltip
                content={
                  isSaved ? t.offers.removeFavorite : t.offers.saveFavorite
                }
                align="end"
              >
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.88 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    void onToggleFavorite(offer);
                  }}
                  aria-pressed={isSaved}
                  aria-label={`${isSaved ? t.offers.removeFavorite : t.offers.saveFavorite} — ${offer.departure} → ${offer.destination}`}
                  className={`min-h-[42px] min-w-[42px] px-2.5 inline-flex items-center justify-center rounded-lg border transition-colors ${
                    isSaved
                      ? 'text-brand bg-brand/10 border-brand/35 hover:bg-brand/15'
                      : 'text-ink-soft bg-surface border-border hover:border-brand hover:text-brand'
                  }`}
                >
                  {isSaved ? (
                    <BookmarkCheck className="w-4 h-4" />
                  ) : (
                    <Bookmark className="w-4 h-4" />
                  )}
                </motion.button>
              </Tooltip>
            )}
            {offer.photoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={offer.photoUrl}
                alt={offer.vehicleModel || offer.departure}
                className="w-16 h-12 rounded-lg object-cover border border-border"
              />
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Page Title & Display Mode Switch + Planner Quick Link */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
            {t.offers.heading}
          </h1>
          <p className="text-sm text-ink-soft mt-1">{t.offers.subheading}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenPlanner && (
            <Tooltip
              content={
                locale === 'fr'
                  ? 'Planifier votre propre itinéraire A → B sur la carte interactive'
                  : 'Plan your own A → B route on the interactive map'
              }
            >
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={onOpenPlanner}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-ink bg-surface border border-border hover:border-brand hover:text-brand rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Route className="w-3.5 h-3.5 text-brand" />
                <span>
                  {locale === 'fr' ? 'Planifier un trajet' : 'Plan a trip'}
                </span>
              </motion.button>
            </Tooltip>
          )}

          <div
            role="tablist"
            aria-label={locale === 'fr' ? 'Mode d’affichage' : 'Display mode'}
            className="inline-flex items-center p-1 bg-surface-muted border border-border rounded-lg"
          >
            {(
              [
                {
                  id: 'split' as const,
                  icon: Columns2,
                  label: locale === 'fr' ? 'Liste + Carte' : 'Split',
                  hiddenMobile: true,
                  tip:
                    locale === 'fr'
                      ? 'Afficher les trajets et la carte côte à côte'
                      : 'Show rides and interactive map side by side',
                },
                {
                  id: 'list' as const,
                  icon: List,
                  label: t.offers.viewList,
                  hiddenMobile: false,
                  tip:
                    locale === 'fr'
                      ? 'Afficher uniquement la liste des offres'
                      : 'Show ride cards in full-width list',
                },
                {
                  id: 'map' as const,
                  icon: MapIcon,
                  label: t.offers.viewMap,
                  hiddenMobile: false,
                  tip:
                    locale === 'fr'
                      ? 'Afficher la carte interactive en plein écran'
                      : 'Show full-width interactive map',
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = displayMode === tab.id;
              return (
                <Tooltip key={tab.id} content={tab.tip} align="end">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setDisplayMode(tab.id)}
                    className={`${
                      tab.hiddenMobile ? 'hidden lg:inline-flex' : 'inline-flex'
                    } relative min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors items-center gap-1.5 whitespace-nowrap ${
                      active ? 'text-ink' : 'text-ink-soft hover:text-ink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="offers-display-mode-bg"
                        transition={EDITORIAL_SPRING}
                        className="absolute inset-0 bg-surface rounded-md shadow-xs border border-border/60"
                      />
                    )}
                    <Icon className="w-3.5 h-3.5 relative z-10" />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                </Tooltip>
              );
            })}
          </div>
        </div>
      </div>

      {/* Filter Bar (Departure, Destination, Date) */}
      <div className="bg-surface border border-border rounded-xl p-4 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label
              htmlFor="filter-departure"
              className="block text-xs font-medium text-ink-soft mb-1"
            >
              {t.offers.departureLabel}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-ink-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="filter-departure"
                type="text"
                value={departureFilter}
                onChange={(e) => onDepartureFilterChange(e.target.value)}
                placeholder={t.offers.filterDeparture}
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-lg border border-border bg-bg text-ink placeholder:text-ink-soft/70 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
              />
            </div>
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="filter-destination"
              className="block text-xs font-medium text-ink-soft mb-1"
            >
              {t.offers.destinationLabel}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-ink-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="filter-destination"
                type="text"
                value={destinationFilter}
                onChange={(e) => onDestinationFilterChange(e.target.value)}
                placeholder={t.offers.filterDestination}
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-lg border border-border bg-bg text-ink placeholder:text-ink-soft/70 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="filter-date"
              className="block text-xs font-medium text-ink-soft mb-1"
            >
              {t.offers.filterDate}
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-ink-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="filter-date"
                type="date"
                value={dateFilter}
                onChange={(e) => onDateFilterChange(e.target.value)}
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-lg border border-border bg-bg text-ink font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
              />
            </div>
          </div>

          <div className="md:col-span-1 flex justify-end">
            {hasFilters && (
              <Tooltip content={t.offers.clearFilters} align="end">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={onClearFilters}
                  aria-label={t.offers.clearFilters}
                  className="min-h-[44px] w-full md:w-auto px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted border border-border rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="md:sr-only">{t.offers.clearFilters}</span>
                </motion.button>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {/* Cost-sharing quiet reminder */}
      <p className="text-xs text-ink-soft px-1">{t.offers.costSharingNotice}</p>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-danger/30 bg-danger/10 text-sm text-danger"
        >
          {error}
        </div>
      )}

      {/* Loading State */}
      {loading && offers.length === 0 ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-32 rounded-xl border border-border bg-surface animate-pulse p-5"
            />
          ))}
        </div>
      ) : offers.length === 0 ? (
        <div className="bg-surface border border-border rounded-xl p-10 text-center max-w-xl mx-auto">
          <h2 className="font-display text-lg font-semibold text-ink">
            {t.offers.emptyTitle}
          </h2>
          <p className="text-sm text-ink-soft mt-2">{t.offers.emptyBody}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onPublishClick}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {t.offers.emptyCta}
            </motion.button>
            {hasFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-ink border border-border hover:bg-surface-muted rounded-lg transition-colors whitespace-nowrap"
              >
                {t.offers.clearFilters}
              </button>
            )}
          </div>
        </div>
      ) : displayMode === 'map' ? (
        <CampusOffersMap
          offers={offers}
          locale={locale}
          theme={theme}
          mapsApiKey={mapsApiKey}
          customReviews={customReviews}
          onSelectOffer={onSelectOffer}
          onViewDriver={onViewDriver}
          highlightedOfferId={hoveredOfferId}
          heightClass="h-[560px]"
        />
      ) : displayMode === 'list' ? (
        <div className="divide-y divide-border bg-surface border border-border rounded-xl overflow-hidden shadow-xs">
          {offers.map(renderRideCard)}
        </div>
      ) : (
        /* Default Desktop Split View: Clickable Ride Cards Left + Sticky Interactive OSM Map Right */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 divide-y divide-border bg-surface border border-border rounded-xl overflow-hidden shadow-xs">
            {offers.map(renderRideCard)}
          </div>
          <div className="hidden lg:block lg:col-span-5 sticky top-20">
            <CampusOffersMap
              offers={offers}
              locale={locale}
              theme={theme}
              mapsApiKey={mapsApiKey}
              customReviews={customReviews}
              onSelectOffer={onSelectOffer}
              onViewDriver={onViewDriver}
              highlightedOfferId={hoveredOfferId}
              heightClass="h-[600px]"
            />
          </div>
        </div>
      )}
    </section>
  );
}
