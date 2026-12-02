'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  Star,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { DemoPersonaId, SeatBooking } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { classifyCancellationTiming } from '@/lib/ridemate-rules';

const DRIVER_ID_TO_PERSONA: Record<number, DemoPersonaId> = {
  101: 'alex',
  102: 'camille',
  106: 'nadia',
};

export function BookingStatusCard({
  booking,
  departureTime,
  peerName,
  onUpdated,
}: {
  booking: SeatBooking;
  departureTime: string;
  peerName: string;
  onUpdated?: () => Promise<void> | void;
}) {
  const { t } = useThemeLocale();
  const { currentUser, mockMode, switchDemoPersona, refreshAll } =
    useRideMateStore();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);

  if (!currentUser) return null;

  const isDriver = currentUser.id === booking.driverId;
  const isPassenger = currentUser.id === booking.passengerId;
  const cancellationKind = classifyCancellationTiming(departureTime);
  const switchablePersona =
    mockMode && isPassenger && booking.status === 'pending'
      ? DRIVER_ID_TO_PERSONA[booking.driverId]
      : undefined;

  const statusVariant =
    booking.status === 'accepted' || booking.status === 'completed'
      ? 'success'
      : booking.status === 'pending'
        ? 'brand'
        : booking.status === 'declined' || booking.status === 'cancelled'
          ? 'danger'
          : 'neutral';

  const executeTransition = async (
    action: 'accept' | 'decline' | 'cancel' | 'complete'
  ) => {
    setBusy(true);
    try {
      await api.transitionBooking(booking.id, action);
      await refreshAll();
      await onUpdated?.();

      if (action === 'accept') {
        track('booking_accepted', { bookingId: booking.id });
        pushToast({
          message: t.booking.systemEvents.booking_accepted(
            booking.seatsRequested
          ),
          variant: 'success',
        });
      } else if (action === 'decline') {
        track('booking_declined', { bookingId: booking.id });
        pushToast({
          message: t.booking.systemEvents.booking_declined(),
          variant: 'info',
        });
      } else if (action === 'cancel') {
        track('booking_cancelled', {
          bookingId: booking.id,
          kind: cancellationKind,
        });
        pushToast({
          message: t.booking.systemEvents.booking_cancelled(
            cancellationKind === 'late'
          ),
          variant: 'info',
        });
      } else if (action === 'complete') {
        track('ride_completed', { bookingId: booking.id });
        pushToast({
          message: t.booking.systemEvents.ride_completed(),
          variant: 'success',
        });
      }
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : apiErr.code === 'insufficient_seats'
            ? t.publish.errors.invalid_seats
            : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setBusy(false);
      setCancelOpen(false);
      setDeclineOpen(false);
    }
  };

  return (
    <div className="rounded-[var(--radius-control)] border border-border bg-bg p-2.5 sm:p-3">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={booking.status}
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.88 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="inline-flex"
              >
                <Badge variant={statusVariant}>
                  {booking.status === 'pending' && (
                    <Clock className="h-3 w-3" aria-hidden="true" />
                  )}
                  {(booking.status === 'accepted' ||
                    booking.status === 'completed') && (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  )}
                  {t.booking.statusBadge[booking.status]}
                </Badge>
              </motion.span>
            </AnimatePresence>
            <span className="inline-flex items-center gap-1 font-mono text-xs text-ink-soft">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {t.booking.seatsRequestedLabel(booking.seatsRequested)}
            </span>
            {booking.cancellationKind === 'late' && (
              <Badge variant="warning">{t.booking.lateCancellationTag}</Badge>
            )}
          </div>

          <p className="flex items-center gap-1.5 text-xs text-ink-soft">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{booking.meetingSpotLabel}</span>
          </p>
        </div>

        {/* Contextual Actions by Role & State */}
        <div className="flex flex-wrap items-center gap-1.5">
          {isDriver && booking.status === 'pending' && (
            <>
              <Tooltip content={t.booking.acceptButton}>
                <Button
                  variant="primary"
                  size="compact"
                  loading={busy}
                  onClick={() => void executeTransition('accept')}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {t.booking.acceptButton}
                </Button>
              </Tooltip>
              <Tooltip content={t.booking.declineButton}>
                <Button
                  variant="destructiveOutline"
                  size="compact"
                  disabled={busy}
                  onClick={() => setDeclineOpen(true)}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  {t.booking.declineButton}
                </Button>
              </Tooltip>
            </>
          )}

          {isDriver && booking.status === 'accepted' && (
            <>
              <Tooltip content={t.booking.completeRideButton}>
                <Button
                  variant="outline"
                  size="compact"
                  loading={busy}
                  onClick={() => void executeTransition('complete')}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {t.booking.completeRideButton}
                </Button>
              </Tooltip>
              <Tooltip content={t.booking.cancelButton}>
                <Button
                  variant="destructiveOutline"
                  size="compact"
                  disabled={busy}
                  onClick={() => setCancelOpen(true)}
                >
                  {t.booking.cancelButton}
                </Button>
              </Tooltip>
            </>
          )}

          {isPassenger &&
            (booking.status === 'pending' || booking.status === 'accepted') && (
              <Tooltip content={t.booking.cancelButton}>
                <Button
                  variant="destructiveOutline"
                  size="compact"
                  disabled={busy}
                  onClick={() => setCancelOpen(true)}
                >
                  {t.booking.cancelButton}
                </Button>
              </Tooltip>
            )}

          {isPassenger &&
            booking.status === 'completed' &&
            !booking.reviewedByPassenger && (
              <Link
                href={`/drivers/${booking.driverId}?bookingId=${booking.id}`}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] bg-brand px-3 text-xs font-medium text-brand-fg transition-[transform,background-color] duration-150 hover:bg-brand-hover active:scale-[0.97]"
              >
                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                {t.booking.leaveReviewButton}
              </Link>
            )}
        </div>
      </div>

      {/* Seamless Demo Helper to test Driver acceptance in 1 click */}
      {switchablePersona && (
        <div className="mt-3 border-t border-border pt-2.5">
          <Button
            variant="ghost"
            size="compact"
            onClick={() => void switchDemoPersona(switchablePersona)}
            className="text-xs text-brand"
          >
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {t.booking.demoSwitchToDriver(peerName)}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t.booking.cancelConfirmTitle}
        description={
          cancellationKind === 'late'
            ? t.booking.cancelLateBody
            : t.booking.cancelEarlyBody
        }
        confirmLabel={t.booking.cancelConfirmAction}
        cancelLabel={t.common.back}
        loading={busy}
        onConfirm={() => executeTransition('cancel')}
      />

      <ConfirmDialog
        open={declineOpen}
        onOpenChange={setDeclineOpen}
        title={t.booking.declineConfirmTitle}
        description={t.booking.declineConfirmBody(booking.passenger.firstName)}
        confirmLabel={t.booking.declineConfirmAction}
        cancelLabel={t.common.back}
        loading={busy}
        onConfirm={() => executeTransition('decline')}
      />
    </div>
  );
}
