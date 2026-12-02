'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Bell,
  Bookmark,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  List,
  Map as MapIcon,
  Repeat,
  Route,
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { RideCardSkeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  estimateOfferDistanceKm,
  getMontrealDateString,
  RIDE_PREFERENCE_KEYS,
  type RidePreferenceKey,
} from '@/lib/ridemate-rules';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const QUICK_CAMPUSES = [
  { key: '', label: null },
  { key: 'Riverains', label: 'CFP des Riverains' },
  { key: 'Félix-Leclerc', label: 'É.S. Félix-Leclerc' },
  { key: 'Moulins — Terrebonne', label: 'CFP des Moulins (TB)' },
  { key: 'Industries', label: 'CFP des Moulins (Masc.)' },
  { key: 'Jean-Baptiste-Meilleur', label: 'Jean-Baptiste-Meilleur' },
  { key: 'Armand-Corbeil', label: 'Armand-Corbeil' },
];

export function OffersBoard() {
  const router = useAppRouter();
  const searchParams = useSearchParams();
  const { t, locale, theme } = useThemeLocale();
  const {
    schools,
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
  const [savedOnly, setSavedOnly] = useState(
    () => searchParams.get('saved') === '1'
  );

  const [schoolComboboxOpen, setSchoolComboboxOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [favBusyId, setFavBusyId] = useState<number | null>(null);
  const [swapSpin, setSwapSpin] = useState(0);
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

  const activeAdvancedCount =
    (timeSlot !== 'all' ? 1 : 0) +
    (minSeats > 1 ? 1 : 0) +
    (sortBy !== 'soonest' ? 1 : 0) +
    prefs.length;

  const hasActiveFilter = Boolean(
    departure.trim() ||
      destination.trim() ||
      date ||
      campus ||
      savedOnly ||
      activeAdvancedCount > 0
  );

  const displayedOffers = useMemo(
    () =>
      savedOnly
        ? offers.filter((o) => favoriteIds.includes(o.id))
        : offers,
    [offers, savedOnly, favoriteIds]
  );

  const placeSuggestions = useMemo(() => {
    const hubs = [
      'Gare Exo Repentigny — Stationnement incitatif',
      'Terminus Terrebonne — Exo',
      'Gare Exo Mascouche — Stationnement incitatif',
      'Terminus Repentigny',
    ];
    const seen = new Set<string>(hubs);
    for (const s of schools) {
      if (s.name) seen.add(s.name);
    }
    return [...seen];
  }, [schools]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; onClear: () => void }> = [];
    if (departure.trim()) {
      chips.push({
        id: 'from',
        label: `${t.offers.filterDeparture}: ${departure.trim()}`,
        onClear: () => setDeparture(''),
      });
    }
    if (destination.trim()) {
      chips.push({
        id: 'to',
        label: `${t.offers.filterDestination}: ${destination.trim()}`,
        onClear: () => setDestination(''),
      });
    }
    if (campus) {
      chips.push({
        id: 'campus',
        label: campus,
        onClear: () => setCampus(''),
      });
    }
    if (date) {
      chips.push({
        id: 'date',
        label: date,
        onClear: () => setDate(''),
      });
    }
    if (timeSlot !== 'all') {
      chips.push({
        id: 'slot',
        label: t.offers.timeSlots[timeSlot],
        onClear: () => setTimeSlot('all'),
      });
    }
    if (minSeats > 1) {
      chips.push({
        id: 'seats',
        label: `${t.offers.minSeatsLabel}: ${minSeats}+`,
        onClear: () => setMinSeats(1),
      });
    }
    if (savedOnly) {
      chips.push({
        id: 'saved',
        label: t.offers.savedOnlyToggle,
        onClear: () => setSavedOnly(false),
      });
    }
    if (sortBy !== 'soonest') {
      chips.push({
        id: 'sort',
        label: t.offers.sortOptions[sortBy],
        onClear: () => setSortBy('soonest'),
      });
    }
    for (const p of prefs) {
      chips.push({
        id: `pref-${p}`,
        label: t.prefs[p as RidePreferenceKey] ?? p,
        onClear: () => setPrefs((prev) => prev.filter((item) => item !== p)),
      });
    }
    return chips;
  }, [
    departure,
    destination,
    campus,
    date,
    timeSlot,
    minSeats,
    savedOnly,
    sortBy,
    prefs,
    t,
  ]);

  // Sync URL cleanly (debounced 220ms) and query RideMateApiClient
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
      if (savedOnly) qs.set('saved', '1');
      const nextUrl = `/trajets${qs.toString() ? `?${qs.toString()}` : ''}`;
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
    savedOnly,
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
    setSavedOnly(false);
  };

  const handleToggleFavorite = async (offerId: number) => {
    setFavBusyId(offerId);
    try {
      await toggleFavorite(offerId);
    } finally {
      setFavBusyId(null);
    }
  };

  const handleSwap = () => {
    setSwapSpin((n) => n + 1);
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
        origin: departure || 'Terrebonne / Repentigny',
        destination: destination || campus || 'CSSDA',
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
    <div className="w-full px-4 py-4 sm:px-6">
      {/* Page Header — Compact dense linear bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {t.offers.heading}
          </h1>
          <p className="text-sm text-ink-soft">{t.offers.subheading}</p>
        </div>

        <div className="flex items-center gap-2">
          {/* Desktop view switcher with tooltips */}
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
              <Tooltip key={mode.id} content={mode.label}>
                <button
                  type="button"
                  aria-pressed={displayMode === mode.id}
                  onClick={() => setDisplayMode(mode.id)}
                  className={cn(
                    'relative min-h-[34px] rounded-[calc(var(--radius-control)-4px)] px-3 text-xs font-medium transition-[transform,color] duration-150 active:scale-[0.97]',
                    displayMode === mode.id
                      ? 'text-brand-fg'
                      : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
                  )}
                >
                  {displayMode === mode.id && (
                    <motion.span
                      layoutId="offers-view-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 520,
                        damping: 36,
                      }}
                      className="absolute inset-0 rounded-[calc(var(--radius-control)-4px)] bg-brand"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{mode.label}</span>
                </button>
              </Tooltip>
            ))}
          </div>

          {/* Mobile/Tablet switcher */}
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
                  'relative min-h-[34px] rounded-[calc(var(--radius-control)-4px)] px-3 text-xs font-medium transition-[transform,color] duration-150 active:scale-[0.97]',
                  mobileMode === mode.id
                    ? 'text-brand-fg'
                    : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
                )}
              >
                {mobileMode === mode.id && (
                  <motion.span
                    layoutId="offers-mobile-view-pill"
                    transition={{
                      type: 'spring',
                      stiffness: 520,
                      damping: 36,
                    }}
                    className="absolute inset-0 rounded-[calc(var(--radius-control)-4px)] bg-brand"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{mode.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter Bar — Single-line scrollable school pills + Combobox + Filters Popover */}
      <section
        aria-label={t.offers.advancedFilters}
        className="mt-4 rounded-[var(--radius-container)] border border-border bg-surface p-3 sm:p-4"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="space-y-1 md:col-span-4">
            <Label htmlFor="filter-departure" className="text-xs text-ink-soft">
              {t.offers.filterDeparture}
            </Label>
            <div className="relative">
              <Input
                id="filter-departure"
                type="text"
                list="cssda-filter-places"
                value={departure}
                onChange={(e) => setDeparture(e.target.value)}
                placeholder={t.publish.departurePlaceholder}
                className="h-10 rounded-[var(--radius-control)] border-border bg-bg pr-9 text-sm"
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
                <motion.span
                  animate={{ rotate: swapSpin * 180 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="inline-flex"
                >
                  <ArrowLeftRight
                    className="h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </motion.span>
              </Button>
            </Tooltip>
          </div>

          <div className="space-y-1 md:col-span-4">
            <Label htmlFor="filter-destination" className="text-xs text-ink-soft">
              {t.offers.filterDestination}
            </Label>
            <div className="relative">
              <Input
                id="filter-destination"
                type="text"
                list="cssda-filter-places"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={t.publish.destinationPlaceholder}
                className="h-10 rounded-[var(--radius-control)] border-border bg-bg pr-9 text-sm"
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

          <div className="space-y-1 md:col-span-3">
            <Label htmlFor="filter-date" className="text-xs text-ink-soft">
              {t.offers.filterDate}
            </Label>
            <Input
              id="filter-date"
              type="date"
              min={todayIso}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-10 rounded-[var(--radius-control)] border-border bg-bg text-sm"
            />
          </div>
        </div>

        {/* Single-line campus scroll strip + unified right toolbar */}
        <div className="mt-3 flex flex-col gap-2.5 border-t border-border pt-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_CAMPUSES.map((c) => {
              const active = campus === c.key;
              return (
                <button
                  key={c.key || 'all'}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCampus(c.key)}
                  className={cn(
                    'h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96]',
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

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {/* 20-School Searchable Combobox */}
            <Popover
              open={schoolComboboxOpen}
              onOpenChange={setSchoolComboboxOpen}
            >
              <PopoverTrigger
                render={
                  <Button
                    variant="outline"
                    size="compact"
                    role="combobox"
                    aria-expanded={schoolComboboxOpen}
                    className={cn(
                      'max-w-[200px] justify-between gap-1.5 text-xs',
                      campus &&
                        !QUICK_CAMPUSES.some((q) => q.key === campus) &&
                        'border-brand bg-brand/10 text-brand'
                    )}
                  >
                    <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {campus || t.offers.allSchoolsCombobox}
                    </span>
                    <ChevronDown
                      className="h-3.5 w-3.5 shrink-0 opacity-60"
                      aria-hidden="true"
                    />
                  </Button>
                }
              />
              <PopoverContent align="end" className="w-[300px] p-0">
                <Command>
                  <CommandInput placeholder={t.offers.searchSchoolsPlaceholder} />
                  <CommandList>
                    <CommandEmpty>{t.nav.commandEmpty}</CommandEmpty>
                    <CommandGroup>
                      <CommandItem
                        value="__all__"
                        onSelect={() => {
                          setCampus('');
                          setSchoolComboboxOpen(false);
                        }}
                      >
                        <Check
                          className={cn(
                            'mr-2 h-3.5 w-3.5',
                            campus === '' ? 'opacity-100' : 'opacity-0'
                          )}
                          aria-hidden="true"
                        />
                        {t.offers.allCampuses}
                      </CommandItem>
                      {schools.map((s) => (
                        <CommandItem
                          key={s.id}
                          value={s.name}
                          onSelect={() => {
                            setCampus(s.name);
                            setSchoolComboboxOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              'mr-2 h-3.5 w-3.5 shrink-0',
                              campus === s.name ? 'opacity-100' : 'opacity-0'
                            )}
                            aria-hidden="true"
                          />
                          <span className="truncate">{s.name}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            {/* Saved Rides Filter Toggle */}
            <Tooltip content={t.offers.savedOnlyToggle}>
              <button
                type="button"
                aria-pressed={savedOnly}
                onClick={() => setSavedOnly((prev) => !prev)}
                className={cn(
                  'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] border px-2.5 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96]',
                  savedOnly
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-border bg-bg text-ink-soft hover:text-ink'
                )}
              >
                <Bookmark
                  className="h-3.5 w-3.5"
                  fill={savedOnly ? 'currentColor' : 'none'}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{t.offers.savedOnlyToggle}</span>
                {favoriteIds.length > 0 && (
                  <span className="rounded-full bg-surface-muted px-1.5 font-mono text-[11px] tabular-nums text-ink">
                    {favoriteIds.length}
                  </span>
                )}
              </button>
            </Tooltip>

            {/* Quick Today / Tomorrow pills */}
            <button
              type="button"
              aria-pressed={date === todayIso}
              onClick={() => setDate(date === todayIso ? '' : todayIso)}
              className={cn(
                'hidden h-8 shrink-0 items-center rounded-[var(--radius-control)] border px-2.5 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96] sm:inline-flex',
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
                'hidden h-8 shrink-0 items-center rounded-[var(--radius-control)] border px-2.5 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96] sm:inline-flex',
                date === tomorrowIso
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border bg-bg text-ink-soft hover:text-ink'
              )}
            >
              {t.offers.dateQuick.tomorrow}
            </button>

            {/* Compact Filters Popover */}
            <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
              <PopoverTrigger
                render={
                  <Button
                    variant="outline"
                    size="compact"
                    aria-expanded={filtersOpen}
                    className={cn(
                      'gap-1.5 text-xs',
                      activeAdvancedCount > 0 && 'border-brand bg-brand/10 text-brand'
                    )}
                  >
                    <SlidersHorizontal
                      className="h-3.5 w-3.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>{t.offers.filtersPopoverLabel}</span>
                    {activeAdvancedCount > 0 && (
                      <span
                        aria-label={t.offers.activeFiltersCount(
                          activeAdvancedCount
                        )}
                        className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand px-1 font-mono text-[10px] font-semibold text-brand-fg tabular-nums"
                      >
                        {activeAdvancedCount}
                      </span>
                    )}
                  </Button>
                }
              />
              <PopoverContent align="end" className="w-[320px] p-4 sm:w-[360px]">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="filter-timeslot">{t.offers.timeSlotLabel}</Label>
                    <Select
                      value={timeSlot}
                      onValueChange={(v) => v && setTimeSlot(v as OfferTimeSlot)}
                    >
                      <SelectTrigger
                        id="filter-timeslot"
                        className="h-9 w-full border-border bg-bg text-sm"
                      >
                        <SelectValue>{t.offers.timeSlots[timeSlot]}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t.offers.timeSlots.all}</SelectItem>
                        <SelectItem value="morning">
                          {t.offers.timeSlots.morning}
                        </SelectItem>
                        <SelectItem value="midday">
                          {t.offers.timeSlots.midday}
                        </SelectItem>
                        <SelectItem value="evening">
                          {t.offers.timeSlots.evening}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="filter-min-seats">
                        {t.offers.minSeatsLabel}
                      </Label>
                      <Select
                        value={String(minSeats)}
                        onValueChange={(v) => v && setMinSeats(Number(v))}
                      >
                        <SelectTrigger
                          id="filter-min-seats"
                          className="h-9 w-full border-border bg-bg text-sm"
                        >
                          <SelectValue>{`${minSeats}+`}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 2, 3, 4].map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {n}+
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="filter-sort">{t.offers.sortLabel}</Label>
                      <Select
                        value={sortBy}
                        onValueChange={(v) => v && setSortBy(v as OfferSortBy)}
                      >
                        <SelectTrigger
                          id="filter-sort"
                          className="h-9 w-full border-border bg-bg text-sm"
                        >
                          <SelectValue>{t.offers.sortOptions[sortBy]}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="soonest">
                            {t.offers.sortOptions.soonest}
                          </SelectItem>
                          <SelectItem value="relevance">
                            {t.offers.sortOptions.relevance}
                          </SelectItem>
                          <SelectItem value="closest">
                            {t.offers.sortOptions.closest}
                          </SelectItem>
                          <SelectItem value="rating">
                            {t.offers.sortOptions.rating}
                          </SelectItem>
                          <SelectItem value="seats">
                            {t.offers.sortOptions.seats}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-border pt-3">
                    <p className="text-xs font-medium text-ink">
                      {t.onboarding.amenitiesLabel}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {RIDE_PREFERENCE_KEYS.map((prefKey: RidePreferenceKey) => {
                        const active = prefs.includes(prefKey);
                        return (
                          <button
                            key={prefKey}
                            type="button"
                            aria-pressed={active}
                            onClick={() => togglePref(prefKey)}
                            className={cn(
                              'min-h-[32px] rounded-[var(--radius-control)] border px-2.5 text-xs font-medium transition-colors duration-150',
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
              </PopoverContent>
            </Popover>

            {hasActiveFilter && (
              <Tooltip content={t.offers.clearFilters}>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.offers.clearFilters}
                  onClick={clearAllFilters}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Tooltip>
            )}
          </div>
        </div>

        <datalist id="cssda-filter-places">
          {placeSuggestions.map((place) => (
            <option key={place} value={place} />
          ))}
        </datalist>
      </section>

      {/* Removable Active Filters Chip Strip */}
      <AnimatePresence initial={false}>
        {activeFilterChips.length > 0 && (
          <motion.div
            key="active-filter-chips"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {activeFilterChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={chip.onClear}
                  className="inline-flex h-7 items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 px-2.5 text-xs font-medium text-brand transition-[transform,background-color] duration-150 hover:bg-brand/15 active:scale-[0.95]"
                >
                  <span className="max-w-[200px] truncate">{chip.label}</span>
                  <X className="h-3 w-3 shrink-0" aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex h-7 items-center px-2 text-xs font-medium text-ink-soft transition-colors duration-150 hover:text-ink"
              >
                {t.offers.clearFilters}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Results Header + Non-Destructive Live Spinner */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-ink-soft" aria-live="polite">
            {t.offers.resultsCount(displayedOffers.length)}
          </p>
          {loading && (
            <Spinner className="size-3.5 text-brand" aria-hidden="true" />
          )}
        </div>
        <p className="text-xs text-ink-soft">{t.offers.costSharingNotice}</p>
      </div>

      {errorMsg && (
        <div className="mt-4">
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
          'mt-4 grid grid-cols-1 gap-5',
          displayMode === 'split' && 'lg:grid-cols-12'
        )}
      >
        {/* List Column */}
        <div
          className={cn(
            displayMode === 'map' && 'lg:hidden',
            displayMode === 'split' && 'lg:col-span-7 xl:col-span-6',
            mobileMode === 'map' && 'hidden lg:block'
          )}
        >
          {!sessionReady || (loading && offers.length === 0) ? (
            <div className="space-y-4">
              <RideCardSkeleton />
              <RideCardSkeleton />
              <RideCardSkeleton />
            </div>
          ) : displayedOffers.length === 0 ? (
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
            <ul className="space-y-3">
              {displayedOffers.map((offer, idx) => {
                const isSaved = favoriteIds.includes(offer.id);
                const isFavBusy = favBusyId === offer.id;
                const km = offer.estimatedKm ?? estimateOfferDistanceKm(offer);

                return (
                  <motion.li
                    key={offer.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.16,
                      delay: Math.min(idx * 0.025, 0.12),
                      ease: 'easeOut',
                    }}
                    onMouseEnter={() => setHoveredOfferId(offer.id)}
                    onMouseLeave={() => setHoveredOfferId(null)}
                    className="group relative rounded-[var(--radius-container)] border border-border bg-surface p-4 transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/50 hover:shadow-[var(--shadow-elevated)] sm:p-5"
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
                          <Tooltip content={t.offers.roundTripBadge}>
                            <Badge variant="neutral">
                              {t.offers.roundTripBadge}
                            </Badge>
                          </Tooltip>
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
                            disabled={isFavBusy}
                            aria-pressed={isSaved}
                            aria-label={
                              isSaved
                                ? t.offers.removeFavorite
                                : t.offers.saveFavorite
                            }
                            onClick={() => void handleToggleFavorite(offer.id)}
                            className={cn(
                              'inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border transition-[transform,background-color,border-color,color] duration-150 active:scale-90 disabled:opacity-60',
                              isSaved
                                ? 'border-brand bg-brand/10 text-brand'
                                : 'border-border bg-bg text-ink-soft hover:text-ink'
                            )}
                          >
                            {isFavBusy ? (
                              <Spinner className="size-4" aria-hidden="true" />
                            ) : (
                              <motion.span
                                key={isSaved ? 'saved' : 'unsaved'}
                                initial={{ scale: 0.72 }}
                                animate={{ scale: 1 }}
                                transition={{
                                  type: 'spring',
                                  stiffness: 560,
                                  damping: 22,
                                }}
                                className="inline-flex"
                              >
                                <Bookmark
                                  className="h-4 w-4"
                                  fill={isSaved ? 'currentColor' : 'none'}
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                              </motion.span>
                            )}
                          </button>
                        </Tooltip>
                      </div>
                    </div>

                    {/* Connected A -> B Corridor (Stretched-link heading for WCAG compliance) */}
                    <div className="mt-3.5 flex items-stretch gap-3">
                      <div
                        className="flex flex-col items-center py-1"
                        aria-hidden="true"
                      >
                        <span className="h-2.5 w-2.5 rounded-full border-2 border-ink bg-surface" />
                        <span className="my-1 w-px flex-1 bg-border" />
                        <span className="h-2.5 w-2.5 rounded-full bg-brand" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <h2 className="font-sans text-base font-semibold leading-snug text-ink">
                          <Link
                            href={`/trajets/${offer.id}`}
                            className="after:absolute after:inset-0 focus-visible:outline-none"
                          >
                            {offer.departure}
                          </Link>
                        </h2>
                        <p className="text-sm font-medium leading-snug text-ink-soft sm:text-base">
                          {offer.destination}
                        </p>
                      </div>
                    </div>

                    {/* Footer: Driver trust + Distance */}
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-3">
                      <div className="relative z-10 flex items-center gap-3">
                        <Link
                          href={`/drivers/${offer.author.id}`}
                          className="inline-flex items-center gap-2.5 rounded-[var(--radius-control)] py-1 pr-2 text-sm hover:text-brand"
                        >
                          <Avatar size="sm">
                            {offer.author.avatarUrl && (
                              <AvatarImage
                                src={offer.author.avatarUrl}
                                alt={offer.author.firstName}
                              />
                            )}
                            <AvatarFallback className="bg-surface-muted font-mono text-xs font-semibold text-ink">
                              {offer.author.firstName.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 font-semibold text-ink">
                              {offer.author.firstName}
                              {offer.author.emailVerified && (
                                <Tooltip content={t.auth.verifiedBadge}>
                                  <span className="inline-flex items-center">
                                    <ShieldCheck
                                      className="h-4 w-4 text-success"
                                      strokeWidth={1.75}
                                      aria-label={t.auth.verifiedBadge}
                                    />
                                  </span>
                                </Tooltip>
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

                      <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-ink-soft">
                        <span className="inline-flex items-center gap-1">
                          <Route className="h-3.5 w-3.5" aria-hidden="true" />
                          {km} {t.common.kmUnit}
                        </span>
                        <ChevronRight
                          className="h-4 w-4 text-ink-soft transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Map Column */}
        <div
          className={cn(
            displayMode === 'list' && 'lg:hidden',
            displayMode === 'split' &&
              'lg:sticky lg:top-16 lg:col-span-5 lg:self-start xl:col-span-6',
            mobileMode === 'list' && 'hidden lg:block'
          )}
        >
          <CampusOffersMap
            offers={displayedOffers}
            hoveredOfferId={hoveredOfferId}
            onSelectOffer={(offer) => router.push(`/trajets/${offer.id}`)}
            heightClass="h-[460px] lg:h-[calc(100dvh-13rem)]"
            theme={theme}
            locale={locale}
            t={t}
          />
        </div>
      </div>
    </div>
  );
}
