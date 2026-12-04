'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Megaphone,
  MessageSquare,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { RideOffer, SeatBooking, WaitlistEntry } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getApiClient, type ApiError } from '@/lib/api/client';

export function DriverPassengerManifest({
  offer,
  acceptedBookings,
  onOpenBroadcast,
  onUpdated,
}: {
  offer: RideOffer;
  acceptedBookings: SeatBooking[];
  onOpenBroadcast: () => void;
  onUpdated: () => Promise<void> | void;
}) {
  const { t } = useThemeLocale();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [promotingId, setPromotingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void api
      .listOfferWaitlist(offer.id)
      .then((list) => {
        if (active) setWaitlist(list.filter((w) => w.status === 'waiting'));
      })
      .catch(() => {
        if (active) setWaitlist([]);
      });
    return () => {
      active = false;
    };
  }, [api, offer.id, acceptedBookings.length, offer.seats]);

  const seatsTaken = acceptedBookings.reduce(
    (sum, b) => sum + b.seatsRequested,
    0
  );
  const totalCapacity = Math.max(
    seatsTaken + offer.seats,
    offer.initialSeats ?? seatsTaken + offer.seats
  );

  const handlePromote = async (entry: WaitlistEntry) => {
    setPromotingId(entry.id);
    try {
      await api.promoteWaitlistEntry(offer.id, entry.id);
      track('driver_waitlist_promoted', {
        offerId: offer.id,
        passengerId: entry.passengerId,
      });
      pushToast({
        message: t.driver.commandCenter.waitlistPromotedToast(
          entry.passenger.firstName
        ),
        variant: 'success',
      });
      setWaitlist((prev) => prev.filter((w) => w.id !== entry.id));
      await onUpdated();
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setPromotingId(null);
    }
  };

  return (
    <div className="mt-4 space-y-4 rounded-[var(--radius-control)] bg-surface-muted p-4">
      {/* Flat header with occupancy meter + broadcast button (zero nested card!) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Users className="h-4 w-4 text-brand" aria-hidden="true" />
            {t.driver.commandCenter.manifestTitle}
          </span>
          <span className="font-mono text-xs tabular-nums text-ink-soft">
            {t.driver.commandCenter.occupiedMeter(seatsTaken, totalCapacity)}
          </span>
        </div>

        {acceptedBookings.length > 0 && (
          <Button variant="outline" size="compact" onClick={onOpenBroadcast}>
            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            {t.driver.commandCenter.broadcastCta}
          </Button>
        )}
      </div>

      {acceptedBookings.length === 0 ? (
        <p className="text-xs text-ink-soft">
          {t.driver.commandCenter.manifestEmpty}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {acceptedBookings.map((b) => (
            <li
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                  <span>{b.passenger.firstName}</span>
                  {b.passenger.emailVerified && (
                    <ShieldCheck
                      className="h-3.5 w-3.5 text-success"
                      aria-label={t.auth.verifiedBadge}
                    />
                  )}
                  <Badge variant="neutral">
                    {t.driver.incomingSheet.seatsLabel(b.seatsRequested)}
                  </Badge>
                  {b.boardingStatus && b.boardingStatus !== 'waiting' && (
                    <Badge
                      variant={
                        b.boardingStatus === 'onboard'
                          ? 'success'
                          : b.boardingStatus === 'no_show'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {t.driver.live.boardingStatuses[b.boardingStatus]}
                    </Badge>
                  )}
                </p>
                <p className="flex items-center gap-1 text-xs text-ink-soft">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{b.meetingSpotLabel}</span>
                </p>
              </div>

              <Link
                href={`/messages?c=${b.conversationId}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-bg"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                {t.nav.messages}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* Waitlist Backfill Band */}
      {waitlist.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
            {t.driver.commandCenter.waitlistTitle(waitlist.length)}
          </p>
          <ul className="space-y-2">
            {waitlist.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-medium text-ink">
                    {entry.passenger.firstName}
                  </span>
                  <span className="ml-2 text-xs text-ink-soft">
                    {t.driver.incomingSheet.seatsLabel(entry.seatsRequested)} ·{' '}
                    {entry.meetingSpotLabel}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="compact"
                  disabled={offer.seats < entry.seatsRequested}
                  loading={promotingId === entry.id}
                  onClick={() => void handlePromote(entry)}
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.driver.commandCenter.waitlistPromoteCta}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
