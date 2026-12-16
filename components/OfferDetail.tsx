'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import { AnimatePresence, motion } from 'motion/react';
import Markdown from 'react-markdown';
import {
  ArrowLeft,
  Ban,
  Bookmark,
  Calendar,
  CalendarPlus,
  Car,
  ChevronRight,
  Clock,
  ExternalLink,
  Flag,
  Info,
  MapPin,
  MessageSquare,
  Navigation,
  Pencil,
  Repeat,
  Route,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  GroundingCampusInfoResult,
  GroundingMeetingSpotsResult,
  PlannedRouteSummary,
  RideOffer,
  WaitlistEntry,
} from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { RouteStudioMap } from '@/components/MapsWorkspace';
import { Tooltip } from '@/components/Tooltip';
import { DriverBroadcastSheet } from '@/components/driver/DriverBroadcastSheet';
import { DriverPassengerManifest } from '@/components/driver/DriverPassengerManifest';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { fetchRealRoadRoute } from '@/lib/route-client';
import {
  buildRideIcsContent,
  estimateOfferDistanceKm,
  type RidePreferenceKey,
} from '@/lib/ridemate-rules';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function OfferDetail({ offerId }: { offerId: number }) {
  const router = useAppRouter();
  const { t, locale, theme } = useThemeLocale();
  const {
    currentUser,
    favoriteIds,
    bookings,
    toggleFavorite,
    refreshAll,
    setHideMobileBottomNav,
  } = useRideMateStore();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [loadedDetail, setLoadedDetail] = useState<{
    offerId: number;
    offer: RideOffer | null;
    notFound: boolean;
    error: string | null;
  } | null>(null);
  const loading = loadedDetail?.offerId !== offerId;
  const offer = loadedDetail?.offerId === offerId ? loadedDetail.offer : null;
  const notFound =
    loadedDetail?.offerId === offerId ? loadedDetail.notFound : false;
  const loadError =
    loadedDetail?.offerId === offerId ? loadedDetail.error : null;

  // Route & AI Grounding state keyed by offerId (auto-resets cleanly without sync setState in effect!)
  const [routeState, setRouteState] = useState<{
    offerId: number;
    route: PlannedRouteSummary | null;
  } | null>(null);
  const route = routeState?.offerId === offerId ? routeState.route : null;

  const [spotsLoading, setSpotsLoading] = useState(false);
  const [spotsState, setSpotsState] = useState<{
    offerId: number;
    result: GroundingMeetingSpotsResult | null;
    error: string | null;
  } | null>(null);
  const spotsResult =
    spotsState?.offerId === offerId ? spotsState.result : null;
  const spotsError = spotsState?.offerId === offerId ? spotsState.error : null;

  const [infoState, setInfoState] = useState<{
    offerId: number;
    mode: 'transit' | 'rules' | null;
    result: GroundingCampusInfoResult | null;
    error: string | null;
  } | null>(null);
  const infoMode = infoState?.offerId === offerId ? infoState.mode : null;
  const infoResult = infoState?.offerId === offerId ? infoState.result : null;
  const infoError = infoState?.offerId === offerId ? infoState.error : null;
  const [infoLoading, setInfoLoading] = useState(false);

  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const [waitlistState, setWaitlistState] = useState<{
    offerId: number;
    userId: number;
    entry: WaitlistEntry | null;
  } | null>(null);
  const myWaitlistEntry =
    waitlistState?.offerId === offerId &&
    waitlistState?.userId === currentUser?.id
      ? waitlistState.entry
      : null;
  const [waitlistSeats, setWaitlistSeats] = useState(1);
  const [waitlistSpot, setWaitlistSpot] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const infoReqSeq = useRef(0);

  // Enforce max 1 sticky action bar on mobile by hiding global bottom nav while OfferDetail sticky CTA is mounted
  useEffect(() => {
    setHideMobileBottomNav(true);
    return () => setHideMobileBottomNav(false);
  }, [setHideMobileBottomNav]);

  useEffect(() => {
    let cancelled = false;
    void api
      .getOffer(offerId)
      .then((found) => {
        if (cancelled) return;
        if (!found) {
          setLoadedDetail({
            offerId,
            offer: null,
            notFound: true,
            error: null,
          });
        } else {
          setLoadedDetail({
            offerId,
            offer: found,
            notFound: false,
            error: null,
          });
          track('offer_viewed', { offerId: found.id });
          void fetchRealRoadRoute({
            originLabel: found.departure,
            destinationLabel: found.destination,
            originLat: found.departureLat,
            originLng: found.departureLng,
            destinationLat: found.destinationLat,
            destinationLng: found.destinationLng,
          }).then((r) => {
            if (!cancelled) setRouteState({ offerId, route: r });
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const apiErr = err as ApiError;
        setLoadedDetail({
          offerId,
          offer: null,
          notFound: false,
          error: apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [offerId, reloadKey, api, t, track]);

  useEffect(() => {
    if (!currentUser || !offer || currentUser.id === offer.authorId) {
      return;
    }
    const targetOfferId = offer.id;
    const targetUserId = currentUser.id;
    let cancelled = false;
    void api
      .listOfferWaitlist(targetOfferId)
      .then((list) => {
        if (cancelled) return;
        const mine =
          list.find(
            (e) => e.passengerId === targetUserId && e.status === 'waiting'
          ) ?? null;
        setWaitlistState({
          offerId: targetOfferId,
          userId: targetUserId,
          entry: mine,
        });
        if (mine) {
          setWaitlistSeats(mine.seatsRequested);
          setWaitlistSpot(mine.meetingSpotLabel);
        }
      })
      .catch(() => {
        // Ignore non-critical waitlist preload error
      });
    return () => {
      cancelled = true;
    };
  }, [api, currentUser, offer]);

  const isSaved = offer ? favoriteIds.includes(offer.id) : false;
  const isOwnOffer = Boolean(currentUser && offer && currentUser.id === offer.authorId);

  const existingBooking = useMemo(() => {
    if (!currentUser || !offer) return null;
    return (
      bookings.find(
        (b) =>
          b.offerId === offer.id &&
          b.passengerId === currentUser.id &&
          (b.status === 'pending' || b.status === 'accepted')
      ) ?? null
    );
  }, [bookings, currentUser, offer]);

  const distanceKm = useMemo(() => {
    if (route?.distanceKm) return route.distanceKm;
    if (offer?.estimatedKm) return offer.estimatedKm;
    return offer ? estimateOfferDistanceKm(offer) : 10;
  }, [route, offer]);

  const handleShare = async () => {
    if (!offer || typeof window === 'undefined') return;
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
      try {
        await navigator.clipboard.writeText(url);
        pushToast({ message: t.offers.shareCopied, variant: 'success' });
      } catch {
        // Ignore clipboard denial
      }
    }
  };

  const handleExportIcs = () => {
    if (!offer) return;
    const content = buildRideIcsContent(offer, locale);
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ridemate-ride-${offer.id}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleFetchMeetingSpots = async () => {
    if (!offer) return;
    if (!currentUser) {
      router.push(`/auth?next=/trajets/${offer.id}`);
      return;
    }
    setSpotsLoading(true);
    setSpotsState({ offerId: offer.id, result: spotsResult, error: null });
    try {
      const res = await api.getMeetingSpots({
        location: offer.departure,
        destination: offer.destination,
        lat: offer.departureLat ?? undefined,
        lng: offer.departureLng ?? undefined,
        locale,
      });
      setSpotsState({ offerId: offer.id, result: res, error: null });
    } catch (err) {
      const apiErr = err as ApiError;
      setSpotsState({
        offerId: offer.id,
        result: null,
        error: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
      });
    } finally {
      setSpotsLoading(false);
    }
  };

  const handleFetchCampusInfo = async (mode: 'transit' | 'rules') => {
    if (!offer) return;
    if (!currentUser) {
      router.push(`/auth?next=/trajets/${offer.id}`);
      return;
    }
    const seq = ++infoReqSeq.current;
    setInfoState({ offerId: offer.id, mode, result: infoResult, error: null });
    setInfoLoading(true);
    try {
      const res = await api.getCampusInfo({
        mode,
        departure: offer.departure,
        destination: offer.destination,
        locale,
      });
      if (seq !== infoReqSeq.current) return;
      setInfoState({ offerId: offer.id, mode, result: res, error: null });
    } catch (err) {
      if (seq !== infoReqSeq.current) return;
      const apiErr = err as ApiError;
      setInfoState({
        offerId: offer.id,
        mode,
        result: null,
        error: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
      });
    } finally {
      if (seq === infoReqSeq.current) setInfoLoading(false);
    }
  };

  const handleBlockDriver = async () => {
    if (!offer) return;
    setBlockBusy(true);
    try {
      await api.blockUser(offer.authorId);
      await refreshAll();
      setBlockDialogOpen(false);
      pushToast({ message: t.offers.blockConfirmAction, variant: 'info' });
      router.push('/trajets');
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setBlockBusy(false);
    }
  };

  const handleToggleOwnStatus = async () => {
    if (!offer) return;
    setStatusBusy(true);
    try {
      const nextStatus = offer.status === 'open' ? 'full' : 'open';
      const updated = await api.updateOffer({ id: offer.id, status: nextStatus });
      setLoadedDetail({
        offerId: offer.id,
        offer: updated.offer,
        notFound: false,
        error: null,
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
      setStatusBusy(false);
    }
  };

  const handleJoinWaitlist = async () => {
    if (!offer || !currentUser) return;
    setWaitlistBusy(true);
    try {
      const spot =
        waitlistSpot.trim() ||
        offer.approvedMeetingSpots?.[0]?.label ||
        offer.departure;
      const res = await api.joinOfferWaitlist({
        offerId: offer.id,
        seatsRequested: waitlistSeats,
        meetingSpotLabel: spot,
      });
      setWaitlistState({
        offerId: offer.id,
        userId: currentUser.id,
        entry: res.entry,
      });
      pushToast({
        message: t.offers.waitlist.joinedToast,
        variant: 'success',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setWaitlistBusy(false);
    }
  };

  const handleLeaveWaitlist = async () => {
    if (!offer || !currentUser) return;
    setWaitlistBusy(true);
    try {
      await api.leaveOfferWaitlist(offer.id);
      setWaitlistState({
        offerId: offer.id,
        userId: currentUser.id,
        entry: null,
      });
      pushToast({
        message: t.offers.waitlist.leftToast,
        variant: 'info',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setWaitlistBusy(false);
    }
  };

  const offerAcceptedBookings = useMemo(() => {
    if (!offer) return [];
    return bookings.filter(
      (b) => b.offerId === offer.id && b.status === 'accepted'
    );
  }, [bookings, offer]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6 xl:max-w-6xl">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-[360px] w-full rounded-[var(--radius-container)]" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 xl:max-w-6xl">
        <ErrorBanner
          whatHappened={t.errors.whatHappenedDefault}
          whatToDo={loadError}
          retryLabel={t.errors.retryButton}
          onRetry={() => {
            setLoadedDetail(null);
            setReloadKey((k) => k + 1);
          }}
        />
      </div>
    );
  }

  if (notFound || !offer) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="not-found"
          code="404"
          title={t.errors.notFoundTitle}
          body={t.errors.notFoundBody}
          actionLabel={t.offers.backToList}
          onAction={() => router.push('/trajets')}
        />
      </div>
    );
  }

  const isRideFullForPassenger =
    !isOwnOffer &&
    !existingBooking &&
    offer.status !== 'expired' &&
    (offer.status === 'full' || offer.seats <= 0);

  const canRequestSeat =
    !isOwnOffer && offer.status === 'open' && offer.seats > 0 && !existingBooking;

  const primaryActionLabel = isOwnOffer
    ? t.myOffers.editOffer
    : existingBooking
      ? t.booking.openExistingThread
      : !currentUser
        ? t.offers.signInToContact
        : isRideFullForPassenger
          ? myWaitlistEntry
            ? t.offers.waitlist.leaveButton
            : t.offers.waitlist.joinButton
          : t.offers.requestSeat;

  const handlePrimaryAction = () => {
    if (isOwnOffer) {
      router.push(`/publish?edit=${offer.id}`);
      return;
    }
    if (existingBooking) {
      router.push(`/messages?c=${existingBooking.conversationId}`);
      return;
    }
    if (!currentUser) {
      router.push(`/auth?next=${encodeURIComponent(`/trajets/${offer.id}/contact`)}`);
      return;
    }
    if (isRideFullForPassenger) {
      if (myWaitlistEntry) {
        void handleLeaveWaitlist();
      } else {
        void handleJoinWaitlist();
      }
      return;
    }
    if (canRequestSeat) {
      router.push(`/trajets/${offer.id}/contact`);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pb-28 pt-8 sm:px-6 md:pb-12 lg:px-8 xl:max-w-6xl">
      {/* Breadcrumb back */}
      <Link
        href="/trajets"
        className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-ink-soft transition-colors duration-150 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        {t.offers.backToList}
      </Link>

      {/* Title & Status Header */}
      <header className="mt-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={
              offer.status === 'open'
                ? 'success'
                : offer.status === 'full'
                  ? 'warning'
                  : 'neutral'
            }
          >
            {t.offers.status[offer.status]} · {t.offers.seatsLabel(offer.seats)}
          </Badge>
          {offer.recurrenceDays && offer.recurrenceDays.length > 0 && (
            <Badge variant="neutral">
              <Repeat className="h-3 w-3" aria-hidden="true" />
              {offer.recurrenceDays
                .map((d) => t.weekdays[d].short)
                .join(' · ')}
            </Badge>
          )}
          {offer.returnOfferId && (
            <Tooltip content={t.offers.roundTripBadge}>
              <Link href={`/trajets/${offer.returnOfferId}`}>
                <Badge variant="brand">{t.offers.roundTripBadge}</Badge>
              </Link>
            </Tooltip>
          )}
        </div>

        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
          {offer.departure} → {offer.destination}
        </h1>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-sm tabular-nums text-ink-soft">
          <span className="inline-flex items-center gap-2 font-semibold text-ink">
            <Calendar className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
            {formatRideDate(offer.departureTime, locale)}
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-ink">
            <Clock className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
            {formatRideTime24(offer.departureTime, locale)}
          </span>
          <span>
            {distanceKm} {t.common.kmUnit}
            {route ? ` · ~${route.durationMinutes} ${t.common.minutesUnit}` : ''}
          </span>
        </div>

        {/* Desktop Primary Action + Secondary Utilities */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Tooltip content={primaryActionLabel}>
            <Button
              variant={
                isRideFullForPassenger && myWaitlistEntry ? 'outline' : 'primary'
              }
              size="touch"
              loading={isRideFullForPassenger && waitlistBusy}
              disabled={
                !isOwnOffer &&
                !existingBooking &&
                Boolean(currentUser) &&
                !canRequestSeat &&
                !isRideFullForPassenger
              }
              onClick={handlePrimaryAction}
            >
              {isOwnOffer ? (
                <Pencil className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              ) : isRideFullForPassenger ? (
                myWaitlistEntry ? (
                  <UserMinus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                )
              ) : (
                <MessageSquare className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              {primaryActionLabel}
            </Button>
          </Tooltip>

          {isOwnOffer && offer.status !== 'expired' && (
            <>
              <Tooltip content={t.driver.commandCenter.nextDepartureLiveCta}>
                <Button
                  variant="outline"
                  onClick={() => router.push(`/my-offers/${offer.id}/live`)}
                >
                  <Navigation className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                  {t.driver.commandCenter.nextDepartureLiveCta}
                </Button>
              </Tooltip>
              <Tooltip
                content={
                  offer.status === 'open'
                    ? t.myOffers.markFull
                    : t.myOffers.reopenOffer
                }
              >
                <Button
                  variant="outline"
                  loading={statusBusy}
                  onClick={() => void handleToggleOwnStatus()}
                >
                  {offer.status === 'open'
                    ? t.myOffers.markFull
                    : t.myOffers.reopenOffer}
                </Button>
              </Tooltip>
            </>
          )}

          {!isOwnOffer && (
            <Tooltip
              content={
                isSaved ? t.offers.removeFavorite : t.offers.saveFavorite
              }
            >
              <Button
                variant="outline"
                onClick={() => void toggleFavorite(offer.id)}
                aria-pressed={isSaved}
              >
                <motion.span
                  key={isSaved ? 'saved' : 'unsaved'}
                  initial={{ scale: 0.72 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 560, damping: 22 }}
                  className="inline-flex"
                >
                  <Bookmark
                    className="h-4 w-4"
                    fill={isSaved ? 'currentColor' : 'none'}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </motion.span>
                {isSaved ? t.offers.savedLabel : t.offers.saveFavorite}
              </Button>
            </Tooltip>
          )}

          <Tooltip content={t.offers.shareRide}>
            <Button variant="outline" onClick={() => void handleShare()}>
              <Share2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t.offers.shareRide}
            </Button>
          </Tooltip>

          <Tooltip content={t.offers.exportCalendar}>
            <Button variant="outline" onClick={handleExportIcs}>
              <CalendarPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t.offers.exportCalendar}
            </Button>
          </Tooltip>
        </div>

        {isRideFullForPassenger && currentUser && (
          <div className="mt-2 space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus
                  className="h-4 w-4 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-ink">
                  {t.offers.waitlist.cardTitle}
                </h2>
              </div>
              {myWaitlistEntry && (
                <Badge variant="brand">{t.offers.waitlist.joinedBadge}</Badge>
              )}
            </div>

            {myWaitlistEntry ? (
              <p className="text-xs leading-relaxed text-ink-soft">
                {t.offers.waitlist.joinedBody(myWaitlistEntry.meetingSpotLabel)}
              </p>
            ) : (
              <>
                <p className="text-xs leading-relaxed text-ink-soft">
                  {t.offers.waitlist.cardBody}
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[140px_1fr]">
                  <div className="space-y-1">
                    <label
                      htmlFor="waitlist-seats"
                      className="block text-xs font-medium text-ink-soft"
                    >
                      {t.offers.waitlist.seatsWantedLabel}
                    </label>
                    <select
                      id="waitlist-seats"
                      value={waitlistSeats}
                      onChange={(e) => setWaitlistSeats(Number(e.target.value))}
                      className="h-10 w-full rounded-[var(--radius-control)] border border-border bg-bg px-3 text-sm text-ink"
                    >
                      <option value={1}>1</option>
                      <option value={2}>2</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="waitlist-spot"
                      className="block text-xs font-medium text-ink-soft"
                    >
                      {t.offers.waitlist.pickupSpotLabel}
                    </label>
                    <input
                      id="waitlist-spot"
                      type="text"
                      maxLength={140}
                      value={waitlistSpot}
                      onChange={(e) => setWaitlistSpot(e.target.value)}
                      placeholder={
                        offer.approvedMeetingSpots?.[0]?.label ?? offer.departure
                      }
                      className="h-10 w-full rounded-[var(--radius-control)] border border-border bg-bg px-3 text-base text-ink sm:text-sm"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {!isOwnOffer && offer.revealedPlate && (
          <div
            role="status"
            className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-success/40 bg-success/10 px-3.5 py-2 font-mono text-xs font-semibold text-ink"
          >
            <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
            {t.driver.commandCenter.revealedPlateBanner(offer.revealedPlate)}
          </div>
        )}

        {!isOwnOffer && !canRequestSeat && !existingBooking && currentUser && (
          <p className="text-sm font-medium text-warning">
            {t.offers.status[offer.status]} — {t.offers.seatsLabel(offer.seats)}
          </p>
        )}
      </header>

      {/* Owner Command Band (Manifest, Broadcast & Waitlist) */}
      {isOwnOffer && (
        <section className="mt-6">
          <DriverPassengerManifest
            offer={offer}
            acceptedBookings={offerAcceptedBookings}
            onOpenBroadcast={() => setBroadcastOpen(true)}
            onUpdated={async () => {
              await refreshAll();
              setReloadKey((k) => k + 1);
            }}
          />
          <DriverBroadcastSheet
            open={broadcastOpen}
            onOpenChange={setBroadcastOpen}
            offer={offer}
            acceptedBookings={offerAcceptedBookings}
            onSent={refreshAll}
          />
        </section>
      )}

      {/* Panoramic Route Map */}
      <section className="mt-8">
        <RouteStudioMap
          route={route}
          theme={theme}
          t={t}
          heightClass="h-[320px] sm:h-[400px]"
        />
      </section>

      {/* Route summary */}
      <section className="mt-6 flex items-center gap-3 font-mono text-sm tabular-nums text-ink">
        <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-3 py-1.5">
          <Route className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
          {distanceKm} {t.common.kmUnit}
        </span>
      </section>

      {/* Driver & Vehicle Details — separated by spacing & horizontal rule, ZERO nested cards */}
      <section className="mt-12 grid grid-cols-1 gap-10 border-t border-border pt-10 md:grid-cols-2">
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t.offers.driverLabel}
          </h2>
          <Link
            href={`/drivers/${offer.author.id}`}
            className="group flex items-center gap-4 rounded-[var(--radius-container)] border border-border bg-surface p-4 transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/40 hover:shadow-[var(--shadow-elevated)] active:scale-[0.99]"
          >
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-muted font-display text-lg font-bold text-ink"
              aria-hidden="true"
            >
              {offer.author.firstName.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-base font-semibold text-ink">
                <span>{offer.author.firstName}</span>
                {offer.author.emailVerified && (
                  <ShieldCheck
                    className="h-4 w-4 text-success"
                    strokeWidth={1.75}
                    aria-label={t.auth.verifiedBadge}
                  />
                )}
              </p>
              <p className="truncate text-sm text-ink-soft">
                {offer.author.schoolName}
              </p>
              {offer.author.rating != null && (
                <p className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-ink">
                  <Star
                    className="h-3.5 w-3.5 text-brand"
                    fill="currentColor"
                    aria-hidden="true"
                  />
                  {offer.author.rating.toFixed(1)} ({offer.author.reviewCount ?? 0})
                </p>
              )}
            </div>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-ink-soft transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </Link>

          <div className="space-y-2 pt-2">
            <h3 className="text-sm font-semibold text-ink">
              {t.offers.notesLabel}
            </h3>
            <p className="max-w-[65ch] text-base leading-relaxed text-ink-soft">
              {offer.description || t.offers.noNotes}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t.offers.vehicleLabel}
          </h2>
          <div className="space-y-3 text-base text-ink">
            <p className="flex items-center gap-2 font-medium">
              <Car className="h-5 w-5 text-ink-soft" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {offer.vehicleModel}
                {offer.vehicleColor ? ` · ${offer.vehicleColor}` : ''}
              </span>
            </p>
            <p className="flex items-center gap-2 text-sm text-ink-soft">
              <Users className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.offers.seatsLabel(offer.seats)}</span>
            </p>

            {offer.ridePreferences.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {offer.ridePreferences.map((pref) => (
                  <Badge key={pref} variant="neutral">
                    {t.prefs[pref as RidePreferenceKey] ?? pref}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {offer.photoUrl && (
            <div className="overflow-hidden rounded-[var(--radius-container)] border border-border">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={offer.photoUrl}
                alt={t.publish.photoAlt}
                loading="lazy"
                className="aspect-video w-full object-cover"
              />
            </div>
          )}

          <p className="text-xs text-ink-soft">
            {t.offers.privacyProtectedNote}
          </p>
        </div>
      </section>

      {/* AI Grounding Helpers — Meeting Spots & Traffic / SAAQ Rules (Styled prose!) */}
      <section className="mt-12 grid grid-cols-1 gap-8 border-t border-border pt-10 md:grid-cols-2">
        {/* Safe Meeting Spots */}
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
              <MapPin className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
              {t.grounding.meetingSpotsTitle}
            </h2>
            <p className="text-sm text-ink-soft">
              {t.grounding.meetingSpotsSubtitle}
            </p>
          </div>

          <Button
            variant="outline"
            loading={spotsLoading}
            loadingLabel={t.grounding.meetingSpotsLoading}
            onClick={() => void handleFetchMeetingSpots()}
          >
            <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {t.grounding.meetingSpotsButton}
          </Button>

          {spotsError && (
            <ErrorBanner
              whatHappened={t.errors.whatHappenedDefault}
              whatToDo={spotsError}
              retryLabel={t.errors.retryButton}
              onRetry={() => void handleFetchMeetingSpots()}
            />
          )}

          {spotsLoading && !spotsResult && (
            <div className="space-y-2.5 rounded-[var(--radius-container)] border border-border bg-surface p-4">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            {spotsResult && (
              <motion.div
                key={`spots-${offer.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-4"
              >
                <div className="prose prose-sm max-w-none text-ink dark:prose-invert">
                  <Markdown>{spotsResult.text}</Markdown>
                </div>
                {spotsResult.places.length > 0 && (
                  <div className="border-t border-border pt-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                      {t.grounding.mapsLinksLabel}
                    </p>
                    <ul className="mt-2 space-y-1">
                      {spotsResult.places.map((p) => (
                        <li key={p.uri}>
                          <a
                            href={p.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-sm text-brand hover:underline"
                          >
                            {p.title}
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Transit & Quebec SAAQ Rules */}
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
              <Info className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
              {t.grounding.campusInfoTitle}
            </h2>
            <p className="text-sm text-ink-soft">
              {t.grounding.campusInfoSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              loading={infoLoading && infoMode === 'transit'}
              loadingLabel={t.grounding.campusInfoLoading}
              aria-pressed={infoMode === 'transit'}
              className={cn(
                infoMode === 'transit' && 'border-brand text-brand'
              )}
              onClick={() => void handleFetchCampusInfo('transit')}
            >
              {t.grounding.campusInfoTransitBtn}
            </Button>
            <Button
              variant="outline"
              loading={infoLoading && infoMode === 'rules'}
              loadingLabel={t.grounding.campusInfoLoading}
              aria-pressed={infoMode === 'rules'}
              className={cn(infoMode === 'rules' && 'border-brand text-brand')}
              onClick={() => void handleFetchCampusInfo('rules')}
            >
              {t.grounding.campusInfoRulesBtn}
            </Button>
          </div>

          {infoError && infoMode && (
            <ErrorBanner
              whatHappened={t.errors.whatHappenedDefault}
              whatToDo={infoError}
              retryLabel={t.errors.retryButton}
              onRetry={() => void handleFetchCampusInfo(infoMode)}
            />
          )}

          {infoLoading && !infoResult && (
            <div className="space-y-2.5 rounded-[var(--radius-container)] border border-border bg-surface p-4">
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            {infoResult && (
              <motion.div
                key={`info-${infoMode ?? 'none'}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-4"
              >
                <div className="prose prose-sm max-w-none text-ink dark:prose-invert">
                  <Markdown>{infoResult.text}</Markdown>
                </div>
                {infoResult.sources.length > 0 && (
                  <div className="border-t border-border pt-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                      {t.grounding.sourcesLabel}
                    </p>
                    <ul className="mt-2 space-y-1">
                      {infoResult.sources.map((src) => (
                        <li key={src.uri}>
                          <a
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-sm text-brand hover:underline"
                          >
                            {src.title}
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Safety Footer Actions (spaced away from Primary CTA) */}
      {!isOwnOffer && (
        <section className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
          <p className="text-sm text-ink-soft">{t.offers.safetyNotice}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Tooltip content={t.offers.reportOffer}>
              <Link
                href={`/report?type=offer&targetId=${offer.id}&authorId=${offer.authorId}&authorName=${encodeURIComponent(offer.author.firstName)}&next=${encodeURIComponent(`/trajets/${offer.id}`)}`}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] border border-border px-3 text-sm font-medium text-ink-soft transition-[transform,background-color,color] duration-150 hover:bg-surface-muted hover:text-ink active:scale-[0.98]"
              >
                <Flag className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {t.offers.reportOffer}
              </Link>
            </Tooltip>

            {currentUser && (
              <Tooltip content={t.offers.blockDriver}>
                <Button
                  variant="destructiveOutline"
                  size="compact"
                  onClick={() => setBlockDialogOpen(true)}
                >
                  <Ban className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {t.offers.blockDriver}
                </Button>
              </Tooltip>
            )}
          </div>
        </section>
      )}

      {/* Single Mobile Sticky Action Bar (AppShell mobile nav auto-hidden) */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-sm pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div>
            <p className="font-mono text-sm font-semibold tabular-nums text-ink">
              {distanceKm} {t.common.kmUnit}
            </p>
            <p className="text-xs text-ink-soft">
              {t.offers.seatsLabel(offer.seats)}
            </p>
          </div>
          <Button
            variant={
              isRideFullForPassenger && myWaitlistEntry ? 'outline' : 'primary'
            }
            size="touch"
            loading={isRideFullForPassenger && waitlistBusy}
            disabled={
              !isOwnOffer &&
              !existingBooking &&
              Boolean(currentUser) &&
              !canRequestSeat &&
              !isRideFullForPassenger
            }
            onClick={handlePrimaryAction}
          >
            {primaryActionLabel}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={blockDialogOpen}
        onOpenChange={setBlockDialogOpen}
        title={t.offers.blockConfirmTitle(offer.author.firstName)}
        description={t.offers.blockConfirmBody(offer.author.firstName)}
        confirmLabel={t.offers.blockConfirmAction}
        cancelLabel={t.common.cancel}
        loading={blockBusy}
        onConfirm={handleBlockDriver}
      />
    </div>
  );
}
