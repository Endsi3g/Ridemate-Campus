'use client';

import React, { useState } from 'react';
import { Send, Users } from 'lucide-react';
import type { RideOffer, SeatBooking } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { getApiClient, type ApiError } from '@/lib/api/client';

const MAX_BROADCAST_LEN = 500;

export function DriverBroadcastSheet({
  open,
  onOpenChange,
  offer,
  acceptedBookings,
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  offer: RideOffer | null;
  acceptedBookings: SeatBooking[];
  onSent?: () => Promise<void> | void;
}) {
  const { t } = useThemeLocale();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!offer) return null;

  const vehicleText = [offer.vehicleModel, offer.vehicleColor]
    .filter(Boolean)
    .join(' ');
  const chips = t.driver.broadcast.quickChips(
    vehicleText || t.offers.vehicleLabel
  );
  const count = acceptedBookings.length;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = message.trim();
    if (!clean || count === 0) return;
    setSending(true);
    setErrorMsg(null);
    try {
      const res = await api.broadcastToOfferPassengers({
        offerId: offer.id,
        body: clean,
        kind: 'custom',
      });
      track('driver_broadcast_sent', {
        offerId: offer.id,
        sentCount: res.sentCount,
      });
      setMessage('');
      onOpenChange(false);
      pushToast({
        message: t.driver.broadcast.sentToast(res.sentCount),
        variant: 'success',
      });
      await onSent?.();
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(
        apiErr.status === 429 || apiErr.code === 'rate_limited'
          ? t.driver.broadcast.rateLimitError
          : apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-surface p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-semibold text-ink">
            {t.driver.broadcast.title}
          </DialogTitle>
          <DialogDescription className="text-sm text-ink-soft">
            {t.driver.broadcast.subtitle(count)}
          </DialogDescription>
        </DialogHeader>

        {/* Recipient names */}
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-surface-muted px-3.5 py-2.5 text-xs text-ink">
          <Users className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
          <span className="font-medium text-ink-soft">
            {t.driver.broadcast.recipientsLabel} :
          </span>
          <span className="font-semibold">
            {acceptedBookings.map((b) => b.passenger.firstName).join(', ')}
          </span>
        </div>

        {errorMsg && (
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={errorMsg}
          />
        )}

        {/* Quick vehicle-aware chips */}
        <div className="flex flex-wrap gap-2">
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setMessage(chip)}
              className="min-h-[40px] rounded-[var(--radius-control)] border border-border bg-surface px-3 py-1.5 text-left text-xs font-medium text-ink transition-[transform,background-color,border-color] duration-150 hover:border-brand/50 hover:bg-surface-muted active:scale-[0.96]"
            >
              {chip}
            </button>
          ))}
        </div>

        <form onSubmit={handleSend} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <Label
                htmlFor="driver-broadcast-input"
                className="text-sm font-medium text-ink"
              >
                {t.driver.broadcast.messageLabel}
              </Label>
              <span className="font-mono text-xs tabular-nums text-ink-soft">
                {MAX_BROADCAST_LEN - message.length}
              </span>
            </div>
            <Textarea
              id="driver-broadcast-input"
              rows={3}
              maxLength={MAX_BROADCAST_LEN}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t.driver.broadcast.messagePlaceholder}
              className="border-border bg-surface text-sm text-ink"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              variant="primary"
              size="touch"
              disabled={message.trim().length === 0 || count === 0}
              loading={sending}
              className="flex-1"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {t.driver.broadcast.sendCta(count)}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => onOpenChange(false)}
            >
              {t.common.cancel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
