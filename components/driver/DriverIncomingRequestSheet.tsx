'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Clock,
  MapPin,
  MessageSquare,
  Navigation,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  DeclineReasonCode,
  RideOffer,
  SeatBooking,
} from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const DECLINE_REASONS: DeclineReasonCode[] = [
  'detour_too_far',
  'schedule_mismatch',
  'full',
  'other',
];

export function DriverIncomingRequestSheet({
  open,
  onOpenChange,
  booking,
  offer,
  onCompleted,
  onOpenChat,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  booking: SeatBooking | null;
  offer: RideOffer | null;
  onCompleted: () => Promise<void> | void;
  onOpenChat: (conversationId: number) => void;
}) {
  const { t, locale } = useThemeLocale();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [decliningStep, setDecliningStep] = useState(false);
  const [declineReason, setDeclineReason] =
    useState<DeclineReasonCode>('detour_too_far');
  const [counterSpot, setCounterSpot] = useState('');
  const [busyAction, setBusyAction] = useState<'accept' | 'decline' | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!booking) return null;

  const detourMin = booking.estimatedDetourMinutes ?? 0;

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setDecliningStep(false);
      setCounterSpot('');
      setErrorMsg(null);
    }
    onOpenChange(nextOpen);
  };

  const handleAccept = async () => {
    setBusyAction('accept');
    setErrorMsg(null);
    try {
      await api.transitionBooking(booking.id, 'accept');
      track('booking_accepted', { bookingId: booking.id });
      pushToast({
        message: t.driver.incomingSheet.acceptedToast(
          booking.passenger.firstName
        ),
        variant: 'success',
      });
      handleClose(false);
      await onCompleted();
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmDecline = async () => {
    setBusyAction('decline');
    setErrorMsg(null);
    try {
      await api.transitionBooking(booking.id, 'decline', {
        declineReason,
        counterProposedSpot: counterSpot.trim() || undefined,
      });
      track('booking_declined', { bookingId: booking.id, reason: declineReason });
      pushToast({
        message: t.driver.incomingSheet.declinedToast(
          booking.passenger.firstName
        ),
        variant: 'info',
      });
      handleClose(false);
      await onCompleted();
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="border-border bg-surface p-6 sm:max-w-lg">
        <DialogHeader className="space-y-1">
          <div>
            <Badge variant="brand">{t.driver.incomingSheet.badge}</Badge>
          </div>
          <DialogTitle className="flex items-center gap-2 pt-1 font-display text-2xl font-bold text-ink">
            <span>{booking.passenger.firstName}</span>
            {booking.passenger.emailVerified && (
              <ShieldCheck
                className="h-5 w-5 text-success"
                aria-label={t.auth.verifiedBadge}
              />
            )}
          </DialogTitle>
          <DialogDescription className="text-sm text-ink-soft">
            {booking.passenger.schoolName}
          </DialogDescription>
        </DialogHeader>

        {/* Uber-style key trip facts in one glance */}
        <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-control)] bg-surface-muted p-4">
          <div className="space-y-0.5">
            <span className="flex items-center gap-1.5 text-xs text-ink-soft">
              <Navigation className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              {detourMin > 0
                ? t.driver.incomingSheet.detourLabel(detourMin)
                : t.driver.incomingSheet.detourZero}
            </span>
            <span className="flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-ink">
              <Users className="h-4 w-4 text-ink-soft" aria-hidden="true" />
              {t.driver.incomingSheet.seatsLabel(booking.seatsRequested)}
            </span>
          </div>
          {offer && (
            <div className="space-y-0.5 text-right font-mono text-xs tabular-nums text-ink-soft">
              <span className="inline-flex items-center gap-1 font-semibold text-ink">
                <Clock className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                {formatRideTime24(offer.departureTime, locale)}
              </span>
              <span className="block">
                {formatRideDate(offer.departureTime, locale)}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <p className="flex items-start gap-2 text-sm text-ink">
            <MapPin
              className="mt-0.5 h-4 w-4 shrink-0 text-brand"
              aria-hidden="true"
            />
            <span>
              <span className="text-ink-soft">
                {t.driver.incomingSheet.pickupLabel} :{' '}
              </span>
              <strong className="font-semibold">
                {booking.meetingSpotLabel}
              </strong>
            </span>
          </p>
          {booking.note && (
            <p className="rounded-[var(--radius-control)] border border-border bg-bg px-3.5 py-2.5 text-sm text-ink-soft">
              “{booking.note}”
            </p>
          )}
        </div>

        {errorMsg && (
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={errorMsg}
          />
        )}

        <AnimatePresence mode="wait" initial={false}>
          {!decliningStep ? (
            <motion.div
              key="accept-actions"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-3 pt-2"
            >
              {/* Primary 52px Thumb-Zone Accept Action */}
              <Button
                variant="primary"
                size="touch"
                className="min-h-[52px] w-full text-base"
                loading={busyAction === 'accept'}
                disabled={busyAction !== null}
                onClick={() => void handleAccept()}
              >
                <Check className="h-5 w-5" aria-hidden="true" />
                {t.driver.incomingSheet.acceptCta}
              </Button>

              <div className="grid grid-cols-2 gap-3">
                <Button
                  variant="destructiveOutline"
                  size="touch"
                  className="min-h-[52px] w-full"
                  disabled={busyAction !== null}
                  onClick={() => setDecliningStep(true)}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  {t.driver.incomingSheet.declineCta}
                </Button>
                <Button
                  variant="outline"
                  size="touch"
                  className="min-h-[52px] w-full"
                  disabled={busyAction !== null}
                  onClick={() => {
                    handleClose(false);
                    onOpenChat(booking.conversationId);
                  }}
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  {t.nav.messages}
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="decline-form"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-4 border-t border-border pt-4"
            >
              <div className="space-y-2">
                <span className="block text-sm font-medium text-ink">
                  {t.driver.incomingSheet.declineReasonLabel}
                </span>
                <div className="grid grid-cols-1 gap-2">
                  {DECLINE_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      aria-pressed={declineReason === reason}
                      onClick={() => setDeclineReason(reason)}
                      className={cn(
                        'min-h-[44px] rounded-[var(--radius-control)] border px-3.5 text-left text-sm font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.98]',
                        declineReason === reason
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border bg-surface text-ink-soft hover:text-ink'
                      )}
                    >
                      {t.driver.incomingSheet.declineReasons[reason]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="decline-counter-spot"
                  className="text-xs font-medium text-ink-soft"
                >
                  {t.driver.incomingSheet.counterSpotLabel}
                </Label>
                <Input
                  id="decline-counter-spot"
                  type="text"
                  maxLength={140}
                  value={counterSpot}
                  onChange={(e) => setCounterSpot(e.target.value)}
                  placeholder={t.driver.incomingSheet.counterSpotPlaceholder}
                  className="h-11 border-border bg-surface text-sm text-ink"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="destructive"
                  size="touch"
                  className="flex-1"
                  loading={busyAction === 'decline'}
                  onClick={() => void handleConfirmDecline()}
                >
                  {t.driver.incomingSheet.confirmDeclineCta}
                </Button>
                <Button
                  variant="outline"
                  size="touch"
                  disabled={busyAction !== null}
                  onClick={() => setDecliningStep(false)}
                >
                  {t.common.back}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
