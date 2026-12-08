'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  LayoutList,
  MessageSquare,
  Minus,
  Navigation,
  Pencil,
  Plus,
  PlusCircle,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { RideOffer, SeatBooking } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { DriverBroadcastSheet } from '@/components/driver/DriverBroadcastSheet';
import { DriverIncomingRequestSheet } from '@/components/driver/DriverIncomingRequestSheet';
import { DriverPassengerManifest } from '@/components/driver/DriverPassengerManifest';
import { DriverSeriesGroupCard } from '@/components/driver/DriverSeriesGroupCard';
import { Tooltip } from '@/components/Tooltip';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { getMontrealDateString } from '@/lib/ridemate-rules';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type TabKey = 'upcoming' | 'pending' | 'series' | 'past';
const TAB_ORDER: TabKey[] = ['upcoming', 'pending', 'series', 'past'];

export function MyOffersView() {
  const router = useAppRouter();
  const { t, locale } = useThemeLocale();
  const { currentUser, sessionReady, myOffers, bookings, refreshAll } =
    useRideMateStore();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [activeTab, setActiveTab] = useState<TabKey>('upcoming');
  const [viewMode, setViewMode] = useState<'list' | 'week'>('list');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RideOffer | null>(null);
  const [completeTarget, setCompleteTarget] = useState<RideOffer | null>(null);
  const [incomingBooking, setIncomingBooking] = useState<SeatBooking | null>(
    null
  );
  const [broadcastOffer, setBroadcastOffer] = useState<RideOffer | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [mountNowMs] = useState(() => Date.now());

  const upcomingOffers = useMemo(
    () =>
      myOffers
        .filter((o) => o.status === 'open' || o.status === 'full')
        .sort(
          (a, b) =>
            new Date(a.departureTime).getTime() -
            new Date(b.departureTime).getTime()
        ),
    [myOffers]
  );

  const pastOffers = useMemo(
    () => myOffers.filter((o) => o.status === 'expired'),
    [myOffers]
  );

  const pendingBookings = useMemo(() => {
    if (!currentUser) return [];
    return bookings.filter(
      (b) => b.driverId === currentUser.id && b.status === 'pending'
    );
  }, [bookings, currentUser]);

  const seriesGroups = useMemo(() => {
    const groups = new Map<string, RideOffer[]>();
    for (const offer of upcomingOffers) {
      if (!offer.seriesId) continue;
      const list = groups.get(offer.seriesId) ?? [];
      list.push(offer);
      groups.set(offer.seriesId, list);
    }
    return [...groups.entries()].filter(([, list]) => list.length > 0);
  }, [upcomingOffers]);

  // Uber-style imminent next departure banner (<= 3h ahead or already boarding/in_progress)
  const imminentOffer = useMemo(() => {
    return (
      upcomingOffers.find((o) => {
        if (
          o.tripPhase === 'boarding' ||
          o.tripPhase === 'in_progress' ||
          o.tripPhase === 'arrived'
        ) {
          return true;
        }
        const diffMin =
          (new Date(o.departureTime).getTime() - mountNowMs) / 60_000;
        return diffMin >= -30 && diffMin <= 180;
      }) ?? null
    );
  }, [upcomingOffers, mountNowMs]);

  const weekGroupedOffers = useMemo(() => {
    const map = new Map<string, RideOffer[]>();
    for (const o of upcomingOffers) {
      const dayKey = getMontrealDateString(o.departureTime);
      const list = map.get(dayKey) ?? [];
      list.push(o);
      map.set(dayKey, list);
    }
    return [...map.entries()];
  }, [upcomingOffers]);

  const driverStats = useMemo(() => {
    if (!currentUser) {
      return { open: 0, pending: 0, completed: 0, acceptance: '—' };
    }
    const mine = bookings.filter((b) => b.driverId === currentUser.id);
    const decided = mine.filter(
      (b) =>
        b.status === 'accepted' ||
        b.status === 'completed' ||
        b.status === 'declined'
    );
    const accepted = decided.filter(
      (b) => b.status === 'accepted' || b.status === 'completed'
    );
    const rate =
      decided.length > 0
        ? `${Math.round((accepted.length / decided.length) * 100)} %`
        : '—';
    return {
      open: upcomingOffers.filter((o) => o.status === 'open').length,
      pending: pendingBookings.length,
      completed: pastOffers.length,
      acceptance: rate,
    };
  }, [bookings, currentUser, upcomingOffers, pendingBookings, pastOffers]);

  if (!sessionReady) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8 2xl:max-w-[1440px]">
        <Skeleton className="h-9 w-56" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={t.errors.signInRequiredTitle}
          body={t.errors.signInRequiredBody}
          actionLabel={t.errors.signInCta}
          onAction={() => router.push('/auth?next=/my-offers')}
        />
      </div>
    );
  }

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    setActionError(null);
    try {
      await fn();
      await refreshAll();
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === 'seat_capacity_conflict') {
        pushToast({
          message: t.driver.commandCenter.seatConflictToast,
          variant: 'warning',
        });
      } else {
        setActionError(
          apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(TAB_ORDER[(idx + 1) % TAB_ORDER.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(TAB_ORDER[(idx - 1 + TAB_ORDER.length) % TAB_ORDER.length]);
    }
  };

  const acceptedForOffer = (offerId: number) =>
    bookings.filter((b) => b.offerId === offerId && b.status === 'accepted');

  return (
    <div className="w-full px-4 py-5 sm:px-6 lg:py-6">
      {/* Header with ONE primary CTA + Fuel Ledger shortcut */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
            {t.myOffers.heading}
          </h1>
          <p className="text-base text-ink-soft">{t.myOffers.subheading}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="touch"
            onClick={() => router.push('/my-offers/ledger')}
          >
            <BarChart3 className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
            {t.driver.commandCenter.openLedgerCta}
          </Button>
          <Button
            variant="primary"
            size="touch"
            onClick={() => router.push('/publish')}
          >
            <PlusCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            {t.myOffers.publishCta}
          </Button>
        </div>
      </div>

      {/* Imminent Next Departure Banner (Uber-Driver quick jump into Live Driving Screen) */}
      {imminentOffer && (
        <section
          aria-label={t.driver.commandCenter.nextDepartureTitle}
          className="mt-8 flex flex-col gap-4 rounded-[var(--radius-container)] border border-brand/40 bg-surface p-6 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="brand">
                {t.driver.commandCenter.nextDepartureTitle}
              </Badge>
              <span className="font-mono text-xs font-semibold tabular-nums text-ink-soft">
                {formatRideTime24(imminentOffer.departureTime, locale)} ·{' '}
                {t.driver.live.phaseLabels[imminentOffer.tripPhase ?? 'scheduled']}
              </span>
            </div>
            <p className="pt-1 font-display text-xl font-semibold text-ink">
              {imminentOffer.departure} → {imminentOffer.destination}
            </p>
            <p className="text-xs text-ink-soft">
              {t.driver.commandCenter.occupiedMeter(
                acceptedForOffer(imminentOffer.id).reduce(
                  (s, b) => s + b.seatsRequested,
                  0
                ),
                Math.max(
                  imminentOffer.initialSeats ?? imminentOffer.seats,
                  imminentOffer.seats
                )
              )}
            </p>
          </div>

          <Button
            variant="outline"
            size="touch"
            className="border-brand text-brand hover:bg-brand/10"
            onClick={() => router.push(`/my-offers/${imminentOffer.id}/live`)}
          >
            <Navigation className="h-4 w-4" aria-hidden="true" />
            {t.driver.commandCenter.nextDepartureLiveCta}
          </Button>
        </section>
      )}

      {/* Compact Interactive Driver Stats Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setActiveTab('upcoming')}
          className="rounded-[var(--radius-container)] border border-border bg-surface p-4 text-left transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/40 hover:shadow-[var(--shadow-elevated)] active:scale-[0.98]"
        >
          <span className="block text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.myOffers.statsActive}
          </span>
          <span className="mt-1 block font-mono text-2xl font-semibold tabular-nums text-ink">
            {driverStats.open}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={cn(
            'rounded-[var(--radius-container)] border bg-surface p-4 text-left transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/50 hover:shadow-[var(--shadow-elevated)] active:scale-[0.98]',
            driverStats.pending > 0 ? 'border-brand/40' : 'border-border'
          )}
        >
          <span className="block text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.myOffers.statsPending}
          </span>
          <span className="mt-1 block font-mono text-2xl font-semibold tabular-nums text-brand">
            {driverStats.pending}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('past')}
          className="rounded-[var(--radius-container)] border border-border bg-surface p-4 text-left transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/40 hover:shadow-[var(--shadow-elevated)] active:scale-[0.98]"
        >
          <span className="block text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.myOffers.statsCompleted}
          </span>
          <span className="mt-1 block font-mono text-2xl font-semibold tabular-nums text-ink">
            {driverStats.completed}
          </span>
        </button>

        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-4">
          <span className="block text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.myOffers.statsAcceptance}
          </span>
          <span className="mt-1 block font-mono text-2xl font-semibold tabular-nums text-ink">
            {driverStats.acceptance}
          </span>
        </div>
      </div>

      {actionError && (
        <div className="mt-6">
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={actionError}
          />
        </div>
      )}

      {/* Accessible Keyboard Tabs + List/Week View Switch */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div
          role="tablist"
          aria-label={t.myOffers.heading}
          className="flex flex-wrap gap-2"
        >
          {(
            [
              {
                id: 'upcoming',
                label: t.myOffers.tabUpcoming,
                count: upcomingOffers.length,
              },
              {
                id: 'pending',
                label: t.myOffers.tabPending,
                count: pendingBookings.length,
              },
              {
                id: 'series',
                label: t.driver.commandCenter.tabSeries,
                count: seriesGroups.length,
              },
              {
                id: 'past',
                label: t.myOffers.tabPast,
                count: pastOffers.length,
              },
            ] as const
          ).map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                tabIndex={selected ? 0 : -1}
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={cn(
                  'relative inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border px-4 text-sm font-medium transition-[transform,border-color,color] duration-150 active:scale-[0.97]',
                  selected
                    ? 'border-transparent text-brand'
                    : 'border-border bg-surface text-ink-soft hover:text-ink'
                )}
              >
                {selected && (
                  <motion.span
                    layoutId="my-offers-tab-pill"
                    transition={{
                      type: 'spring',
                      stiffness: 520,
                      damping: 36,
                    }}
                    className="absolute inset-0 rounded-[var(--radius-control)] border border-brand bg-brand/10"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                <span className="relative z-10 rounded-full bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {activeTab === 'upcoming' && upcomingOffers.length > 0 && (
          <div className="inline-flex rounded-[var(--radius-control)] border border-border bg-surface p-1">
            {(
              [
                { id: 'list', label: t.driver.commandCenter.viewList },
                { id: 'week', label: t.driver.commandCenter.viewWeek },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={viewMode === v.id}
                onClick={() => setViewMode(v.id)}
                className={cn(
                  'inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] px-3 text-xs font-medium transition-colors duration-150',
                  viewMode === v.id
                    ? 'bg-surface-muted text-ink'
                    : 'text-ink-soft hover:text-ink'
                )}
              >
                <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                {v.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
        >
          {/* Tab Panel: Upcoming */}
          {activeTab === 'upcoming' && (
        <div role="tabpanel" className="mt-6">
          {upcomingOffers.length === 0 ? (
            <EmptyState
              variant="first-run"
              title={t.myOffers.emptyUpcomingTitle}
              body={t.myOffers.emptyUpcomingBody}
              actionLabel={t.myOffers.publishCta}
              onAction={() => router.push('/publish')}
            />
          ) : viewMode === 'week' ? (
            <div className="space-y-6">
              {weekGroupedOffers.map(([dayKey, dayOffers]) => (
                <div key={dayKey} className="space-y-3">
                  <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                    {formatRideDate(dayOffers[0].departureTime, locale)}
                  </h2>
                  <ul className="space-y-3">
                    {dayOffers.map((offer) => (
                      <li
                        key={offer.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-container)] border border-border bg-surface px-5 py-4 transition-[transform,border-color,box-shadow] duration-150 hover:border-brand/35 hover:shadow-[var(--shadow-elevated)]"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 font-mono text-sm font-semibold tabular-nums text-ink">
                            <Clock className="h-4 w-4 text-brand" aria-hidden="true" />
                            <span>{formatRideTime24(offer.departureTime, locale)}</span>
                            <Badge variant={offer.status === 'open' ? 'success' : 'warning'}>
                              {t.offers.seatsLabel(offer.seats)}
                            </Badge>
                          </div>
                          <Link
                            href={`/trajets/${offer.id}`}
                            className="block text-sm font-semibold text-ink hover:text-brand hover:underline"
                          >
                            {offer.departure} → {offer.destination}
                          </Link>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            variant="outline"
                            size="compact"
                            onClick={() =>
                              router.push(`/my-offers/${offer.id}/live`)
                            }
                          >
                            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                            {t.driver.commandCenter.nextDepartureLiveCta}
                          </Button>
                          <Button
                            variant="ghost"
                            size="compact"
                            onClick={() =>
                              router.push(`/publish?edit=${offer.id}`)
                            }
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            {t.myOffers.editOffer}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <ul className="space-y-4">
              {upcomingOffers.map((offer) => {
                const pendingCount = bookings.filter(
                  (b) => b.offerId === offer.id && b.status === 'pending'
                ).length;
                const acceptedList = acceptedForOffer(offer.id);

                return (
                  <li
                    key={offer.id}
                    className="rounded-[var(--radius-container)] border border-border bg-surface p-6 transition-[transform,border-color,box-shadow] duration-150 hover:border-brand/35 hover:shadow-[var(--shadow-elevated)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              offer.status === 'open' ? 'success' : 'warning'
                            }
                          >
                            {t.offers.status[offer.status]}
                          </Badge>
                          {offer.pausedAt && (
                            <Badge variant="warning">
                              {t.driver.commandCenter.pausedBadge}
                            </Badge>
                          )}
                          {pendingCount > 0 && (
                            <Badge variant="brand">
                              {t.myOffers.pendingBadge(pendingCount)}
                            </Badge>
                          )}
                        </div>
                        <h2 className="pt-1 font-sans text-lg font-semibold text-ink">
                          <Link
                            href={`/trajets/${offer.id}`}
                            className="hover:text-brand hover:underline"
                          >
                            {offer.departure} → {offer.destination}
                          </Link>
                        </h2>
                        <p className="flex flex-wrap items-center gap-4 font-mono text-sm tabular-nums text-ink-soft">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-4 w-4" aria-hidden="true" />
                            {formatRideDate(offer.departureTime, locale)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-4 w-4" aria-hidden="true" />
                            {formatRideTime24(offer.departureTime, locale)}
                          </span>
                        </p>
                      </div>

                      {/* Inline Seat Stepper (isolated busyKey!) */}
                      <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-border bg-bg p-1">
                        <Tooltip content={t.myOffers.seatsAdjustMinusAria}>
                          <Button
                            variant="ghost"
                            size="icon"
                            loading={busyKey === `seat-minus-${offer.id}`}
                            disabled={
                              busyKey !== null || offer.seats <= 0
                            }
                            aria-label={t.myOffers.seatsAdjustMinusAria}
                            onClick={() =>
                              void runAction(`seat-minus-${offer.id}`, async () => {
                                await api.adjustOfferSeats(offer.id, -1);
                              })
                            }
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </Tooltip>
                        <span className="min-w-[84px] overflow-hidden text-center font-mono text-sm font-semibold tabular-nums text-ink">
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span
                              key={offer.seats}
                              initial={{ opacity: 0, y: -5 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: 5 }}
                              transition={{ duration: 0.14 }}
                              className="inline-block"
                            >
                              {t.offers.seatsLabel(offer.seats)}
                            </motion.span>
                          </AnimatePresence>
                        </span>
                        <Tooltip content={t.myOffers.seatsAdjustPlusAria}>
                          <Button
                            variant="ghost"
                            size="icon"
                            loading={busyKey === `seat-plus-${offer.id}`}
                            disabled={busyKey !== null || offer.seats >= 6}
                            aria-label={t.myOffers.seatsAdjustPlusAria}
                            onClick={() =>
                              void runAction(`seat-plus-${offer.id}`, async () => {
                                await api.adjustOfferSeats(offer.id, 1);
                              })
                            }
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </Tooltip>
                      </div>
                    </div>

                    {/* Flat Passenger Manifest & Waitlist Band (zero nested cards) */}
                    <DriverPassengerManifest
                      offer={offer}
                      acceptedBookings={acceptedList}
                      onOpenBroadcast={() => setBroadcastOffer(offer)}
                      onUpdated={refreshAll}
                    />

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Tooltip content={t.driver.commandCenter.nextDepartureLiveCta}>
                          <Button
                            variant="outline"
                            size="compact"
                            onClick={() =>
                              router.push(`/my-offers/${offer.id}/live`)
                            }
                          >
                            <Navigation className="h-4 w-4 text-brand" aria-hidden="true" />
                            {t.driver.commandCenter.nextDepartureLiveCta}
                          </Button>
                        </Tooltip>

                        <Button
                          variant="outline"
                          size="compact"
                          loading={busyKey === `status-${offer.id}`}
                          disabled={busyKey !== null}
                          onClick={() =>
                            void runAction(`status-${offer.id}`, async () => {
                              await api.updateOffer({
                                id: offer.id,
                                status:
                                  offer.status === 'open' ? 'full' : 'open',
                              });
                            })
                          }
                        >
                          {offer.status === 'open'
                            ? t.myOffers.markFull
                            : t.myOffers.reopenOffer}
                        </Button>

                        <Button
                          variant="outline"
                          size="compact"
                          disabled={busyKey !== null}
                          onClick={() => setCompleteTarget(offer)}
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          {t.myOffers.markCompleted}
                        </Button>

                        <Button
                          variant="outline"
                          size="compact"
                          onClick={() => router.push(`/publish?edit=${offer.id}`)}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          {t.myOffers.editOffer}
                        </Button>

                        {pendingCount > 0 && (
                          <Button
                            variant="outline"
                            size="compact"
                            onClick={() => setActiveTab('pending')}
                          >
                            <MessageSquare className="h-4 w-4" aria-hidden="true" />
                            {t.myOffers.tabPending}
                          </Button>
                        )}
                      </div>

                      <Button
                        variant="destructive"
                        size="compact"
                        disabled={busyKey !== null}
                        onClick={() => setDeleteTarget(offer)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        {t.myOffers.deleteOffer}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Tab Panel: Pending Requests (Uber-style Detour & Fast Accept/Decline) */}
      {activeTab === 'pending' && (
        <div role="tabpanel" className="mt-6">
          {pendingBookings.length === 0 ? (
            <EmptyState
              variant="first-run"
              title={t.myOffers.emptyPendingTitle}
              body={t.myOffers.emptyPendingBody}
            />
          ) : (
            <ul className="space-y-4">
              {pendingBookings.map((booking) => {
                const offer = myOffers.find((o) => o.id === booking.offerId);
                const detourMin = booking.estimatedDetourMinutes ?? 0;

                return (
                  <li
                    key={booking.id}
                    className="rounded-[var(--radius-container)] border border-border bg-surface p-6 transition-[transform,border-color,box-shadow] duration-150 hover:border-brand/35 hover:shadow-[var(--shadow-elevated)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="brand">
                            {t.booking.seatsRequestedLabel(
                              booking.seatsRequested
                            )}
                          </Badge>
                          <Badge variant="neutral">
                            {detourMin > 0
                              ? t.driver.incomingSheet.detourLabel(detourMin)
                              : t.driver.incomingSheet.detourZero}
                          </Badge>
                          <span className="text-sm font-semibold text-ink">
                            {booking.passenger.firstName} ·{' '}
                            {booking.passenger.schoolName}
                          </span>
                        </div>
                        {offer && (
                          <p className="text-base font-semibold text-ink">
                            {offer.departure} → {offer.destination}
                          </p>
                        )}
                        <p className="text-sm text-ink-soft">
                          {t.booking.meetingSpotLabel} :{' '}
                          <span className="font-medium text-ink">
                            {booking.meetingSpotLabel}
                          </span>
                        </p>
                        {booking.note && (
                          <p className="pt-1 text-sm text-ink-soft">
                            “{booking.note}”
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="compact"
                          loading={busyKey === `accept-${booking.id}`}
                          disabled={busyKey !== null}
                          onClick={() =>
                            void runAction(`accept-${booking.id}`, async () => {
                              await api.transitionBooking(booking.id, 'accept');
                              track('booking_accepted', {
                                bookingId: booking.id,
                              });
                              pushToast({
                                message: t.driver.incomingSheet.acceptedToast(
                                  booking.passenger.firstName
                                ),
                                variant: 'success',
                              });
                            })
                          }
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          {t.booking.acceptButton}
                        </Button>
                        <Button
                          variant="destructiveOutline"
                          size="compact"
                          disabled={busyKey !== null}
                          onClick={() => setIncomingBooking(booking)}
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          {t.booking.declineButton}
                        </Button>
                        <Button
                          variant="outline"
                          size="compact"
                          onClick={() =>
                            router.push(`/messages?c=${booking.conversationId}`)
                          }
                        >
                          <MessageSquare className="h-4 w-4" aria-hidden="true" />
                          {t.nav.messages}
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Tab Panel: Recurring Series */}
      {activeTab === 'series' && (
        <div role="tabpanel" className="mt-6">
          {seriesGroups.length === 0 ? (
            <EmptyState
              variant="first-run"
              title={t.myOffers.emptyUpcomingTitle}
              body={t.publish.recurrenceHint}
              actionLabel={t.myOffers.publishCta}
              onAction={() => router.push('/publish')}
            />
          ) : (
            <ul className="space-y-4">
              {seriesGroups.map(([seriesId, groupOffers]) => (
                <DriverSeriesGroupCard
                  key={seriesId}
                  seriesId={seriesId}
                  offers={groupOffers}
                  onMutated={refreshAll}
                />
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Tab Panel: Past Rides */}
      {activeTab === 'past' && (
        <div role="tabpanel" className="mt-6">
          {pastOffers.length === 0 ? (
            <EmptyState
              variant="first-run"
              title={t.myOffers.emptyPastTitle}
              body={t.myOffers.emptyPastBody}
            />
          ) : (
            <ul className="space-y-4">
              {pastOffers.map((offer) => (
                <li
                  key={offer.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-container)] border border-border bg-surface p-6 transition-[transform,border-color,box-shadow] duration-150 hover:border-brand/35 hover:shadow-[var(--shadow-elevated)]"
                >
                  <div className="space-y-1">
                    <Badge variant="neutral">
                      {t.offers.status[offer.status]}
                    </Badge>
                    <h2 className="pt-1 font-sans text-base font-semibold text-ink">
                      {offer.departure} → {offer.destination}
                    </h2>
                    <p className="font-mono text-xs tabular-nums text-ink-soft">
                      {formatRideDate(offer.departureTime, locale)} ·{' '}
                      {formatRideTime24(offer.departureTime, locale)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="compact"
                      loading={busyKey === `repub-${offer.id}`}
                      disabled={busyKey !== null}
                      onClick={() =>
                        void runAction(`repub-${offer.id}`, async () => {
                          await api.republishOffer(offer.id);
                          pushToast({
                            message: t.publish.doneTitle,
                            variant: 'success',
                          });
                          setActiveTab('upcoming');
                        })
                      }
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      {t.myOffers.republishOffer}
                    </Button>
                    <Button
                      variant="ghost"
                      size="compact"
                      onClick={() =>
                        router.push(`/publish?duplicate=${offer.id}`)
                      }
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      {t.myOffers.editOffer}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
        </motion.div>
      </AnimatePresence>

      {/* Uber-Style Incoming Request Drawer */}
      <DriverIncomingRequestSheet
        open={Boolean(incomingBooking)}
        onOpenChange={(open) => !open && setIncomingBooking(null)}
        booking={incomingBooking}
        offer={
          incomingBooking
            ? myOffers.find((o) => o.id === incomingBooking.offerId) ?? null
            : null
        }
        onCompleted={refreshAll}
        onOpenChat={(conversationId) =>
          router.push(`/messages?c=${conversationId}`)
        }
      />

      {/* Group Broadcast Sheet */}
      <DriverBroadcastSheet
        open={Boolean(broadcastOffer)}
        onOpenChange={(open) => !open && setBroadcastOffer(null)}
        offer={broadcastOffer}
        acceptedBookings={
          broadcastOffer ? acceptedForOffer(broadcastOffer.id) : []
        }
        onSent={refreshAll}
      />

      {/* Complete Ride Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(completeTarget)}
        onOpenChange={(open) => !open && setCompleteTarget(null)}
        title={t.myOffers.markCompleted}
        description={
          completeTarget
            ? `${completeTarget.departure} → ${completeTarget.destination}`
            : ''
        }
        confirmLabel={t.myOffers.markCompleted}
        cancelLabel={t.common.cancel}
        destructive={false}
        loading={Boolean(
          completeTarget && busyKey === `complete-${completeTarget.id}`
        )}
        onConfirm={async () => {
          if (!completeTarget) return;
          const id = completeTarget.id;
          await runAction(`complete-${id}`, async () => {
            await api.updateTripPhase({ offerId: id, nextPhase: 'completed' });
            track('ride_completed', { offerId: id });
            pushToast({
              message: t.driver.closure.doneToast,
              variant: 'success',
            });
          });
          setCompleteTarget(null);
        }}
      />

      {/* Delete Ride Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t.myOffers.deleteConfirmTitle}
        description={t.myOffers.deleteConfirmBody}
        confirmLabel={t.myOffers.confirmDelete}
        cancelLabel={t.common.cancel}
        loading={Boolean(
          deleteTarget && busyKey === `delete-${deleteTarget.id}`
        )}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          await runAction(`delete-${id}`, async () => {
            await api.deleteOffer(id);
          });
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
