'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flag,
  MapPin,
  MessageSquare,
  Phone,
  Share2,
  Shield,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  OfflineDriverMutation,
  PassengerBoardingStatus,
  PlannedRouteSummary,
  RideOffer,
  SeatBooking,
  TripPhase,
} from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { RouteStudioMap } from '@/components/MapsWorkspace';
import { DriverRideClosureModal } from '@/components/driver/DriverRideClosureModal';
import { GoogleMapsLogo, WazeLogo } from '@/components/BrandLogos';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { fetchRealRoadRoute } from '@/lib/route-client';
import {
  clearOfflineDriverQueue,
  enqueueOfflineDriverMutation,
  flushOfflineDriverQueue,
  listOfflineDriverMutations,
} from '@/lib/driver-offline-queue';
import {
  findMatchingSpotCoords,
  maskLicensePlate,
  sortPickupSequence,
} from '@/lib/ridemate-rules';
import { formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type SheetDetent = 'collapsed' | 'half' | 'expanded';

function buildExternalGpsUrl(
  provider: 'google' | 'waze',
  label: string,
  lat?: number | null,
  lng?: number | null
): string {
  const hasCoords = typeof lat === 'number' && typeof lng === 'number';
  if (provider === 'google') {
    const dest = hasCoords ? `${lat},${lng}` : encodeURIComponent(label);
    return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
  }
  if (hasCoords) {
    return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
  }
  return `https://waze.com/ul?q=${encodeURIComponent(label)}&navigate=yes`;
}

export function DriverLiveCockpit({ offerId }: { offerId: number }) {
  const router = useRouter();
  const { t, locale, theme } = useThemeLocale();
  const {
    currentUser,
    sessionReady,
    myOffers,
    bookings,
    isOffline,
    refreshAll,
    setHideMobileBottomNav,
  } = useRideMateStore();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [fetchedOffer, setFetchedOffer] = useState<RideOffer | null>(null);
  const [route, setRoute] = useState<PlannedRouteSummary | null>(null);
  const [detent, setDetent] = useState<SheetDetent>('half');
  const [shieldOpen, setShieldOpen] = useState(false);
  const [closureOpen, setClosureOpen] = useState(false);
  const [noShowCandidate, setNoShowCandidate] = useState<SeatBooking | null>(
    null
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [queuedCount, setQueuedCount] = useState(0);
  const [conflicts, setConflicts] = useState<OfflineDriverMutation[]>([]);
  const [localPhaseOverride, setLocalPhaseOverride] = useState<TripPhase | null>(
    null
  );
  const [localBoardingOverrides, setLocalBoardingOverrides] = useState<
    Record<number, PassengerBoardingStatus>
  >({});
  const [tickNowMs, setTickNowMs] = useState(() => Date.now());

  const offer = useMemo(
    () =>
      myOffers.find((o) => o.id === offerId) ??
      (fetchedOffer?.id === offerId ? fetchedOffer : null),
    [myOffers, fetchedOffer, offerId]
  );

  // Hide global mobile bottom nav while Live Driving Screen is mounted (max 1 sticky bar!)
  useEffect(() => {
    setHideMobileBottomNav(true);
    return () => setHideMobileBottomNav(false);
  }, [setHideMobileBottomNav]);

  // Load offer directly if not yet in store
  useEffect(() => {
    if (offer) return;
    let active = true;
    void api
      .getOffer(offerId)
      .then((found) => {
        if (active && found) setFetchedOffer(found);
      })
      .catch(() => {
        // Handled by empty state below
      });
    return () => {
      active = false;
    };
  }, [api, offer, offerId]);

  // Fetch road route once offer is ready
  useEffect(() => {
    if (!offer) return;
    let active = true;
    void fetchRealRoadRoute({
      originLabel: offer.departure,
      destinationLabel: offer.destination,
      originLat: offer.departureLat,
      originLng: offer.departureLng,
      destinationLat: offer.destinationLat,
      destinationLng: offer.destinationLng,
    }).then((r) => {
      if (active) setRoute(r);
    });
    return () => {
      active = false;
    };
  }, [offer]);

  // 1-second wait window timer during boarding phase
  const currentPhase: TripPhase =
    localPhaseOverride ?? offer?.tripPhase ?? 'scheduled';

  useEffect(() => {
    if (currentPhase !== 'boarding') return;
    const interval = window.setInterval(() => {
      setTickNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [currentPhase]);

  // Sync queued offline actions automatically whenever connectivity returns
  const syncOfflineQueue = useCallback(async () => {
    const pending = listOfflineDriverMutations(offerId);
    setQueuedCount(pending.filter((m) => m.state !== 'conflict').length);
    setConflicts(pending.filter((m) => m.state === 'conflict'));
    if (isOffline || pending.length === 0) return;

    const result = await flushOfflineDriverQueue(api, offerId);
    const after = listOfflineDriverMutations(offerId);
    setQueuedCount(after.filter((m) => m.state !== 'conflict').length);
    setConflicts(after.filter((m) => m.state === 'conflict'));

    if (result.synced > 0) {
      track('driver_offline_synced', { offerId, count: result.synced });
      setLocalPhaseOverride(null);
      setLocalBoardingOverrides({});
      await refreshAll();
      pushToast({
        message: t.driver.live.offlineSyncSuccess(result.synced),
        variant: 'success',
      });
    }
  }, [api, isOffline, offerId, pushToast, refreshAll, t, track]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void syncOfflineQueue();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [syncOfflineQueue]);

  const acceptedBookings = useMemo(() => {
    if (!offer) return [];
    const raw = bookings
      .filter((b) => b.offerId === offer.id && b.status === 'accepted')
      .map((b) => {
        const coords = findMatchingSpotCoords(b.meetingSpotLabel);
        return {
          ...b,
          boardingStatus:
            localBoardingOverrides[b.id] ?? b.boardingStatus ?? 'waiting',
          lat: coords?.lat ?? offer.departureLat,
          lng: coords?.lng ?? offer.departureLng,
        };
      });
    if (
      offer.departureLat != null &&
      offer.departureLng != null &&
      offer.destinationLat != null &&
      offer.destinationLng != null
    ) {
      return sortPickupSequence(
        { lat: offer.departureLat, lng: offer.departureLng },
        { lat: offer.destinationLat, lng: offer.destinationLng },
        raw
      );
    }
    return raw;
  }, [bookings, localBoardingOverrides, offer]);

  const waitWindowSecondsLeft = useMemo(() => {
    if (!offer || currentPhase !== 'boarding') return 0;
    const windowSec = (offer.waitWindowMinutes ?? 5) * 60;
    const arrivedMs = offer.driverArrivedAt
      ? new Date(offer.driverArrivedAt).getTime()
      : tickNowMs;
    const elapsedSec = Math.max(0, Math.floor((tickNowMs - arrivedMs) / 1000));
    return Math.max(0, windowSec - elapsedSec);
  }, [currentPhase, offer, tickNowMs]);

  if (!sessionReady) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-10">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-[55dvh] w-full rounded-[var(--radius-container)]" />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16">
        <EmptyState
          variant="no-permission"
          title={t.errors.signInRequiredTitle}
          body={t.errors.signInRequiredBody}
          actionLabel={t.errors.signInCta}
          onAction={() =>
            router.push(
              `/auth?next=${encodeURIComponent(`/my-offers/${offerId}/live`)}`
            )
          }
        />
      </div>
    );
  }

  if (!offer || offer.authorId !== currentUser.id) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16">
        <EmptyState
          variant="not-found"
          code="404"
          title={t.errors.notFoundTitle}
          body={t.errors.notFoundBody}
          actionLabel={t.myOffers.heading}
          onAction={() => router.push('/my-offers')}
        />
      </div>
    );
  }

  const boardedCount = acceptedBookings.filter(
    (b) => b.boardingStatus === 'onboard'
  ).length;
  const nextWaitingPassenger = acceptedBookings.find(
    (b) => b.boardingStatus === 'waiting' || b.boardingStatus === 'arrived'
  );
  const headingTargetLabel =
    currentPhase === 'in_progress' ||
    currentPhase === 'arrived' ||
    !nextWaitingPassenger
      ? offer.destination
      : nextWaitingPassenger.meetingSpotLabel;
  const headingTargetLat =
    currentPhase === 'in_progress' ||
    currentPhase === 'arrived' ||
    !nextWaitingPassenger
      ? offer.destinationLat
      : nextWaitingPassenger.lat;
  const headingTargetLng =
    currentPhase === 'in_progress' ||
    currentPhase === 'arrived' ||
    !nextWaitingPassenger
      ? offer.destinationLng
      : nextWaitingPassenger.lng;

  const maskedPlate = maskLicensePlate(
    currentUser.licensePlate,
    Boolean(currentUser.revealFullPlateAtPickup)
  );

  const handlePhaseAdvance = async () => {
    if (currentPhase === 'completed') {
      router.push('/my-offers/ledger');
      return;
    }
    if (currentPhase === 'arrived') {
      setClosureOpen(true);
      return;
    }

    const nextMap: Record<'scheduled' | 'boarding' | 'in_progress', TripPhase> =
      {
        scheduled: 'boarding',
        boarding: 'in_progress',
        in_progress: 'arrived',
      };
    const nextPhase = nextMap[currentPhase];

    if (isOffline) {
      enqueueOfflineDriverMutation({
        offerId: offer.id,
        kind: 'trip_phase',
        payload: { nextPhase },
      });
      setLocalPhaseOverride(nextPhase);
      setQueuedCount(listOfflineDriverMutations(offer.id).length);
      return;
    }

    setBusyKey('phase');
    try {
      await api.updateTripPhase({ offerId: offer.id, nextPhase });
      track('driver_trip_phase_changed', { offerId: offer.id, nextPhase });
      await refreshAll();
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.isOffline) {
        enqueueOfflineDriverMutation({
          offerId: offer.id,
          kind: 'trip_phase',
          payload: { nextPhase },
        });
        setLocalPhaseOverride(nextPhase);
        setQueuedCount(listOfflineDriverMutations(offer.id).length);
      } else {
        pushToast({
          message: t.errors.networkAction,
          variant: 'error',
        });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleBoardingUpdate = async (
    booking: SeatBooking,
    boardingStatus: PassengerBoardingStatus,
    overrideWaitWindow = false
  ) => {
    if (isOffline) {
      enqueueOfflineDriverMutation({
        offerId: offer.id,
        kind: 'boarding',
        payload: {
          bookingId: booking.id,
          boardingStatus,
          overrideWaitWindow,
        },
      });
      setLocalBoardingOverrides((prev) => ({
        ...prev,
        [booking.id]: boardingStatus,
      }));
      setQueuedCount(listOfflineDriverMutations(offer.id).length);
      return;
    }

    setBusyKey(`board-${booking.id}-${boardingStatus}`);
    try {
      await api.updatePassengerBoarding({
        offerId: offer.id,
        bookingId: booking.id,
        boardingStatus,
        overrideWaitWindow,
      });
      track('driver_boarding_updated', {
        offerId: offer.id,
        bookingId: booking.id,
        boardingStatus,
      });
      await refreshAll();
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.isOffline) {
        enqueueOfflineDriverMutation({
          offerId: offer.id,
          kind: 'boarding',
          payload: {
            bookingId: booking.id,
            boardingStatus,
            overrideWaitWindow,
          },
        });
        setLocalBoardingOverrides((prev) => ({
          ...prev,
          [booking.id]: boardingStatus,
        }));
        setQueuedCount(listOfflineDriverMutations(offer.id).length);
      } else {
        pushToast({ message: t.errors.networkAction, variant: 'error' });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickDelay = async (minutes: 5 | 10 | 15) => {
    const body = t.booking.systemEvents.trip_delayed(minutes);
    if (isOffline) {
      enqueueOfflineDriverMutation({
        offerId: offer.id,
        kind: 'broadcast_delay',
        payload: { body, delayMinutes: minutes },
      });
      setQueuedCount(listOfflineDriverMutations(offer.id).length);
      pushToast({
        message: t.driver.live.delaySentToast(minutes),
        variant: 'info',
      });
      return;
    }

    setBusyKey(`delay-${minutes}`);
    try {
      await api.broadcastToOfferPassengers({
        offerId: offer.id,
        body,
        kind: 'delay',
        delayMinutes: minutes,
      });
      track('driver_broadcast_sent', {
        offerId: offer.id,
        delayMinutes: minutes,
      });
      pushToast({
        message: t.driver.live.delaySentToast(minutes),
        variant: 'success',
      });
      await refreshAll();
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleShareTrip = async () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/trajets/${offer.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${offer.departure} → ${offer.destination}`,
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
        pushToast({ message: t.offers.shareCopied, variant: 'success' });
      }
    } catch {
      // Ignore share cancellation
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-bg">
      {/* Full-Screen Live Map Layer (Waze × Uber Driver Canvas) */}
      <div className="relative flex-1">
        <RouteStudioMap
          route={route}
          theme={theme}
          t={t}
          heightClass="h-[100dvh] min-h-[540px]"
          showLiveControls={false}
        />

        {/* Floating Top Guidance Bar + Exit + 1-Tap Security Shield */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 mx-auto max-w-2xl space-y-2">
          <div className="pointer-events-auto flex items-center gap-2 rounded-[var(--radius-container)] border border-border bg-surface/95 px-3 py-2.5 shadow-[var(--shadow-elevated)] backdrop-blur-sm">
            <Tooltip content={t.driver.live.exitLiveCta}>
              <Link
                href="/my-offers"
                aria-label={t.driver.live.exitLiveCta}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-bg text-ink transition-[transform,background-color] duration-150 hover:bg-surface-muted active:scale-[0.97]"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </Link>
            </Tooltip>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.05em] text-brand">
                {currentPhase === 'in_progress' || currentPhase === 'arrived'
                  ? t.driver.live.headToCampusLabel
                  : t.driver.live.nextStopLabel}
              </p>
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={headingTargetLabel}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="truncate text-sm font-semibold text-ink"
                >
                  {headingTargetLabel}
                </motion.p>
              </AnimatePresence>
              <p className="font-mono text-xs tabular-nums text-ink-soft">
                {formatRideTime24(offer.departureTime, locale)}
                {route
                  ? ` · ${route.distanceKm} ${t.common.kmUnit} · ~${route.durationMinutes} ${t.common.minutesUnit}`
                  : ''}
              </p>
            </div>

            {/* 44px Security Shield Button */}
            <Tooltip content={t.driver.live.shieldAria}>
              <button
                type="button"
                aria-label={t.driver.live.shieldAria}
                onClick={() => setShieldOpen(true)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface-muted text-ink transition-[transform,background-color,border-color,color] duration-150 hover:border-brand hover:text-brand active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-brand"
              >
                <Shield className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </Tooltip>
          </div>

          {/* Honest Offline Queue Banner */}
          <AnimatePresence initial={false}>
            {(isOffline || queuedCount > 0) && (
              <motion.div
                key="offline-queue-banner"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                role="status"
                className="pointer-events-auto flex items-center gap-2 rounded-[var(--radius-control)] border border-warning/50 bg-surface/95 px-3.5 py-2 text-xs font-medium text-ink shadow-[var(--shadow-elevated)]"
              >
                <WifiOff className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                <span>{t.driver.live.offlineBanner(queuedCount)}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {conflicts.length > 0 && (
            <div className="pointer-events-auto">
              <ErrorBanner
                whatHappened={t.driver.live.offlineConflictTitle}
                why={conflicts[0].conflictMessage}
                whatToDo={t.errors.networkAction}
                retryLabel={t.common.close}
                onRetry={() => {
                  clearOfflineDriverQueue(offer.id);
                  setConflicts([]);
                  void refreshAll();
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Uber-Driver 3-Detent Bottom Action Sheet + Unique 56px Bottom CTA */}
      <section
        aria-label={t.driver.live.pageTitle}
        className={cn(
          'fixed inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-2xl flex-col rounded-t-[var(--radius-container)] border-t border-border bg-surface shadow-[var(--shadow-elevated)] transition-[max-height] duration-200 sm:border-x',
          detent === 'collapsed'
            ? 'max-h-[172px]'
            : detent === 'half'
              ? 'max-h-[54dvh]'
              : 'max-h-[82dvh]'
        )}
      >
        {/* Sheet Header / Detent Switcher */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={currentPhase}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.15 }}
                className="inline-flex"
              >
                <Badge
                  variant={
                    currentPhase === 'completed'
                      ? 'success'
                      : currentPhase === 'scheduled'
                        ? 'neutral'
                        : 'brand'
                  }
                >
                  {t.driver.live.phaseLabels[currentPhase]}
                </Badge>
              </motion.span>
            </AnimatePresence>
            {currentPhase === 'boarding' && (
              <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-ink-soft">
                <Clock className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                {waitWindowSecondsLeft > 0
                  ? t.driver.live.waitWindowRemaining(waitWindowSecondsLeft)
                  : t.driver.live.waitWindowElapsed}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Tooltip
              content={
                detent === 'expanded'
                  ? t.driver.live.sheetCollapseAria
                  : t.driver.live.sheetExpandAria
              }
            >
              <button
                type="button"
                aria-label={
                  detent === 'expanded'
                    ? t.driver.live.sheetCollapseAria
                    : t.driver.live.sheetExpandAria
                }
                onClick={() =>
                  setDetent((d) =>
                    d === 'collapsed'
                      ? 'half'
                      : d === 'half'
                        ? 'expanded'
                        : 'collapsed'
                  )
                }
                className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-ink-soft transition-[transform,background-color,color] duration-150 hover:bg-surface-muted hover:text-ink active:scale-[0.95]"
              >
                {detent === 'expanded' ? (
                  <ChevronDown className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Scrollable Sheet Body */}
        {detent !== 'collapsed' && (
          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
            {/* External GPS Handoff — Waze & Google Maps (1 tap) */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                {t.driver.live.gpsLabel}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={buildExternalGpsUrl(
                    'waze',
                    headingTargetLabel,
                    headingTargetLat,
                    headingTargetLng
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface-muted px-3 text-sm font-semibold text-ink transition-[transform,background-color,border-color] duration-150 hover:border-brand/50 hover:bg-bg active:scale-[0.97]"
                >
                  <WazeLogo className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.driver.live.openWaze}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-ink-soft" aria-hidden="true" />
                </a>
                <a
                  href={buildExternalGpsUrl(
                    'google',
                    headingTargetLabel,
                    headingTargetLat,
                    headingTargetLng
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface-muted px-3 text-sm font-semibold text-ink transition-[transform,background-color,border-color] duration-150 hover:border-brand/50 hover:bg-bg active:scale-[0.97]"
                >
                  <GoogleMapsLogo className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.driver.live.openGoogleMaps}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-ink-soft" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* 1-Tap Delay Broadcast (+5 / +10 / +15 min) */}
            {currentPhase !== 'completed' && acceptedBookings.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                  {t.driver.live.delayTitle}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {([5, 10, 15] as const).map((min) => (
                    <Button
                      key={min}
                      variant="outline"
                      size="touch"
                      loading={busyKey === `delay-${min}`}
                      disabled={busyKey !== null}
                      onClick={() => void handleQuickDelay(min)}
                      className="font-mono text-sm tabular-nums"
                    >
                      +{min} {t.common.minutesUnit}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {/* Ordered Passenger Boarding List (48px targets) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                  <Users className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  {t.driver.live.passengersTitle(
                    boardedCount,
                    acceptedBookings.length
                  )}
                </span>
                {maskedPlate && (
                  <span className="font-mono text-xs text-ink-soft">
                    {t.driver.live.plateVisibleBadge(maskedPlate)}
                  </span>
                )}
              </div>

              {acceptedBookings.length === 0 ? (
                <p className="rounded-[var(--radius-control)] bg-surface-muted p-3.5 text-sm text-ink-soft">
                  {t.driver.commandCenter.manifestEmpty}
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-[var(--radius-control)] border border-border bg-bg">
                  {acceptedBookings.map((b) => {
                    const status = b.boardingStatus ?? 'waiting';
                    return (
                      <li key={b.id} className="space-y-2.5 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-ink">
                              {b.passenger.firstName} ·{' '}
                              <span className="font-mono text-xs text-ink-soft">
                                {t.driver.incomingSheet.seatsLabel(
                                  b.seatsRequested
                                )}
                              </span>
                            </p>
                            <p className="flex items-center gap-1 truncate text-xs text-ink-soft">
                              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                              {b.meetingSpotLabel}
                            </p>
                          </div>
                          <Badge
                            variant={
                              status === 'onboard'
                                ? 'success'
                                : status === 'no_show'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {t.driver.live.boardingStatuses[status]}
                          </Badge>
                        </div>

                        {currentPhase !== 'completed' && (
                          <div className="grid grid-cols-3 gap-2">
                            <Button
                              variant="outline"
                              size="touch"
                              className={cn(
                                'px-2 text-xs',
                                status === 'onboard' &&
                                  'border-success bg-success/10 text-success'
                              )}
                              loading={busyKey === `board-${b.id}-onboard`}
                              disabled={busyKey !== null}
                              onClick={() =>
                                void handleBoardingUpdate(b, 'onboard')
                              }
                            >
                              <Check className="h-4 w-4" aria-hidden="true" />
                              {t.driver.live.markOnboardCta}
                            </Button>

                            <Button
                              variant="outline"
                              size="touch"
                              className="px-2 text-xs"
                              onClick={() =>
                                router.push(`/messages?c=${b.conversationId}`)
                              }
                            >
                              <MessageSquare className="h-4 w-4" aria-hidden="true" />
                              {t.driver.live.messagePassengerCta}
                            </Button>

                            <Button
                              variant="destructiveOutline"
                              size="touch"
                              className="px-2 text-xs"
                              loading={busyKey === `board-${b.id}-no_show`}
                              disabled={busyKey !== null}
                              onClick={() => {
                                if (waitWindowSecondsLeft > 0) {
                                  setNoShowCandidate(b);
                                } else {
                                  void handleBoardingUpdate(b, 'no_show', true);
                                }
                              }}
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                              {t.driver.live.markNoShowCta}
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Unique 56px Thumb-Zone Primary Action Bar */}
        <div className="border-t border-border bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <Button
            variant="primary"
            size="touch"
            loading={busyKey === 'phase'}
            disabled={busyKey !== null && busyKey !== 'phase'}
            onClick={() => void handlePhaseAdvance()}
            className="min-h-[56px] w-full text-base font-semibold"
          >
            {t.driver.live.primaryCtaByPhase[currentPhase]}
          </Button>
        </div>
      </section>

      {/* 1-Tap Safety Shield Sheet (shadcn Sheet) */}
      <Sheet open={shieldOpen} onOpenChange={setShieldOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto max-w-md rounded-t-[var(--radius-container)] border-border bg-surface p-6"
        >
          <SheetHeader className="p-0">
            <SheetTitle className="flex items-center gap-2 font-display text-xl font-bold text-ink">
              <Shield className="h-5 w-5 text-brand" aria-hidden="true" />
              {t.driver.live.shieldTitle}
            </SheetTitle>
          </SheetHeader>

          <div className="mt-4 space-y-3">
            <Button
              variant="outline"
              size="touch"
              className="w-full justify-start"
              onClick={() => {
                setShieldOpen(false);
                void handleShareTrip();
              }}
            >
              <Share2 className="h-4 w-4 text-brand" aria-hidden="true" />
              {t.driver.live.shieldShareLink}
            </Button>

            <Link
              href={`/report?type=offer&targetId=${offer.id}&authorId=${offer.authorId}&authorName=${encodeURIComponent(currentUser.firstName)}&next=${encodeURIComponent(`/my-offers/${offer.id}/live`)}`}
              className="flex min-h-[48px] w-full items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-6 text-base font-medium text-ink hover:bg-surface-muted"
            >
              <Flag className="h-4 w-4 text-brand" aria-hidden="true" />
              {t.driver.live.shieldReport}
            </Link>

            <a
              href="tel:911"
              className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-danger px-6 text-base font-semibold text-danger-fg hover:opacity-90"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              {t.driver.live.shieldCall911}
            </a>

            <p className="text-xs leading-relaxed text-ink-soft">
              {t.report.emergencyBody}
            </p>
          </div>
        </SheetContent>
      </Sheet>

      {/* Early No-Show Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(noShowCandidate)}
        onOpenChange={(open) => !open && setNoShowCandidate(null)}
        title={
          noShowCandidate
            ? t.driver.live.noShowEarlyConfirmTitle(
                noShowCandidate.passenger.firstName
              )
            : ''
        }
        description={t.driver.live.noShowEarlyConfirmBody}
        confirmLabel={t.driver.live.markNoShowCta}
        cancelLabel={t.common.cancel}
        onConfirm={async () => {
          if (!noShowCandidate) return;
          const target = noShowCandidate;
          setNoShowCandidate(null);
          await handleBoardingUpdate(target, 'no_show', true);
        }}
      />

      {/* 30-Second Ride Closure Modal */}
      <DriverRideClosureModal
        open={closureOpen}
        onOpenChange={setClosureOpen}
        offer={offer}
        driver={currentUser}
        acceptedBookings={acceptedBookings}
        onFinished={async () => {
          await refreshAll();
          router.push('/my-offers/ledger');
        }}
      />
    </div>
  );
}
