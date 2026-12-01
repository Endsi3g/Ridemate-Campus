'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  MessageSquare,
  Minus,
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
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type TabKey = 'upcoming' | 'pending' | 'past';

export function MyOffersView() {
  const router = useRouter();
  const { t, locale } = useThemeLocale();
  const { currentUser, sessionReady, myOffers, bookings, refreshAll } =
    useRideMateStore();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [activeTab, setActiveTab] = useState<TabKey>('upcoming');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RideOffer | null>(null);
  const [completeTarget, setCompleteTarget] = useState<RideOffer | null>(null);
  const [declineTarget, setDeclineTarget] = useState<SeatBooking | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const upcomingOffers = useMemo(
    () => myOffers.filter((o) => o.status === 'open' || o.status === 'full'),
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
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-10 sm:px-6">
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

  const runAction = async (id: number, fn: () => Promise<void>) => {
    setBusyId(id);
    setActionError(null);
    try {
      await fn();
      await refreshAll();
    } catch (err) {
      const apiErr = err as ApiError;
      setActionError(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
      {/* Header with ONE primary CTA */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
            {t.myOffers.heading}
          </h1>
          <p className="text-base text-ink-soft">{t.myOffers.subheading}</p>
        </div>

        <Button
          variant="primary"
          size="touch"
          onClick={() => router.push('/publish')}
        >
          <PlusCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          {t.myOffers.publishCta}
        </Button>
      </div>

      {/* Compact Driver Stats Strip (space & border, no nested cards) */}
      <dl className="mt-8 grid grid-cols-2 gap-6 border-y border-border py-6 sm:grid-cols-4">
        <div>
          <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.myOffers.statsActive}
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
            {driverStats.open}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.myOffers.statsPending}
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-brand">
            {driverStats.pending}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.myOffers.statsCompleted}
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
            {driverStats.completed}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
            {t.myOffers.statsAcceptance}
          </dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
            {driverStats.acceptance}
          </dd>
        </div>
      </dl>

      {actionError && (
        <div className="mt-6">
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={actionError}
          />
        </div>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={t.myOffers.heading}
        className="mt-8 flex flex-wrap gap-2 border-b border-border pb-3"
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
            { id: 'past', label: t.myOffers.tabPast, count: pastOffers.length },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border px-4 text-sm font-medium transition-colors duration-150',
                selected
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border bg-surface text-ink-soft hover:text-ink'
              )}
            >
              <span>{tab.label}</span>
              <span className="rounded-full bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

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
          ) : (
            <ul className="space-y-4">
              {upcomingOffers.map((offer) => {
                const isBusy = busyId === offer.id;
                const pendingCount = bookings.filter(
                  (b) => b.offerId === offer.id && b.status === 'pending'
                ).length;

                return (
                  <li
                    key={offer.id}
                    className="rounded-[var(--radius-container)] border border-border bg-surface p-6"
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
                          {pendingCount > 0 && (
                            <Badge variant="brand">
                              {t.myOffers.pendingBadge(pendingCount)}
                            </Badge>
                          )}
                        </div>
                        <h2 className="pt-1 font-sans text-lg font-semibold text-ink">
                          <Link
                            href={`/offers/${offer.id}`}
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

                      {/* Inline Seat Stepper right beside the ride (Fitts's Law) */}
                      <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-border bg-bg p-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isBusy || offer.seats <= 0}
                          aria-label={t.myOffers.seatsAdjustMinusAria}
                          onClick={() =>
                            void runAction(offer.id, async () => {
                              await api.adjustOfferSeats(offer.id, -1);
                            })
                          }
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <span className="min-w-[84px] text-center font-mono text-sm font-semibold tabular-nums text-ink">
                          {t.offers.seatsLabel(offer.seats)}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isBusy || offer.seats >= 6}
                          aria-label={t.myOffers.seatsAdjustPlusAria}
                          onClick={() =>
                            void runAction(offer.id, async () => {
                              await api.adjustOfferSeats(offer.id, 1);
                            })
                          }
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="compact"
                          loading={isBusy}
                          onClick={() =>
                            void runAction(offer.id, async () => {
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
                          loading={isBusy}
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
                        disabled={isBusy}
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

      {/* Tab Panel: Pending Requests (Priority Action Queue) */}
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
                const isBusy = busyId === booking.id;
                return (
                  <li
                    key={booking.id}
                    className="rounded-[var(--radius-container)] border border-border bg-surface p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="brand">
                            {t.booking.seatsRequestedLabel(
                              booking.seatsRequested
                            )}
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
                          loading={isBusy}
                          onClick={() =>
                            void runAction(booking.id, async () => {
                              await api.transitionBooking(booking.id, 'accept');
                              track('booking_accepted', {
                                bookingId: booking.id,
                              });
                              pushToast({
                                message: t.booking.systemEvents.booking_accepted(
                                  booking.seatsRequested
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
                          disabled={isBusy}
                          onClick={() => setDeclineTarget(booking)}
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

      {/* Tab Panel: Past Rides (1-Click Republish) */}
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
              {pastOffers.map((offer) => {
                const isBusy = busyId === offer.id;
                return (
                  <li
                    key={offer.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-container)] border border-border bg-surface p-6"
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
                        loading={isBusy}
                        onClick={() =>
                          void runAction(offer.id, async () => {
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
                );
              })}
            </ul>
          )}
        </div>
      )}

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
        loading={Boolean(completeTarget && busyId === completeTarget.id)}
        onConfirm={async () => {
          if (!completeTarget) return;
          const id = completeTarget.id;
          await runAction(id, async () => {
            await api.markOfferCompleted(id);
            track('ride_completed', { offerId: id });
            pushToast({
              message: t.booking.systemEvents.ride_completed(),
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
        loading={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          await runAction(id, async () => {
            await api.deleteOffer(id);
          });
          setDeleteTarget(null);
        }}
      />

      {/* Decline Booking Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(declineTarget)}
        onOpenChange={(open) => !open && setDeclineTarget(null)}
        title={t.booking.declineConfirmTitle}
        description={
          declineTarget
            ? t.booking.declineConfirmBody(declineTarget.passenger.firstName)
            : ''
        }
        confirmLabel={t.booking.declineConfirmAction}
        cancelLabel={t.common.cancel}
        loading={Boolean(declineTarget && busyId === declineTarget.id)}
        onConfirm={async () => {
          if (!declineTarget) return;
          const id = declineTarget.id;
          await runAction(id, async () => {
            await api.transitionBooking(id, 'decline');
            track('booking_declined', { bookingId: id });
          });
          setDeclineTarget(null);
        }}
      />
    </div>
  );
}
