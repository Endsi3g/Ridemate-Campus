'use client';

import React, { useMemo, useState } from 'react';
import { Calendar, Check, Clock, Search, Send, Users } from 'lucide-react';
import type { RideOffer } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import {
  buildDefaultApprovedSpots,
  buildPrefilledStarterMessage,
} from '@/lib/ridemate-rules';
import { cn } from '@/lib/utils';

interface NewMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConversationReady: (conversationId: number) => Promise<void> | void;
}

export function NewMessageDialog({
  open,
  onOpenChange,
  onConversationReady,
}: NewMessageDialogProps) {
  const { t, locale } = useThemeLocale();
  const {
    currentUser,
    publicOffers,
    conversations,
    refreshMessages,
    refreshAll,
  } = useRideMateStore();
  const { pushToast } = useToast();
  const api = getApiClient();

  const [query, setQuery] = useState('');
  const [selectedOfferId, setSelectedOfferId] = useState<number | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [sending, setSending] = useState(false);

  const availableOffers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return publicOffers
      .filter(
        (o) =>
          o.status === 'open' &&
          o.seats > 0 &&
          (!currentUser || o.authorId !== currentUser.id)
      )
      .filter((o) => {
        if (!q) return true;
        return (
          o.departure.toLowerCase().includes(q) ||
          o.destination.toLowerCase().includes(q) ||
          o.author.firstName.toLowerCase().includes(q) ||
          o.author.schoolName.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [publicOffers, currentUser, query]);

  const selectedOffer: RideOffer | null = useMemo(() => {
    if (selectedOfferId != null) {
      return availableOffers.find((o) => o.id === selectedOfferId) ?? null;
    }
    return availableOffers[0] ?? null;
  }, [availableOffers, selectedOfferId]);

  const applyOfferPreset = (
    offer: RideOffer,
    presetKey: 'standard' | 'pickupQuestion' | 'roundTrip'
  ) => {
    const base = buildPrefilledStarterMessage(locale, {
      driverFirstName: offer.author.firstName,
      departure: offer.departure,
      destination: offer.destination,
      departureTime: offer.departureTime,
    });

    if (presetKey === 'standard') {
      setDraftNote(base);
      return;
    }

    if (presetKey === 'pickupQuestion') {
      setDraftNote(
        t.booking.messagePresets.pickupQuestionBody(
          offer.author.firstName,
          offer.departure,
          formatRideDate(offer.departureTime, locale)
        )
      );
      return;
    }

    setDraftNote(
      t.booking.messagePresets.roundTripBody(
        offer.author.firstName,
        offer.destination
      )
    );
  };

  const handleSelectOffer = (offer: RideOffer) => {
    setSelectedOfferId(offer.id);
    if (!draftNote.trim()) {
      applyOfferPreset(offer, 'standard');
    }
  };

  const effectiveNote = useMemo(() => {
    if (draftNote.trim()) return draftNote.trim();
    if (!selectedOffer) return '';
    return buildPrefilledStarterMessage(locale, {
      driverFirstName: selectedOffer.author.firstName,
      departure: selectedOffer.departure,
      destination: selectedOffer.destination,
      departureTime: selectedOffer.departureTime,
    });
  }, [draftNote, selectedOffer, locale]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOffer || !effectiveNote || sending) return;

    setSending(true);
    try {
      const existing = conversations.find((c) => c.offerId === selectedOffer.id);
      if (existing) {
        await api.sendMessage(existing.id, effectiveNote);
        pushToast({
          message: t.messages.messageSentToast(selectedOffer.author.firstName),
          variant: 'success',
        });
        await refreshMessages();
        onOpenChange(false);
        setDraftNote('');
        await onConversationReady(existing.id);
        return;
      }

      const spots = buildDefaultApprovedSpots(selectedOffer.departure, locale, {
        lat: selectedOffer.departureLat,
        lng: selectedOffer.departureLng,
      });
      const defaultSpot = spots[0] ?? {
        id: 'default-spot',
        label: selectedOffer.departure,
      };

      const res = await api.createBookingRequest({
        offerId: selectedOffer.id,
        seatsRequested: 1,
        meetingSpotId: defaultSpot.id,
        meetingSpotLabel: defaultSpot.label,
        note: effectiveNote,
      });

      pushToast({
        message: t.messages.messageSentToast(selectedOffer.author.firstName),
        variant: 'success',
      });
      await refreshAll();
      onOpenChange(false);
      setDraftNote('');
      await onConversationReady(res.conversationId);
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === 'duplicate_active_booking') {
        await refreshMessages();
        const existing = conversations.find(
          (c) => c.offerId === selectedOffer.id
        );
        if (existing) {
          onOpenChange(false);
          setDraftNote('');
          await onConversationReady(existing.id);
          return;
        }
      }
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t.messages.newMessageTitle}</DialogTitle>
          <DialogDescription>
            {t.messages.newMessageSubtitle}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSend} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="new-msg-search">
              {t.messages.newMessagePickRideLabel}
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-soft"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                id="new-msg-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.messages.searchPlaceholder}
                className="h-9 rounded-[var(--radius-control)] border-border bg-bg pl-9 text-sm"
              />
            </div>

            {availableOffers.length === 0 ? (
              <p className="rounded-[var(--radius-control)] border border-border bg-bg p-3 text-xs text-ink-soft">
                {t.messages.newMessageNoRides}
              </p>
            ) : (
              <ScrollArea className="h-44 rounded-[var(--radius-control)] border border-border bg-bg">
                <div className="divide-y divide-border p-1">
                  {availableOffers.map((offer) => {
                    const active = selectedOffer?.id === offer.id;
                    return (
                      <button
                        key={offer.id}
                        type="button"
                        onClick={() => handleSelectOffer(offer)}
                        className={cn(
                          'flex w-full items-start gap-2.5 rounded-[calc(var(--radius-control)-4px)] px-2.5 py-2 text-left transition-[transform,background-color] duration-150 active:scale-[0.98]',
                          active
                            ? 'bg-brand/10 text-ink'
                            : 'hover:bg-surface-muted'
                        )}
                      >
                        <Avatar size="sm" className="mt-0.5 shrink-0">
                          {offer.author.avatarUrl && (
                            <AvatarImage
                              src={offer.author.avatarUrl}
                              alt={offer.author.firstName}
                            />
                          )}
                          <AvatarFallback className="bg-surface-muted font-mono text-[11px] font-semibold">
                            {offer.author.firstName.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-ink">
                              {offer.author.firstName} · {offer.author.schoolName}
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {active && (
                                <Check
                                  className="h-3.5 w-3.5 shrink-0 text-brand"
                                  aria-hidden="true"
                                />
                              )}
                              <Badge variant="neutral" className="shrink-0">
                                <Users className="h-3 w-3" aria-hidden="true" />
                                {offer.seats}
                              </Badge>
                            </div>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-ink-soft">
                            {offer.departure} → {offer.destination}
                          </p>
                          <p className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-ink-soft tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" aria-hidden="true" />
                              {formatRideDate(offer.departureTime, locale)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {formatRideTime24(offer.departureTime, locale)}
                            </span>
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </div>

          {selectedOffer && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      key: 'standard',
                      label: t.booking.messagePresets.standard,
                    },
                    {
                      key: 'pickupQuestion',
                      label: t.booking.messagePresets.pickupQuestion,
                    },
                    {
                      key: 'roundTrip',
                      label: t.booking.messagePresets.roundTrip,
                    },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => applyOfferPreset(selectedOffer, preset.key)}
                    className="h-7 rounded-full border border-border bg-bg px-2.5 text-[11px] font-medium text-ink-soft transition-[transform,border-color,color] duration-150 hover:border-brand/50 hover:text-ink active:scale-[0.96]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <Label htmlFor="new-msg-body" className="text-xs">
                  {t.messages.composeLabel}
                </Label>
                <Textarea
                  id="new-msg-body"
                  rows={3}
                  value={effectiveNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder={t.messages.composePlaceholder}
                  className="resize-none rounded-[var(--radius-control)] border-border bg-bg text-sm"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t.booking.cancelButton}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!selectedOffer || !effectiveNote || sending}
              className="gap-1.5"
            >
              {sending ? (
                <Spinner className="size-4" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{t.messages.sendButton}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
