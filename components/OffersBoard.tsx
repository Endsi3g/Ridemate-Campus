'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeftRight,
  Bell,
  Bookmark,
  Calendar,
  Clock,
  Fuel,
  List,
  Map as MapIcon,
  Repeat,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Users,
  X,
} from 'lucide-react';
import type {
  OfferSearchFilters,
  OfferSortBy,
  OfferTimeSlot,
  RideOffer,
} from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { CampusOffersMap } from '@/components/MapsWorkspace';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { RideCardSkeleton } from '@/components/ui/skeleton';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  estimateFuelShareCad,
  estimateOfferDistanceKm,
  getMontrealDateString,
  RIDE_PREFERENCE_KEYS,
  type RidePreferenceKey,
} from '@/lib/ridemate-rules';
import { formatCadAmount, formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const QUICK_CAMPUSES = [
  { key: '', label: null },
  { key: 'Université de Montréal', label: 'UdeM' },
  { key: 'Polytechnique', label: 'Polytechnique' },
  { key: 'HEC', label: 'HEC' },
  { key: 'Concordia', label: 'Concordia' },
  { key: 'McGill', label: 'McGill' },
  { key: 'UQAM', label: 'UQAM' },
  { key: 'ÉTS', label: 'ÉTS' },
  { key: 'Université Laval', label: 'ULaval' },
];

export function OffersBoard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale, theme } = useThemeLocale();
  const {
    publicOffers,
    sessionReady,
    favoriteIds,
    toggleFavorite,
    isOffline,
  } = useRideMateStore();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  // Initialize from URL query parameters so back-navigation preserves exact filter context
  const [departure, setDeparture] = useState(
    () => searchParams.get('from') ?? ''
  );
  const [destination, setDestination] = useState(
    () => searchParams.get('to') ?? ''
  );
  const [date, setDate] = useState(() => searchParams.get('date') ?? '');
  const [campus, setCampus] = useState(() => searchParams.get('campus') ?? '');
  const [timeSlot, setTimeSlot] = useState<OfferTimeSlot>(
    () => (searchParams.get('slot') as OfferTimeSlot) || 'all'
  );
  const [minSeats, setMinSeats] = useState<number>(() =>
    Math.max(1, Number(searchParams.get('seats') ?? '1') || 1)
  );
  const [prefs, setPrefs] = useState<string[]>(() =>
    (searchParams.get('prefs') ?? '').split(',').filter(Boolean)
  );
  const [sortBy, setSortBy] = useState<OfferSortBy>(
    () => (searchParams.get('sort') as OfferSortBy) || 'soonest'
  );

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [displayMode, setDisplayMode] = useState<'list' | 'split' | 'map'>(
    'split'
  );
  const [mobileMode, setMobileMode] = useState<'list' | 'map'>('list');
  const [hoveredOfferId, setHoveredOfferId] = useState<number | null>(null);
  const [offers, setOffers] = useState<RideOffer[]>(publicOffers);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<{
    what: string;
    why?: string;
    action: string;
    offline?: boolean;
  } | null>(null);
  const [alertBusy, setAlertBusy] = useState(false);

  const [todayIso] = useState(() => getMontrealDateString(new Date()));
  const [tomorrowIso] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return getMontrealDateString(d);
  });

  const activeFilters: OfferSearchFilters = useMemo(
    () => ({
      departure,
      destination,
      date,
      campus,
      timeSlot,
      minSeats,
      preferences: prefs,
      sortBy,
    }),
    [departure, destination, date, campus, timeSlot, minSeats, prefs, sortBy]
  );

  const hasActiveFilter = Boolean(
    departure.trim() ||
      destination.trim() ||
      date ||
      campus ||
      timeSlot !== 'all' ||
      minSeats > 1 ||
      prefs.length > 0
  );

  // Sync URL cleanly (debounced 250ms) and query RideMateApiClient
  const runSearch = useCallback(
    async (filters: OfferSearchFilters) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const results = await api.listPublicOffers(filters);
        setOffers(results);
        if (results.length === 0) {
          track('search_zero_results', {
            from: filters.departure ?? '',
            to: filters.destination ?? '',
            campus: filters.campus ?? '',
          });
        }
      } catch (err) {
        const apiErr = err as ApiError;
        setErrorMsg({
          what: t.errors.whatHappenedDefault,
          why: apiErr.isOffline ? t.errors.offlineWhy : t.errors.networkWhy,
          action: apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction,
          offline: apiErr.isOffline,
        });
      } finally {
        setLoading(false);
      }
    },
    [api, t, track]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      const qs = new URLSearchParams();
      if (departure.trim()) qs.set('from', departure.trim());
      if (destination.trim()) qs.set('to', destination.trim());
      if (date) qs.set('date', date);
      if (campus) qs.set('campus', campus);
      if (timeSlot !== 'all') qs.set('slot', timeSlot);
      if (minSeats > 1) qs.set('seats', String(minSeats));
      if (prefs.length > 0) qs.set('prefs', prefs.join(','));
      if (sortBy !== 'soonest') qs.set('sort', sortBy);
      const nextUrl = `/offers${qs.toString() ? `?${qs.toString()}` : ''}`;
      window.history.replaceState(null, '', nextUrl);
      void runSearch(activeFilters);
    }, 220);

    return () => clearTimeout(timer);
  }, [
    departure,
    destination,
    date,
    campus,
    timeSlot,
    minSeats,
    prefs,
    sortBy,
    activeFilters,
    runSearch,
    publicOffers,
  ]);

  const clearAllFilters = () => {
    setDeparture('');
    setDestination('');
    setDate('');
    setCampus('');
    setTimeSlot('all');
    setMinSeats(1);
    setPrefs([]);
    setSortBy('soonest');
  };

  const handleSwap = () => {
    setDeparture(destination);
    setDestination(departure);
  };

  const togglePref = (key: string) => {
    setPrefs((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const handleCreateAlert = async () => {
    setAlertBusy(true);
    try {
      await api.createCorridorAlert({
        origin: departure || 'Grand Montréal',
        destination: destination || campus || 'Campus',
        campus: campus || undefined,
      });
      track('corridor_alert_created', { origin: departure, destination });
      pushToast({ message: t.offers.alertCreated, variant: 'success' });
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setAlertBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      {/* Page Header — 1 primary CTA (Publish) if user wants to offer a ride, kept secondary on search board */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
            {t.offers.heading}
          </h1>
          <p className="text-base text-ink-soft">{t.offers.subheading}</p>
        </div>

        <div className="flex items-center gap-2">
          {/* Desktop view switcher */}
          <div
            role="group"
            aria-label={t.offers.viewList}
            className="hidden items-center rounded-[var(--radius-control)] border border-border bg-surface p-1 lg:inline-flex"
          >
            {(
              [
                { id: 'list', label: t.offers.viewList, icon: List },
                { id: 'split', label: t.offers.viewSplit, icon: MapIcon },
                { id: 'map', label: t.offers.viewMap, icon: MapIcon },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                aria-pressed={displayMode === mode.id}
                onClick={() => setDisplayMode(mode.id)}
                className={cn(
                  'min-h-[36px] rounded-[var(--radius-control)] px-3 text-xs font-medium transition-colors duration-150',
                  displayMode === mode.id
                    ? 'bg-brand text-brand-fg'
                    : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
                )}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Mobile/Tablet switcher (no hidden split bug!) */}
          <div
            role="group"
            aria-label={t.offers.viewList}
            className="inline-flex items-center rounded-[var(--radius-control)] border border-border bg-surface p-1 lg:hidden"
          >
            {(
              [
                { id: 'list', label: t.offers.viewList },
                { id: 'map', label: t.offers.viewMap },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                aria-pressed={mobileMode === mode.id}
                onClick={() => setMobileMode(mode.id)}
                className={cn(
                  'min-h-[36px] rounded-[var(--radius-control)] px-3 text-xs font-medium transition-colors duration-150',
                  mobileMode === mode.id
                    ? 'bg-brand text-brand-fg'
                    : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
                )}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter Bar — Visible labels above inputs, progressive disclosure */}
      <section
        aria-label={t.offers.advancedFilters}
        className="mt-8 rounded-[var(--radius-container)] border border-border bg-surface p-4 sm:p-6"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
          <div className="space-y-1.5 md:col-span-4">
            <label
              htmlFor="filter-departure"
              className="block text-sm font-medium text-ink"
            >
              {t.offers.filterDeparture}
            </label>
            <div className="relative">
              <input
                id="filter-departure"
                type="text"
                value={departure}
                onChange={(e) => setDeparture(e.target.value)}
                placeholder={t.publish.departurePlaceholder}
                className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-bg px-3 pr-9 text-sm text-ink placeholder:text-ink-soft/70 focus-visible:outline-2 focus-visible:outline-brand"
              />
              {departure && (
                <button
                  type="button"
                  aria-label={t.offers.clearFilters}
                  onClick={() => setDeparture('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-soft hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-center md:col-span-1">
            <Tooltip content={t.offers.swapAria}>
              <Button
                variant="outline"
                size="icon"
                aria-label={t.offers.swapAria}
                onClick={handleSwap}
              >
                <ArrowLeftRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </Tooltip>
          </div>

          <div className="space-y-1.5 md:col-span-4">
            <label
              htmlFor="filter-destination"
              className="block text-sm font-medium text-ink"
            >
              {t.offers.filterDestination}
            </label>
            <div className="relative">
              <input
                id="filter-destination"
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={t.publish.destinationPlaceholder}
                className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-bg px-3 pr-9 text-sm text-ink placeholder:text-ink-soft/70 focus-visible:outline-2 focus-visible:outline-brand"
              />
              {destination && (
                <button
                  type="button"
                  aria-label={t.offers.clearFilters}
                  onClick={() => setDestination('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-soft hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5 md:col-span-3">
            <label
              htmlFor="filter-date"
              className="block text-sm font-medium text-ink"
            >
              {t.offers.filterDate}
            </label>
            <input
              id="filter-date"
              type="date"
              min={todayIso}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-bg px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-brand"
            />
          </div>
        </div>

        {/* Quick Campus & Date Pills + More Filters Disclosure */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {QUICK_CAMPUSES.map((c) => {
              const active = campus === c.key;
              return (
                <button
                  key={c.key || 'all'}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCampus(c.key)}
                  className={cn(
                    'min-h-[36px] rounded-full border px-3 text-xs font-medium transition-colors duration-150',
                    active
                      ? 'border-brand bg-brand/10 text-brand'
                      : 'border-border bg-bg text-ink-soft hover:text-ink'
                  )}
                >
                  {c.label ?? t.offers.allCampuses}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={date === todayIso}
              onClick={() => setDate(date === todayIso ? '' : todayIso)}
              className={cn(
                'min-h-[36px] rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-colors duration-150',
                date === todayIso
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border bg-bg text-ink-soft hover:text-ink'
              )}
            >
              {t.offers.dateQuick.today}
            </button>
            <button
              type="button"
              aria-pressed={date === tomorrowIso}
              onClick={() => setDate(date === tomorrowIso ? '' : tomorrowIso)}
              className={cn(
                'min-h-[36px] rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-colors duration-150',
                date === tomorrowIso
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border bg-bg text-ink-soft hover:text-ink'
              )}
            >
              {t.offers.dateQuick.tomorrow}
            </button>

            <Button
              variant="outline"
              size="compact"
              aria-expanded={showAdvanced}
              onClick={() => setShowAdvanced((prev) => !prev)}
            >
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t.offers.advancedFilters}
            </Button>

            {hasActiveFilter && (
              <Button variant="ghost" size="compact" onClick={clearAllFilters}>
                {t.offers.clearFilters}
              </Button>
            )}
          </div>
        </div>

        {/* Progressive disclosure: Advanced Filters */}
        {showAdvanced && (
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="filter-timeslot"
                className="block text-sm font-medium text-ink"
              >
                {t.offers.timeSlotLabel}
              </label>
              <select
                id="filter-timeslot"
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value as OfferTimeSlot)}
                className="h-10 w-full rounded-[var(--radius-control)] border border-border bg-bg px-3 text-sm text-ink"
              >
                <option value="all">{t.offers.timeSlots.all}</option>
                <option value="morning">{t.offers.timeSlots.morning}</option>
                <option value="midday">{t.offers.timeSlots.midday}</option>
                <option value="evening">{t.offers.timeSlots.evening}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="filter-min-seats"
                className="block text-sm font-medium text-ink"
              >
                {t.offers.minSeatsLabel}
              </label>
              <select
                id="filter-min-seats"
                value={minSeats}
                onChange={(e) => setMinSeats(Number(e.target.value))}
                className="h-10 w-full rounded-[var(--radius-control)] border border-border bg-bg px-3 text-sm text-ink"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}+
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="filter-sort"
                className="block text-sm font-medium text-ink"
              >
                {t.offers.sortLabel}
              </label>
              <select
                id="filter-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as OfferSortBy)}
                className="h-10 w-full rounded-[var(--radius-control)] border border-border bg-bg px-3 text-sm text-ink"
              >
                <option value="soonest">{t.offers.sortOptions.soonest}</option>
                <option value="relevance">
                  {t.offers.sortOptions.relevance}
                </option>
                <option value="closest">{t.offers.sortOptions.closest}</option>
                <option value="rating">{t.offers.sortOptions.rating}</option>
                <option value="seats">{t.offers.sortOptions.seats}</option>
              </select>
            </div>

            <div className="space-y-2 sm:col-span-3">
              <p className="text-sm font-medium text-ink">
                {t.onboarding.amenitiesLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {RIDE_PREFERENCE_KEYS.map((prefKey: RidePreferenceKey) => {
                  const active = prefs.includes(prefKey);
                  return (
                    <button
                      key={prefKey}
                      type="button"
                      aria-pressed={active}
                      onClick={() => togglePref(prefKey)}
                      className={cn(
                        'min-h-[36px] rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-colors duration-150',
                        active
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border bg-bg text-ink-soft hover:text-ink'
                      )}
                    >
                      {t.prefs[prefKey]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Results Header + Subtle Non-Destructive Re-filter Progress Bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink-soft" aria-live="polite">
          {t.offers.resultsCount(offers.length)}
        </p>
        <p className="text-xs text-ink-soft">{t.offers.costSharingNotice}</p>
      </div>

      {loading && offers.length > 0 && (
        <div
          aria-hidden="true"
          className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-muted"
        >
          <div className="h-full w-1/3 animate-pulse rounded-full bg-brand" />
        </div>
      )}

      {errorMsg && (
        <div className="mt-6">
          <ErrorBanner
            whatHappened={errorMsg.what}
            why={errorMsg.why}
            whatToDo={errorMsg.action}
            isOffline={errorMsg.offline || isOffline}
            retryLabel={t.errors.retryButton}
            onRetry={() => void runSearch(activeFilters)}
          />
        </div>
      )}

      {/* Main Results Grid (Split / List / Map) */}
      <div
        className={cn(
          'mt-6 grid grid-cols-1 gap-6',
          displayMode === 'split' && 'lg:grid-cols-12'
        )}
      >
        {/* List Column */}
        <div
          className={cn(
            displayMode === 'map' && 'lg:hidden',
            displayMode === 'split' && 'lg:col-span-7',
            mobileMode === 'map' && 'hidden lg:block'
          )}
        >
          {!sessionReady || (loading && offers.length === 0) ? (
            <div className="space-y-4">
              <RideCardSkeleton />
              <RideCardSkeleton />
              <RideCardSkeleton />
            </div>
          ) : offers.length === 0 ? (
            <EmptyState
              variant={hasActiveFilter ? 'filtered-out' : 'first-run'}
              title={
                hasActiveFilter
                  ? t.offers.emptyFilteredTitle
                  : t.offers.emptyFirstRunTitle
              }
              body={
                hasActiveFilter
                  ? t.offers.emptyFilteredBody
                  : t.offers.emptyFirstRunBody
              }
              actionLabel={
                hasActiveFilter
                  ? t.offers.clearFilters
                  : t.offers.emptyCtaPublish
              }
              onAction={
                hasActiveFilter
                  ? clearAllFilters
                  : () => router.push('/publish')
              }
              secondaryActionLabel={
                hasActiveFilter ? t.offers.createCorridorAlert : undefined
              }
              onSecondaryAction={
                hasActiveFilter && !alertBusy
                  ? () => void handleCreateAlert()
                  : undefined
              }
              icon={
                hasActiveFilter ? undefined : (
                  <Bell className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                )
              }
            />
          ) : (
            <ul className="space-y-4">
              {offers.map((offer) => {
                const isSaved = favoriteIds.includes(offer.id);
                const km = offer.estimatedKm ?? estimateOfferDistanceKm(offer);
                const fuel = estimateFuelShareCad(km);

                return (
                  <li
                    key={offer.id}
                    onMouseEnter={() => setHoveredOfferId(offer.id)}
                    onMouseLeave={() => setHoveredOfferId(null)}
                    className="relative rounded-[var(--radius-container)] border border-border bg-surface p-6 transition-colors duration-150 hover:border-brand/50"
                  >
                    {/* Top meta row: Date/Time + Seats + Save button */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 font-mono text-sm tabular-nums text-ink">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <Clock
                            className="h-4 w-4 text-brand"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          {formatRideTime24(offer.departureTime, locale)}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-ink-soft">
                          <Calendar
                            className="h-4 w-4"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          {formatRideDate(offer.departureTime, locale)}
                        </span>
                        {offer.recurrenceDays &&
                          offer.recurrenceDays.length > 0 && (
                            <Badge variant="neutral">
                              <Repeat className="h-3 w-3" aria-hidden="true" />
                              {t.offers.recurringBadge}
                            </Badge>
                          )}
                        {offer.returnOfferId && (
                          <Badge variant="neutral">
                            {t.offers.roundTripBadge}
                          </Badge>
                        )}
                      </div>

                      <div className="relative z-10 flex items-center gap-2">
                        <Badge
                          variant={offer.seats > 0 ? 'success' : 'neutral'}
                        >
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          {t.offers.seatsLabel(offer.seats)}
                        </Badge>
                        <Tooltip
                          content={
                            isSaved
                              ? t.offers.removeFavorite
                              : t.offers.saveFavorite
                          }
                        >
                          <button
                            type="button"
                            aria-pressed={isSaved}
                            aria-label={
                              isSaved
                                ? t.offers.removeFavorite
                                : t.offers.saveFavorite
                            }
                            onClick={() => void toggleFavorite(offer.id)}
                            className={cn(
                              'inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border transition-colors duration-150',
                              isSaved
                                ? 'border-brand bg-brand/10 text-brand'
                                : 'border-border bg-bg text-ink-soft hover:text-ink'
                            )}
                          >
                            <Bookmark
                              className="h-4 w-4"
                              fill={isSaved ? 'currentColor' : 'none'}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          </button>
                        </Tooltip>
                      </div>
                    </div>

                    {/* Connected A -> B Corridor (Stretched-link heading for WCAG compliance) */}
                    <div className="mt-4 flex items-stretch gap-3">
                      <div
                        className="flex flex-col items-center py-1"
                        aria-hidden="true"
                      >
                        <span className="h-2.5 w-2.5 rounded-full border-2 border-ink bg-surface" />
                        <span className="my-1 w-px flex-1 bg-border" />
                        <span className="h-2.5 w-2.5 rounded-full bg-brand" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <h2 className="font-sans text-base font-semibold leading-snug text-ink">
                          <Link
                            href={`/offers/${offer.id}`}
                            className="after:absolute after:inset-0 focus-visible:outline-none"
                          >
                            {offer.departure}
                          </Link>
                        </h2>
                        <p className="text-base font-medium leading-snug text-ink-soft">
                          {offer.destination}
                        </p>
                      </div>
                    </div>

                    {/* Footer: Driver trust + Indicative SAAQ fuel share */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
                      <div className="relative z-10 flex items-center gap-3">
                        <Link
                          href={`/drivers/${offer.author.id}`}
                          className="inline-flex items-center gap-2.5 rounded-[var(--radius-control)] py-1 pr-2 text-sm hover:text-brand"
                        >
                          <span
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted font-display text-sm font-semibold text-ink"
                            aria-hidden="true"
                          >
                            {offer.author.firstName.slice(0, 1).toUpperCase()}
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 font-semibold text-ink">
                              {offer.author.firstName}
                              {offer.author.emailVerified && (
                                <ShieldCheck
                                  className="h-4 w-4 text-success"
                                  strokeWidth={1.75}
                                  aria-label={t.auth.verifiedBadge}
                                />
                              )}
                            </span>
                            <span className="block truncate text-xs text-ink-soft">
                              {offer.author.schoolName}
                              {offer.author.rating != null && (
                                <>
                                  {' · '}
                                  <Star
                                    className="mb-0.5 inline h-3 w-3 text-brand"
                                    fill="currentColor"
                                    aria-hidden="true"
                                  />{' '}
                                  {offer.author.rating.toFixed(1)}
                                </>
                              )}
                            </span>
                          </span>
                        </Link>
                      </div>

                      <div className="flex items-center gap-4 font-mono text-xs tabular-nums text-ink-soft">
                        <span className="inline-flex items-center gap-1">
                          <Fuel className="h-3.5 w-3.5" aria-hidden="true" />
                          {t.offers.fuelShareLabel(
                            formatCadAmount(fuel.perPassengerCad, locale)
                          )}
                        </span>
                        <span>
                          {km} {t.common.kmUnit}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Map Column */}
        <div
          className={cn(
            displayMode === 'list' && 'lg:hidden',
            displayMode === 'split' && 'lg:sticky lg:top-24 lg:col-span-5 lg:self-start',
            mobileMode === 'list' && 'hidden lg:block'
          )}
        >
          <CampusOffersMap
            offers={offers}
            hoveredOfferId={hoveredOfferId}
            onSelectOffer={(offer) => router.push(`/offers/${offer.id}`)}
            theme={theme}
            locale={locale}
            t={t}
          />
        </div>
      </div>
    </div>
  );
}
