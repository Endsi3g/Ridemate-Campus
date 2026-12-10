'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  MessageSquare,
  Minus,
  Plus,
} from 'lucide-react';
import type { RideOffer } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  buildDefaultApprovedSpots,
  buildPrefilledStarterMessage,
} from '@/lib/ridemate-rules';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const MAX_MSG_LENGTH = 1000;

export function ContactBookingFlow({ offerId }: { offerId: number }) {
  const router = useAppRouter();
  const { t, locale } = useThemeLocale();
  const { currentUser, sessionReady, bookings, refreshAll } = useRideMateStore();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [loadedState, setLoadedState] = useState<{
    offerId: number;
    offer: RideOffer | null;
    error: string | null;
  } | null>(null);
  const offer = loadedState?.offerId === offerId ? loadedState.offer : null;
  const loadError = loadedState?.offerId === offerId ? loadedState.error : null;
  const loading = loadedState?.offerId !== offerId;

  const [seatsRequested, setSeatsRequested] = useState(1);
  const [spotId, setSpotId] = useState<string>('main-dropoff');
  const [customSpot, setCustomSpot] = useState('');
  const [customSpotTouched, setCustomSpotTouched] = useState(false);

  // Preserve custom user edits across spot & locale changes!
  const [customMessage, setCustomMessage] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorInfo, setErrorInfo] = useState<{
    what: string;
    why?: string;
    action: string;
    offline?: boolean;
  } | null>(null);
  const [createdConversationId, setCreatedConversationId] = useState<
    number | null
  >(null);

  useEffect(() => {
    let cancelled = false;
    void api
      .getOffer(offerId)
      .then((found) => {
        if (!cancelled) {
          setLoadedState({ offerId, offer: found, error: null });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const apiErr = err as ApiError;
        setLoadedState({
          offerId,
          offer: null,
          error: apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [offerId, api, t.errors.offlineAction, t.errors.networkAction]);

  const spotOptions = useMemo(() => {
    const dep = offer?.departure ?? '';
    const driverSpots =
      offer?.approvedMeetingSpots && offer.approvedMeetingSpots.length > 0
        ? offer.approvedMeetingSpots
        : buildDefaultApprovedSpots(dep, locale, {
            lat: offer?.departureLat ?? null,
            lng: offer?.departureLng ?? null,
          });
    return [
      ...driverSpots.map((s) => ({
        id: s.id,
        label: s.label,
        lat: s.lat ?? null,
        lng: s.lng ?? null,
      })),
      {
        id: 'custom',
        label: t.booking.customSpotOption,
        lat: null as number | null,
        lng: null as number | null,
      },
    ];
  }, [offer, locale, t.booking.customSpotOption]);

  const defaultStarterMessage = useMemo(() => {
    if (!offer) return '';
    return buildPrefilledStarterMessage(locale, {
      driverFirstName: offer.author.firstName,
      departure: offer.departure,
      destination: offer.destination,
      departureTime: offer.departureTime,
    });
  }, [offer, locale]);

  const messageText = customMessage ?? defaultStarterMessage;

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

  if (!sessionReady) {
    return (
      <div className="mx-auto max-w-[720px] space-y-6 px-4 py-12 sm:px-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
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
          onAction={() =>
            router.push(
              `/auth?next=${encodeURIComponent(`/trajets/${offerId}/contact`)}`
            )
          }
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[720px] space-y-6 px-4 py-12 sm:px-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-12 sm:px-6">
        <ErrorBanner
          whatHappened={t.errors.whatHappenedDefault}
          whatToDo={loadError}
          retryLabel={t.errors.retryButton}
          onRetry={() => setLoadedState(null)}
        />
      </div>
    );
  }

  if (!offer) {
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

  if (offer.authorId === currentUser.id) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={t.offers.ownOfferNote}
          body={t.myOffers.subheading}
          actionLabel={t.myOffers.heading}
          onAction={() => router.push('/my-offers')}
        />
      </div>
    );
  }

  // Peak-End Completion Screen
  if (createdConversationId !== null) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="rounded-[var(--radius-container)] border border-border bg-surface p-8"
        >
          <motion.div
            initial={{ scale: 0.65 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 24 }}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success"
          >
            <CheckCircle2 className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
          </motion.div>
          <h1 className="mt-4 font-display text-3xl font-bold text-ink">
            {t.booking.doneTitle}
          </h1>
          <p className="mt-2 text-base text-ink">
            {t.booking.doneBody(offer.author.firstName, seatsRequested)}
          </p>
          <p className="mt-2 text-sm text-ink-soft">{t.booking.doneWhatNext}</p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="touch"
              onClick={() => router.push(`/messages?c=${createdConversationId}`)}
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              {t.booking.openConversationCta}
            </Button>
            <Button
              variant="outline"
              size="touch"
              onClick={() => router.push('/trajets')}
            >
              {t.booking.backToOffersCta}
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  const maxSeats = Math.max(1, offer.seats);
  const effectiveSpotId = spotOptions.some((s) => s.id === spotId)
    ? spotId
    : (spotOptions[0]?.id ?? 'custom');
  const selectedSpotObj =
    spotOptions.find((s) => s.id === effectiveSpotId) ?? spotOptions[0];
  const resolvedSpotLabel =
    effectiveSpotId === 'custom' ? customSpot.trim() : selectedSpotObj.label;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorInfo(null);
    if (spotId === 'custom' && customSpot.trim().length < 3) {
      setCustomSpotTouched(true);
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createBookingRequest({
        offerId: offer.id,
        seatsRequested,
        meetingSpotId: selectedSpotObj.id,
        meetingSpotLabel: resolvedSpotLabel,
        meetingSpotLat: selectedSpotObj.lat,
        meetingSpotLng: selectedSpotObj.lng,
        note: messageText,
      });
      await refreshAll();
      track('booking_requested', {
        offerId: offer.id,
        seatsRequested,
      });
      setCreatedConversationId(res.conversationId);
    } catch (err) {
      const apiErr = err as ApiError;
      const why =
        apiErr.code === 'account_approval_required'
          ? t.auth.accountPendingActionError
          : apiErr.code === 'rate_limit_exceeded'
            ? t.messages.rateLimitError
            : apiErr.code === 'user_blocked'
              ? t.messages.blockedNotice
              : apiErr.isOffline
                ? t.errors.offlineWhy
                : t.errors.networkWhy;
      setErrorInfo({
        what: t.errors.whatHappenedDefault,
        why,
        action: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        offline: apiErr.isOffline,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[720px] px-4 py-8 sm:px-6 lg:py-12">
      <Link
        href={`/trajets/${offer.id}`}
        className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        {t.common.back}
      </Link>

      <header className="mt-4 space-y-2">
        <h1 className="font-display text-3xl font-bold text-ink">
          {t.booking.heading}
        </h1>
        <p className="text-base text-ink-soft">{t.booking.subheading}</p>
      </header>

      {/* Compact Ride Summary Context */}
      <div className="mt-6 rounded-[var(--radius-container)] border border-border bg-surface p-5">
        <div className="flex items-stretch gap-3">
          <div className="flex flex-col items-center py-1" aria-hidden="true">
            <span className="h-2 w-2 rounded-full border-2 border-ink bg-surface" />
            <span className="my-1 w-px flex-1 bg-border" />
            <span className="h-2 w-2 rounded-full bg-brand" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate text-sm font-semibold text-ink">
              {offer.departure}
            </p>
            <p className="truncate text-sm font-semibold text-ink">
              {offer.destination}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-border pt-3 font-mono text-xs tabular-nums text-ink-soft">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {formatRideDate(offer.departureTime, locale)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatRideTime24(offer.departureTime, locale)}
          </span>
          <span>
            {offer.author.firstName} · {t.offers.seatsLabel(offer.seats)}
          </span>
        </div>
      </div>

      {existingBooking ? (
        <div className="mt-8 space-y-4 rounded-[var(--radius-container)] border border-border bg-surface p-6">
          <p className="text-base font-medium text-ink">
            {t.booking.alreadyBookedNotice}
          </p>
          <Button
            variant="primary"
            size="touch"
            onClick={() =>
              router.push(`/messages?c=${existingBooking.conversationId}`)
            }
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            {t.booking.openExistingThread}
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-8 space-y-8" noValidate>
          {errorInfo && (
            <ErrorBanner
              whatHappened={errorInfo.what}
              why={errorInfo.why}
              whatToDo={errorInfo.action}
              isOffline={errorInfo.offline}
            />
          )}

          {/* Seats Needed */}
          <div className="space-y-2">
            <span className="block text-sm font-medium text-ink">
              {t.booking.seatsLabel}
            </span>
            <div className="inline-flex items-center gap-4 rounded-[var(--radius-control)] border border-border bg-surface p-2">
              <Tooltip content={t.publish.decreaseSeatsAria}>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={seatsRequested <= 1}
                  aria-label={t.publish.decreaseSeatsAria}
                  onClick={() => setSeatsRequested((s) => Math.max(1, s - 1))}
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Tooltip>
              <span className="min-w-[84px] overflow-hidden text-center font-mono text-base font-semibold tabular-nums text-ink">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={seatsRequested}
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    transition={{ duration: 0.14 }}
                    className="inline-block"
                  >
                    {t.booking.seatsRequestedLabel(seatsRequested)}
                  </motion.span>
                </AnimatePresence>
              </span>
              <Tooltip content={t.publish.increaseSeatsAria}>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={seatsRequested >= maxSeats}
                  aria-label={t.publish.increaseSeatsAria}
                  onClick={() =>
                    setSeatsRequested((s) => Math.min(maxSeats, s + 1))
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Tooltip>
            </div>
          </div>

          {/* Accessible Radio Group for Meeting Spot */}
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-ink">
              {t.booking.meetingSpotLabel}
            </legend>
            <div role="radiogroup" className="space-y-2">
              {spotOptions.map((opt) => {
                const checked = spotId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => setSpotId(opt.id)}
                    className={cn(
                      'flex min-h-[48px] w-full items-center gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-left text-sm transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.99]',
                      checked
                        ? 'border-brand bg-brand/10 font-medium text-ink'
                        : 'border-border bg-surface text-ink-soft hover:text-ink'
                    )}
                  >
                    <MapPin
                      className={cn(
                        'h-4 w-4 shrink-0',
                        checked ? 'text-brand' : 'text-ink-soft'
                      )}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">{opt.label}</span>
                    {checked && (
                      <Check
                        className="ml-auto h-4 w-4 shrink-0 text-brand"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <AnimatePresence initial={false}>
              {spotId === 'custom' && (
                <motion.div
                  key="custom-spot-input"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="overflow-hidden"
                >
                  <div className="space-y-2 pt-2">
                    <label
                      htmlFor="booking-custom-spot"
                      className="block text-sm font-medium text-ink"
                    >
                      {t.booking.customSpotLabel}
                    </label>
                    <input
                      id="booking-custom-spot"
                      type="text"
                      value={customSpot}
                      onChange={(e) => {
                        setCustomSpotTouched(false);
                        setErrorInfo(null);
                        setCustomSpot(e.target.value);
                      }}
                      onBlur={() => setCustomSpotTouched(true)}
                      placeholder={t.booking.customSpotPlaceholder}
                      className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
                    />
                    {customSpotTouched && customSpot.trim().length < 3 && (
                      <p role="alert" className="text-xs font-medium text-danger">
                        {t.publish.errors.departure_required}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </fieldset>

          {/* Message to Driver */}
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <label
                htmlFor="booking-message"
                className="block text-sm font-medium text-ink"
              >
                {t.booking.messageLabel}
              </label>
              <span className="font-mono text-xs text-ink-soft">
                {MAX_MSG_LENGTH - messageText.length}
              </span>
            </div>
            <p className="text-xs text-ink-soft">{t.booking.messageHelper}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    key: 'standard',
                    label: t.booking.messagePresets.standard,
                    build: () => defaultStarterMessage,
                  },
                  {
                    key: 'pickupQuestion',
                    label: t.booking.messagePresets.pickupQuestion,
                    build: () =>
                      t.booking.messagePresets.pickupQuestionBody(
                        offer.author.firstName,
                        spotId === 'custom'
                          ? customSpot.trim() || offer.departure
                          : (spotOptions.find((s) => s.id === spotId)?.label ??
                            offer.departure)
                      ),
                  },
                  {
                    key: 'roundTrip',
                    label: t.booking.messagePresets.roundTrip,
                    build: () =>
                      t.booking.messagePresets.roundTripBody(
                        offer.author.firstName,
                        offer.destination,
                        seatsRequested
                      ),
                  },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => setCustomMessage(preset.build())}
                  className="h-7 rounded-full border border-border bg-surface px-2.5 text-xs font-medium text-ink-soft transition-[transform,border-color,color] duration-150 hover:border-brand/50 hover:text-ink active:scale-[0.96]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <textarea
              id="booking-message"
              rows={4}
              maxLength={MAX_MSG_LENGTH}
              value={messageText}
              onChange={(e) => {
                setCustomMessage(e.target.value);
              }}
              className="w-full rounded-[var(--radius-control)] border border-border bg-surface p-3 text-sm text-ink"
            />
          </div>

          {/* Transparent Cancellation Policy Before Commitment */}
          <div className="flex items-start gap-3 rounded-[var(--radius-control)] border border-border bg-surface-muted p-4 text-sm text-ink-soft">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-ink"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <p>{t.booking.cancellationRuleNote}</p>
          </div>

          {/* Single Primary Submit CTA aligned left directly below form */}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              variant="primary"
              size="touch"
              loading={submitting}
            >
              {t.booking.submitButton}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.push(`/trajets/${offer.id}`)}
            >
              {t.common.cancel}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
