'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Leaf,
  Route,
  Star,
  UserCheck,
} from 'lucide-react';
import type { RideOffer, SeatBooking, UserProfile } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  computeCo2SavedKg,
  estimateOfferDistanceKm,
} from '@/lib/ridemate-rules';
import { cn } from '@/lib/utils';

type TagKey = 'punctual' | 'respectful' | 'clear_comms';
const REVIEW_TAGS: TagKey[] = ['punctual', 'respectful', 'clear_comms'];

interface PassengerFeedbackDraft {
  rating: number;
  tags: TagKey[];
  comment: string;
  addAsRegular: boolean;
}

/**
 * 3-step zero-price Ride Closure modal built on official shadcn/ui Dialog.
 */
export function DriverRideClosureModal({
  open,
  onOpenChange,
  offer,
  acceptedBookings,
  onFinished,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  offer: RideOffer;
  driver: UserProfile;
  acceptedBookings: SeatBooking[];
  onFinished: () => Promise<void> | void;
}) {
  const { t } = useThemeLocale();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [onboardIds, setOnboardIds] = useState<number[]>(() =>
    acceptedBookings
      .filter((b) => b.boardingStatus !== 'no_show')
      .map((b) => b.id)
  );
  const [feedbackByBooking, setFeedbackByBooking] = useState<
    Record<number, PassengerFeedbackDraft>
  >(() => {
    const init: Record<number, PassengerFeedbackDraft> = {};
    for (const b of acceptedBookings) {
      init[b.id] = {
        rating: 5,
        tags: ['punctual'],
        comment: '',
        addAsRegular: false,
      };
    }
    return init;
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hoverRatingByBooking, setHoverRatingByBooking] = useState<
    Record<number, number>
  >({});

  const onboardBookings = useMemo(
    () => acceptedBookings.filter((b) => onboardIds.includes(b.id)),
    [acceptedBookings, onboardIds]
  );

  const onboardSeatsCount = useMemo(
    () => onboardBookings.reduce((sum, b) => sum + b.seatsRequested, 0),
    [onboardBookings]
  );

  const distanceKm = offer.estimatedKm ?? estimateOfferDistanceKm(offer);
  const co2SavedKg = computeCo2SavedKg(distanceKm, onboardSeatsCount);

  const toggleOnboard = (bookingId: number) => {
    setOnboardIds((prev) =>
      prev.includes(bookingId)
        ? prev.filter((id) => id !== bookingId)
        : [...prev, bookingId]
    );
  };

  const updateFeedback = (
    bookingId: number,
    patch: Partial<PassengerFeedbackDraft>
  ) => {
    setFeedbackByBooking((prev) => {
      const current = prev[bookingId] ?? {
        rating: 5,
        tags: [],
        comment: '',
        addAsRegular: false,
      };
      return { ...prev, [bookingId]: { ...current, ...patch } };
    });
  };

  const toggleTag = (bookingId: number, tag: TagKey) => {
    const current = feedbackByBooking[bookingId]?.tags ?? [];
    const next = current.includes(tag)
      ? current.filter((x) => x !== tag)
      : [...current, tag];
    updateFeedback(bookingId, { tags: next });
  };

  const handleCompleteRide = async (skipReviews: boolean) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.updateTripPhase({
        offerId: offer.id,
        nextPhase: 'completed',
        onboardBookingIds: onboardIds,
      });
      track('ride_completed', {
        offerId: offer.id,
        onboardSeats: onboardSeatsCount,
      });

      if (!skipReviews && onboardBookings.length > 0) {
        for (const b of onboardBookings) {
          const fb = feedbackByBooking[b.id];
          if (!fb) continue;
          await api
            .submitPassengerReview({
              bookingId: b.id,
              rating: fb.rating,
              tags: fb.tags,
              comment: fb.comment,
            })
            .then(() =>
              track('driver_passenger_reviewed', {
                bookingId: b.id,
                rating: fb.rating,
              })
            )
            .catch(() => {
              // Non-blocking if already reviewed
            });
          if (fb.addAsRegular) {
            await api
              .upsertRegularRider({
                passengerId: b.passengerId,
                autoAccept: false,
              })
              .catch(() => {
                // Non-blocking
              });
          }
        }
      }

      pushToast({ message: t.driver.closure.doneToast, variant: 'success' });
      onOpenChange(false);
      await onFinished();
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto border border-border bg-surface p-6 text-ink shadow-[var(--shadow-elevated)]">
        <DialogHeader>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.05em] text-brand">
            {t.driver.closure.stepOf(step, 3)}
          </p>
          <DialogTitle className="font-display text-2xl font-bold text-ink">
            {t.driver.closure.title}
          </DialogTitle>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-muted">
            <motion.div
              className="h-full rounded-full bg-brand"
              initial={false}
              animate={{ width: `${(step / 3) * 100}%` }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
            />
          </div>
        </DialogHeader>

        {errorMsg && (
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={errorMsg}
          />
        )}

        <AnimatePresence mode="wait" initial={false}>
          {/* STEP 1 — Confirm Presence */}
          {step === 1 && (
            <motion.div
              key="closure-step-1"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-4"
            >
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-ink">
                  {t.driver.closure.step1Title}
                </h3>
                <p className="text-sm text-ink-soft">
                  {t.driver.closure.step1Body}
                </p>
              </div>

              {acceptedBookings.length === 0 ? (
                <p className="rounded-[var(--radius-control)] bg-surface-muted p-4 text-sm text-ink-soft">
                  {t.driver.commandCenter.manifestEmpty}
                </p>
              ) : (
                <ul className="space-y-2">
                  {acceptedBookings.map((b) => {
                    const checked = onboardIds.includes(b.id);
                    return (
                      <li key={b.id}>
                        <button
                          type="button"
                          aria-pressed={checked}
                          onClick={() => toggleOnboard(b.id)}
                          className={cn(
                            'flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-left transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.98]',
                            checked
                              ? 'border-brand bg-brand/10 text-ink'
                              : 'border-border bg-surface text-ink-soft'
                          )}
                        >
                          <div>
                            <p className="text-sm font-semibold text-ink">
                              {b.passenger.firstName}
                            </p>
                            <p className="text-xs text-ink-soft">
                              {t.driver.incomingSheet.seatsLabel(
                                b.seatsRequested
                              )}{' '}
                              · {b.meetingSpotLabel}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'flex h-6 w-6 items-center justify-center rounded-full border transition-colors duration-150',
                              checked
                                ? 'border-brand bg-brand text-brand-fg'
                                : 'border-border bg-surface'
                            )}
                          >
                            {checked && (
                              <motion.span
                                initial={{ scale: 0.6 }}
                                animate={{ scale: 1 }}
                                transition={{ type: 'spring', stiffness: 540, damping: 24 }}
                                className="inline-flex"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              </motion.span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <Button
                variant="primary"
                size="touch"
                className="min-h-[52px] w-full"
                onClick={() => setStep(2)}
              >
                {t.publish.nextButton}
              </Button>
            </motion.div>
          )}

          {/* STEP 2 — Impact Summary (0 $) */}
          {step === 2 && (
            <motion.div
              key="closure-step-2"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-5"
            >
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-ink">
                {t.driver.closure.step2Title}
              </h3>
              <p className="text-sm text-ink-soft">
                {t.driver.closure.step2Body}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-4 rounded-[var(--radius-control)] border border-border bg-surface-muted/60 p-4">
              <div>
                <dt className="text-xs text-ink-soft">
                  {t.driver.closure.onboardCountLabel}
                </dt>
                <dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
                  {onboardSeatsCount}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-xs text-ink-soft">
                  <Route className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  {t.driver.closure.distanceSharedLabel}
                </dt>
                <dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
                  {distanceKm} {t.common.kmUnit}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-xs text-ink-soft">
                  <Leaf className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  {t.driver.closure.co2SavedLabel}
                </dt>
                <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-success">
                  {co2SavedKg} kg
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {onboardBookings.length > 0 ? (
                <Button
                  variant="primary"
                  size="touch"
                  className="min-h-[52px] flex-1"
                  onClick={() => setStep(3)}
                >
                  {t.publish.nextButton}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="touch"
                  className="min-h-[52px] flex-1"
                  loading={submitting}
                  onClick={() => void handleCompleteRide(true)}
                >
                  {t.driver.closure.finishCta}
                </Button>
              )}
              <Button variant="outline" size="touch" onClick={() => setStep(1)}>
                {t.common.back}
              </Button>
            </div>
          </motion.div>
        )}

        {/* STEP 3 — Quick 1-Tap Passenger Ratings & Regulars */}
        {step === 3 && (
          <motion.div
            key="closure-step-3"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="space-y-5"
          >
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-ink">
                {t.driver.closure.step3Title}
              </h3>
              <p className="text-sm text-ink-soft">
                {t.driver.closure.step3Body}
              </p>
            </div>

            <div className="space-y-5">
              {onboardBookings.map((b) => {
                const fb = feedbackByBooking[b.id] ?? {
                  rating: 5,
                  tags: [],
                  comment: '',
                  addAsRegular: false,
                };
                const hoveredStar = hoverRatingByBooking[b.id] ?? 0;
                return (
                  <div
                    key={b.id}
                    className="space-y-3 border-b border-border pb-4 last:border-b-0"
                  >
                    <p className="text-sm font-semibold text-ink">
                      {t.driver.closure.ratePassengerTitle(
                        b.passenger.firstName
                      )}
                    </p>

                    <div
                      className="flex items-center gap-1"
                      onMouseLeave={() =>
                        setHoverRatingByBooking((prev) => ({
                          ...prev,
                          [b.id]: 0,
                        }))
                      }
                    >
                      {[1, 2, 3, 4, 5].map((star) => {
                        const activeStar = star <= (hoveredStar || fb.rating);
                        return (
                          <Tooltip key={star} content={`${star} / 5`}>
                            <motion.button
                              type="button"
                              aria-label={`${star} / 5`}
                              aria-pressed={fb.rating === star}
                              whileTap={{ scale: 0.88 }}
                              onMouseEnter={() =>
                                setHoverRatingByBooking((prev) => ({
                                  ...prev,
                                  [b.id]: star,
                                }))
                              }
                              onClick={() => updateFeedback(b.id, { rating: star })}
                              className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] transition-colors duration-150 hover:bg-surface-muted"
                            >
                              <motion.span
                                animate={{ scale: activeStar ? 1.1 : 1 }}
                                transition={{
                                  type: 'spring',
                                  stiffness: 500,
                                  damping: 22,
                                }}
                                className="inline-flex"
                              >
                                <Star
                                  className={cn(
                                    'h-6 w-6 transition-colors duration-150',
                                    activeStar ? 'text-brand' : 'text-ink-soft/40'
                                  )}
                                  fill={activeStar ? 'currentColor' : 'none'}
                                  aria-hidden="true"
                                />
                              </motion.span>
                            </motion.button>
                          </Tooltip>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {REVIEW_TAGS.map((tag) => {
                        const selected = fb.tags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleTag(b.id, tag)}
                            className={cn(
                              'min-h-[40px] rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96]',
                              selected
                                ? 'border-brand bg-brand/10 text-brand'
                                : 'border-border bg-surface text-ink-soft hover:text-ink'
                            )}
                          >
                            {t.driver.closure.tags[tag]}
                          </button>
                        );
                      })}
                    </div>

                    <Input
                      type="text"
                      maxLength={240}
                      value={fb.comment}
                      onChange={(e) =>
                        updateFeedback(b.id, { comment: e.target.value })
                      }
                      placeholder={t.driver.closure.commentPlaceholder}
                      aria-label={t.driver.closure.commentPlaceholder}
                      className="h-11 rounded-[var(--radius-control)] border-border bg-surface"
                    />

                    <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 text-sm text-ink">
                      <span className="flex items-center gap-2">
                        <UserCheck className="h-4 w-4 text-brand" aria-hidden="true" />
                        <span>
                          {t.driver.closure.addRegularToggle(
                            b.passenger.firstName
                          )}
                        </span>
                      </span>
                      <Switch
                        checked={fb.addAsRegular}
                        onCheckedChange={(checked) =>
                          updateFeedback(b.id, { addAsRegular: checked })
                        }
                      />
                    </label>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2 pt-2">
              <Button
                variant="primary"
                size="touch"
                className="min-h-[52px] w-full"
                loading={submitting}
                onClick={() => void handleCompleteRide(false)}
              >
                {t.driver.closure.finishCta}
              </Button>
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="compact"
                  disabled={submitting}
                  onClick={() => setStep(2)}
                >
                  {t.common.back}
                </Button>
                <Button
                  variant="ghost"
                  size="compact"
                  disabled={submitting}
                  onClick={() => void handleCompleteRide(true)}
                >
                  {t.driver.closure.skipReviewsCta}
                </Button>
              </div>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
