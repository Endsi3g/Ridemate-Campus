'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  Ban,
  Calendar,
  Car,
  Clock,
  Flag,
  Lock,
  MessageSquare,
  ShieldCheck,
  Snowflake,
  Star,
} from 'lucide-react';
import type { DriverTrackRecord } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function DriverProfileView({ driverId }: { driverId: number }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useThemeLocale();
  const { currentUser, publicOffers, bookings, blockedUsers, refreshAll } =
    useRideMateStore();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const profileKey = `${driverId}-${locale}`;
  const [loadedProfile, setLoadedProfile] = useState<{
    key: string;
    data: DriverTrackRecord | null;
    error: string | null;
  } | null>(null);
  const profile =
    loadedProfile?.key === profileKey ? loadedProfile.data : null;
  const loadError =
    loadedProfile?.key === profileKey ? loadedProfile.error : null;
  const loading = loadedProfile?.key !== profileKey;

  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [unblockBusy, setUnblockBusy] = useState(false);
  const blockedRecord = useMemo(
    () => blockedUsers.find((b) => b.id === driverId) ?? null,
    [blockedUsers, driverId]
  );
  const reviewFormRef = useRef<HTMLFormElement>(null);
  const scrolledBookingRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api
      .getDriverProfile(driverId, locale)
      .then((res) => {
        if (!cancelled) {
          setLoadedProfile({ key: profileKey, data: res, error: null });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const apiErr = err as ApiError;
        setLoadedProfile({
          key: profileKey,
          data: null,
          error: apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [driverId, locale, profileKey, api, t.errors.offlineAction, t.errors.networkAction]);

  // Always show ALL unfiltered upcoming rides for this driver
  const upcomingRides = useMemo(
    () =>
      publicOffers.filter(
        (o) => o.authorId === driverId && o.status === 'open'
      ),
    [publicOffers, driverId]
  );

  // Check if currentUser has an unreviewed completed booking with this driver
  const requestedBookingId = Number(searchParams.get('bookingId') ?? '0') || null;
  const eligibleBooking = useMemo(() => {
    if (!currentUser || currentUser.id === driverId) return null;
    return (
      bookings.find(
        (b) =>
          b.driverId === driverId &&
          b.passengerId === currentUser.id &&
          b.status === 'completed' &&
          !b.reviewedByPassenger &&
          (!requestedBookingId || b.id === requestedBookingId)
      ) ?? null
    );
  }, [bookings, currentUser, driverId, requestedBookingId]);

  useEffect(() => {
    if (
      !requestedBookingId ||
      !eligibleBooking ||
      eligibleBooking.id !== requestedBookingId ||
      scrolledBookingRef.current === eligibleBooking.id
    ) {
      return;
    }
    scrolledBookingRef.current = eligibleBooking.id;
    const raf = window.requestAnimationFrame(() => {
      reviewFormRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [requestedBookingId, eligibleBooking]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eligibleBooking || !comment.trim()) return;
    setSubmitting(true);
    setReviewError(null);
    try {
      await api.submitDriverReview({
        driverId,
        bookingId: eligibleBooking.id,
        rating,
        comment,
      });
      setComment('');
      const refreshed = await api.getDriverProfile(driverId, locale);
      setLoadedProfile({ key: profileKey, data: refreshed, error: null });
      await refreshAll();
      track('review_published', { driverId, rating });
      pushToast({
        message: t.driverProfile.reviewSubmittedToast,
        variant: 'success',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      setReviewError(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStarKeyDown = (e: React.KeyboardEvent, value: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      setRating(Math.min(5, value + 1));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      setRating(Math.max(1, value - 1));
    }
  };

  const handlePublishReply = async (reviewId: string) => {
    const clean = replyText.trim();
    if (clean.length < 2) return;
    setReplyBusy(true);
    try {
      await api.replyToDriverReview({ reviewId, reply: clean });
      track('driver_review_replied', { driverId, reviewId });
      const refreshed = await api.getDriverProfile(driverId, locale);
      setLoadedProfile({ key: profileKey, data: refreshed, error: null });
      setReplyOpenId(null);
      setReplyText('');
      pushToast({
        message: t.driver.reputation.replySavedToast,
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
      setReplyBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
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
          onRetry={() => setLoadedProfile(null)}
        />
      </div>
    );
  }

  if (!profile) {
    if (blockedRecord) {
      return (
        <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
          <EmptyState
            variant="not-found"
            icon={<Ban className="h-6 w-6 text-danger" aria-hidden="true" />}
            title={t.driverProfile.blockedTitle}
            body={t.driverProfile.blockedBody}
            actionLabel={
              unblockBusy ? t.common.loading : t.driverProfile.unblockAction
            }
            onAction={() => {
              if (unblockBusy) return;
              setUnblockBusy(true);
              void (async () => {
                try {
                  await api.unblockUser(driverId);
                  await refreshAll();
                  const fresh = await api.getDriverProfile(driverId, locale);
                  setLoadedProfile({ key: profileKey, data: fresh, error: null });
                  pushToast({
                    message: t.messages.unblockToast(blockedRecord.firstName),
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
                  setUnblockBusy(false);
                }
              })();
            }}
            secondaryActionLabel={t.driverProfile.backToRides}
            onSecondaryAction={() => router.push('/trajets')}
          />
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="not-found"
          code="404"
          title={t.driverProfile.notFoundTitle}
          body={t.driverProfile.notFoundBody}
          actionLabel={t.driverProfile.backToRides}
          onAction={() => router.push('/trajets')}
        />
      </div>
    );
  }

  const isSelf = currentUser?.id === profile.driverId;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <button
        type="button"
        onClick={() => router.back()}
        className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t.driverProfile.backButton}
      </button>

      {/* Public Driver Cover Banner + Header Card */}
      <header className="mt-4 overflow-hidden rounded-[var(--radius-container)] border border-border bg-surface">
        <div className="relative h-28 w-full bg-gradient-to-br from-brand/15 via-surface-muted to-brand/5 sm:h-40">
          {profile.bannerUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.bannerUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="px-5 pb-6 pt-0 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
              <div className="relative -mt-10 w-fit shrink-0 sm:-mt-12">
                <Avatar className="size-20 border-4 border-surface bg-surface shadow-[var(--shadow-elevated)] sm:size-24">
                  {profile.avatarUrl && (
                    <AvatarImage src={profile.avatarUrl} alt={profile.firstName} />
                  )}
                  <AvatarFallback className="bg-surface-muted font-display text-2xl font-bold text-ink">
                    {profile.firstName.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </div>

              <div className="min-w-0 space-y-1 sm:pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
                    {profile.firstName}
                  </h1>
                  {profile.emailVerified && (
                    <Badge variant="success">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.driverProfile.verifiedLabel}
                    </Badge>
                  )}
                  {profile.isNewDriver && (
                    <Badge variant="neutral">{t.driverProfile.newDriverBadge}</Badge>
                  )}
                </div>
                <p className="text-sm text-ink-soft sm:text-base">
                  {profile.schoolName} ·{' '}
                  {t.driverProfile.memberSince(
                    /^\d{4}-\d{2}-\d{2}/.test(profile.memberSince)
                      ? new Intl.DateTimeFormat(
                          locale === 'fr' ? 'fr-CA' : 'en-CA',
                          {
                            month: 'long',
                            year: 'numeric',
                            timeZone: 'America/Toronto',
                          }
                        ).format(new Date(profile.memberSince))
                      : profile.memberSince
                  )}
                </p>
                {profile.vehicleSummary && (
                  <p className="inline-flex items-center gap-1.5 text-sm text-ink-soft">
                    <Car className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {profile.vehicleSummary}
                  </p>
                )}
              </div>
            </div>

            {!isSelf && currentUser && (
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/report?type=offer&targetId=${upcomingRides[0]?.id ?? profile.driverId}&authorId=${profile.driverId}&authorName=${encodeURIComponent(profile.firstName)}&next=${encodeURIComponent(`/drivers/${profile.driverId}`)}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-control)] border border-border px-3 text-sm font-medium text-ink-soft hover:bg-surface-muted hover:text-ink"
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  {t.driverProfile.reportDriver}
                </Link>
                <Button
                  variant="destructiveOutline"
                  size="compact"
                  onClick={() => setBlockOpen(true)}
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  {t.driverProfile.blockDriver}
                </Button>
              </div>
            )}
          </div>

          {profile.badges && profile.badges.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {profile.badges.map((badgeKey) => (
                <Badge
                  key={badgeKey}
                  variant={badgeKey === 'winter_ready' ? 'brand' : 'neutral'}
                >
                  {badgeKey === 'verified_campus' && (
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {badgeKey === 'winter_ready' && (
                    <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {badgeKey === 'experienced_10' && (
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {badgeKey === 'fast_responder' && (
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {t.driver.reputation.badges[badgeKey]}
                </Badge>
              ))}
            </div>
          )}

          {profile.bio && (
            <p className="mt-4 max-w-[65ch] text-base leading-relaxed text-ink">
              {profile.bio}
            </p>
          )}
        </div>
      </header>

      {/* Honest Metrics Row */}
      <dl className="mt-8 grid grid-cols-2 gap-6 border-y border-border py-6 sm:grid-cols-5">
        <div>
          <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.driverProfile.statRating}
          </dt>
          <dd className="mt-1 flex items-center gap-1 font-mono text-2xl font-semibold tabular-nums text-ink">
            {profile.rating != null ? (
              <>
                <Star
                  className="h-5 w-5 text-brand"
                  fill="currentColor"
                  aria-hidden="true"
                />
                {profile.rating.toFixed(1)}
              </>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.driverProfile.statRides}
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
            {profile.completedRides}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.driver.reputation.acceptanceStat}
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
            {profile.acceptanceRatePercent != null
              ? `${profile.acceptanceRatePercent} %`
              : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.driverProfile.statPunctuality}
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
            {profile.punctualityPercent != null
              ? `${profile.punctualityPercent} %`
              : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.driverProfile.statResponse}
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
            {profile.avgResponseMinutes != null
              ? `~${profile.avgResponseMinutes} ${t.common.minutesUnit}`
              : '—'}
          </dd>
        </div>
      </dl>

      {/* Upcoming Departures */}
      <section className="mt-10 space-y-4">
        <h2 className="font-display text-2xl font-semibold text-ink">
          {t.driverProfile.upcomingTitle}
        </h2>
        {upcomingRides.length === 0 ? (
          <p className="text-sm text-ink-soft">
            {t.driverProfile.upcomingEmpty}
          </p>
        ) : (
          <ul className="space-y-3">
            {upcomingRides.map((offer, idx) => (
              <motion.li
                key={offer.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.16,
                  delay: Math.min(idx * 0.03, 0.12),
                  ease: 'easeOut',
                }}
              >
                <Link
                  href={`/trajets/${offer.id}`}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-container)] border border-border bg-surface p-5 transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/50 hover:shadow-[var(--shadow-elevated)]"
                >
                  <div>
                    <p className="font-semibold text-ink">
                      {offer.departure} → {offer.destination}
                    </p>
                    <p className="mt-1 flex items-center gap-3 font-mono text-xs tabular-nums text-ink-soft">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatRideDate(offer.departureTime, locale)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatRideTime24(offer.departureTime, locale)}
                      </span>
                    </p>
                  </div>
                  <Badge variant="success">
                    {t.offers.seatsLabel(offer.seats)}
                  </Badge>
                </Link>
              </motion.li>
            ))}
          </ul>
        )}
      </section>

      {/* Past Completed Rides */}
      {profile.pastRides.length > 0 && (
        <section className="mt-10 space-y-4 border-t border-border pt-10">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t.driverProfile.pastRidesTitle}
          </h2>
          <ul className="divide-y divide-border rounded-[var(--radius-container)] border border-border bg-surface">
            {profile.pastRides.map((ride) => (
              <li
                key={ride.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    {ride.departure} → {ride.destination}
                  </p>
                  <p className="font-mono text-xs text-ink-soft">
                    {ride.dateLabel} · {ride.vehicleModel}
                  </p>
                </div>
                <Badge variant="neutral">
                  {t.offers.seatsLabel(ride.seatsShared)}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Verified Reviews Section */}
      <section className="mt-12 space-y-6 border-t border-border pt-10">
        <h2 className="font-display text-2xl font-semibold text-ink">
          {t.driverProfile.reviewsTitle(profile.reviewCount)}
        </h2>

        {/* Gated Verified Review Composer */}
        {eligibleBooking ? (
          <form
            ref={reviewFormRef}
            onSubmit={handleReviewSubmit}
            className={cn(
              'max-w-[720px] scroll-mt-20 space-y-4 rounded-[var(--radius-container)] border bg-surface p-6 transition-colors duration-150',
              requestedBookingId === eligibleBooking.id
                ? 'border-brand/50'
                : 'border-border'
            )}
          >
            <h3 className="font-display text-lg font-semibold text-ink">
              {t.driverProfile.leaveReviewTitle}
            </h3>

            {reviewError && (
              <ErrorBanner
                whatHappened={t.errors.whatHappenedDefault}
                whatToDo={reviewError}
              />
            )}

            <div className="space-y-2">
              <span className="block text-sm font-medium text-ink">
                {t.driverProfile.reviewRatingLabel}
              </span>
              <div
                role="radiogroup"
                aria-label={t.driverProfile.reviewRatingLabel}
                className="flex items-center gap-1"
              >
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const active = starVal <= (hoverRating || rating);
                  return (
                    <Tooltip key={starVal} content={`${starVal} / 5`}>
                      <button
                        type="button"
                        role="radio"
                        tabIndex={rating === starVal ? 0 : -1}
                        aria-checked={rating === starVal}
                        aria-label={`${starVal} / 5`}
                        onClick={() => setRating(starVal)}
                        onMouseEnter={() => setHoverRating(starVal)}
                        onMouseLeave={() => setHoverRating(0)}
                        onKeyDown={(e) => handleStarKeyDown(e, starVal)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] transition-colors duration-150 hover:bg-surface-muted active:scale-90"
                      >
                        <motion.span
                          animate={{ scale: active ? 1.1 : 1 }}
                          whileTap={{ scale: 0.88 }}
                          transition={{
                            type: 'spring',
                            stiffness: 520,
                            damping: 24,
                          }}
                          className="inline-flex"
                        >
                          <Star
                            className={cn(
                              'h-6 w-6',
                              active ? 'text-brand' : 'text-border'
                            )}
                            fill={active ? 'currentColor' : 'none'}
                            aria-hidden="true"
                          />
                        </motion.span>
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="driver-review-comment"
                className="block text-sm font-medium text-ink"
              >
                {t.driverProfile.reviewCommentLabel}
              </label>
              <textarea
                id="driver-review-comment"
                rows={3}
                maxLength={500}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={t.driverProfile.reviewCommentPlaceholder}
                className="w-full rounded-[var(--radius-control)] border border-border bg-bg p-3 text-sm text-ink"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={!comment.trim()}
            >
              {t.driverProfile.reviewSubmitButton}
            </Button>
          </form>
        ) : (
          !isSelf && (
            <div className="flex items-start gap-3 rounded-[var(--radius-control)] border border-border bg-surface-muted p-4 text-sm text-ink-soft">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{t.driverProfile.reviewLockedNote}</p>
            </div>
          )
        )}

        {/* Reviews List or Honest Empty State */}
        {profile.reviews.length === 0 ? (
          <EmptyState
            variant="first-run"
            title={t.driverProfile.newDriverEmptyTitle}
            body={t.driverProfile.newDriverEmptyBody}
          />
        ) : (
          <ul className="space-y-4">
            {profile.reviews.map((rev, idx) => (
              <motion.li
                key={rev.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.16,
                  delay: Math.min(idx * 0.03, 0.12),
                  ease: 'easeOut',
                }}
                className="rounded-[var(--radius-container)] border border-border bg-surface p-5 transition-[border-color,box-shadow] duration-150 hover:border-brand/40"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink">{rev.reviewerName}</p>
                    <p className="text-xs text-ink-soft">
                      {rev.reviewerSchool} · {rev.corridor}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs text-ink-soft">
                    <span className="inline-flex items-center gap-1 font-semibold text-ink">
                      <Star
                        className="h-3.5 w-3.5 text-brand"
                        fill="currentColor"
                        aria-hidden="true"
                      />
                      {rev.rating}.0
                    </span>
                    <span>· {formatRideDate(rev.createdAt, locale)}</span>
                  </div>
                </div>
                <p className="mt-3 max-w-[65ch] text-sm leading-relaxed text-ink">
                  {rev.comment}
                </p>

                {rev.driverReply ? (
                  <div className="mt-3 border-l-2 border-brand pl-3 text-sm">
                    <p className="text-xs font-semibold text-ink-soft">
                      {t.driver.reputation.replyHeading}
                    </p>
                    <p className="mt-0.5 text-ink">{rev.driverReply}</p>
                  </div>
                ) : (
                  isSelf && (
                    <div className="mt-3 border-t border-border pt-3">
                      {replyOpenId === rev.id ? (
                        <div className="space-y-2">
                          <label
                            htmlFor={`reply-${rev.id}`}
                            className="block text-xs font-medium text-ink-soft"
                          >
                            {t.driver.reputation.replyLabel}
                          </label>
                          <textarea
                            id={`reply-${rev.id}`}
                            rows={2}
                            maxLength={400}
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder={t.driver.reputation.replyPlaceholder}
                            className="w-full rounded-[var(--radius-control)] border border-border bg-bg p-2.5 text-sm text-ink"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              variant="outline"
                              size="compact"
                              loading={replyBusy}
                              disabled={replyText.trim().length < 2}
                              onClick={() => void handlePublishReply(rev.id)}
                            >
                              {t.driver.reputation.replySubmit}
                            </Button>
                            <Button
                              variant="ghost"
                              size="compact"
                              onClick={() => {
                                setReplyOpenId(null);
                                setReplyText('');
                              }}
                            >
                              {t.common.cancel}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          size="compact"
                          onClick={() => {
                            setReplyOpenId(rev.id);
                            setReplyText('');
                          }}
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          {t.driver.reputation.replyButton}
                        </Button>
                      )}
                    </div>
                  )
                )}
              </motion.li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        title={t.offers.blockConfirmTitle(profile.firstName)}
        description={t.offers.blockConfirmBody(profile.firstName)}
        confirmLabel={t.offers.blockConfirmAction}
        cancelLabel={t.common.cancel}
        loading={blockBusy}
        onConfirm={async () => {
          setBlockBusy(true);
          try {
            await api.blockUser(profile.driverId);
            await refreshAll();
            setBlockOpen(false);
            router.push('/trajets');
          } finally {
            setBlockBusy(false);
          }
        }}
      />
    </div>
  );
}
