'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Ban,
  Calendar,
  ExternalLink,
  Flag,
  Megaphone,
  Send,
  ShieldAlert,
  User,
} from 'lucide-react';
import type { ChatMessage } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { BookingStatusCard } from '@/components/booking/BookingStatusCard';
import { DriverBroadcastSheet } from '@/components/driver/DriverBroadcastSheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { InboxSkeleton } from '@/components/ui/skeleton';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  formatRelativeDayLabel,
  formatRideDate,
  formatRideTime24,
} from '@/lib/i18n';
import { cn } from '@/lib/utils';

const MAX_MESSAGE_LEN = 1000;

type InboxFilterKey =
  | 'all'
  | 'driver'
  | 'passenger'
  | 'action_needed'
  | 'unread';

export function MessagesView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useThemeLocale();
  const {
    currentUser,
    sessionReady,
    conversations,
    myOffers,
    bookings,
    refreshMessages,
    refreshAll,
  } = useRideMateStore();
  const { pushToast } = useToast();
  const api = getApiClient();

  const [inboxFilter, setInboxFilter] = useState<InboxFilterKey>('all');
  const [broadcastOpen, setBroadcastOpen] = useState(false);

  const filteredConversations = useMemo(() => {
    if (!currentUser) return conversations;
    return conversations.filter((conv) => {
      const isDriverThread = conv.offer.authorId === currentUser.id;
      if (inboxFilter === 'driver') return isDriverThread;
      if (inboxFilter === 'passenger') return !isDriverThread;
      if (inboxFilter === 'action_needed') {
        return isDriverThread && conv.booking?.status === 'pending';
      }
      if (inboxFilter === 'unread') return (conv.unreadCount ?? 0) > 0;
      return true;
    });
  }, [conversations, currentUser, inboxFilter]);

  const initialConvParam = Number(searchParams.get('c') ?? '0') || null;
  const [selectionOverride, setSelectionOverride] = useState<{
    param: number | null;
    id: number | null;
  } | null>(null);

  const selectedId =
    selectionOverride && selectionOverride.param === initialConvParam
      ? selectionOverride.id
      : (initialConvParam ?? filteredConversations[0]?.id ?? conversations[0]?.id ?? null);

  const setSelectedId = (id: number | null) =>
    setSelectionOverride({ param: initialConvParam, id });

  const [threadState, setThreadState] = useState<{
    convId: number;
    messages: ChatMessage[];
    isBlocked: boolean;
    error: string | null;
  } | null>(null);
  const messages =
    threadState?.convId === selectedId ? threadState.messages : [];
  const isBlocked =
    threadState?.convId === selectedId ? threadState.isBlocked : false;
  const loadingThread =
    Boolean(currentUser && selectedId) && threadState?.convId !== selectedId;

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);

  // Internal scroll container ref (NEVER scrolls the outer window!)
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  const activeIsDriverThread = Boolean(
    currentUser &&
      activeConversation &&
      activeConversation.offer.authorId === currentUser.id
  );

  const activeOfferObj = useMemo(() => {
    if (!activeConversation) return null;
    return myOffers.find((o) => o.id === activeConversation.offer.id) ?? null;
  }, [activeConversation, myOffers]);

  const activeAcceptedPassengers = useMemo(() => {
    if (!activeConversation || !activeIsDriverThread) return [];
    return bookings.filter(
      (b) =>
        b.offerId === activeConversation.offer.id && b.status === 'accepted'
    );
  }, [activeConversation, activeIsDriverThread, bookings]);

  const quickReplies = useMemo(() => {
    if (!activeIsDriverThread) return t.messages.quickReplies;
    const vehicleLabel = [
      activeOfferObj?.vehicleModel || currentUser?.vehicleModel,
      activeOfferObj?.vehicleColor || currentUser?.vehicleColor,
    ]
      .filter(Boolean)
      .join(' ');
    return t.driver.inboxFilters.driverQuickReplies(
      vehicleLabel || t.offers.vehicleLabel
    );
  }, [
    activeIsDriverThread,
    activeOfferObj?.vehicleColor,
    activeOfferObj?.vehicleModel,
    currentUser?.vehicleColor,
    currentUser?.vehicleModel,
    t,
  ]);

  const loadThread = useCallback(
    async (convId: number) => {
      try {
        const res = await api.getMessages(convId);
        setThreadState({
          convId,
          messages: res.messages,
          isBlocked: res.isBlocked,
          error: null,
        });
        await api.markConversationRead(convId);
        await refreshMessages();
      } catch (err) {
        const apiErr = err as ApiError;
        setThreadState({
          convId,
          messages: [],
          isBlocked: false,
          error: apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction,
        });
      }
    },
    [api, refreshMessages, t]
  );

  useEffect(() => {
    if (!currentUser || !selectedId) return;
    let cancelled = false;
    void api
      .getMessages(selectedId)
      .then(async (res) => {
        if (cancelled) return;
        setThreadState({
          convId: selectedId,
          messages: res.messages,
          isBlocked: res.isBlocked,
          error: null,
        });
        await api.markConversationRead(selectedId);
        if (!cancelled) await refreshMessages();
      })
      .catch((err) => {
        if (cancelled) return;
        const apiErr = err as ApiError;
        setThreadState({
          convId: selectedId,
          messages: [],
          isBlocked: false,
          error: apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser, selectedId, api, refreshMessages, t]);

  // Keep internal chat panel scrolled to bottom without moving the outer page
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, selectedId]);

  const handleSend = async (textOverride?: string) => {
    if (!activeConversation) return;
    const text = (textOverride ?? draft).trim();
    if (!text) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await api.sendMessage(activeConversation.id, text);
      setThreadState((prev) => ({
        convId: activeConversation.id,
        messages: [...(prev?.convId === activeConversation.id ? prev.messages : []), res.message],
        isBlocked: prev?.isBlocked ?? false,
        error: null,
      }));
      if (!textOverride) setDraft('');
      await refreshMessages();
    } catch (err) {
      const apiErr = err as ApiError;
      setSendError(
        apiErr.code === 'user_blocked'
          ? t.messages.blockedNotice
          : apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction
      );
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleBlockPeer = async () => {
    if (!activeConversation) return;
    setBlockBusy(true);
    try {
      await api.blockUser(activeConversation.peer.id);
      await refreshAll();
      setThreadState((prev) =>
        prev ? { ...prev, isBlocked: true } : prev
      );
      setBlockOpen(false);
      pushToast({ message: t.offers.blockConfirmAction, variant: 'info' });
    } finally {
      setBlockBusy(false);
    }
  };

  if (!currentUser && sessionReady) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={t.errors.signInRequiredTitle}
          body={t.errors.signInRequiredBody}
          actionLabel={t.errors.signInCta}
          onAction={() => router.push('/auth?next=/messages')}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-bold text-ink">
          {t.messages.heading}
        </h1>
        <p className="text-base text-ink-soft">{t.messages.subheading}</p>
      </header>

      {!sessionReady ? (
        <div className="mt-6 rounded-[var(--radius-container)] border border-border bg-surface">
          <InboxSkeleton />
        </div>
      ) : conversations.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            variant="first-run"
            title={t.messages.emptyTitle}
            body={t.messages.emptyBody}
            actionLabel={t.messages.emptyCta}
            onAction={() => router.push('/offers')}
          />
        </div>
      ) : (
        <div className="mt-6 grid h-[calc(100dvh-230px)] min-h-[540px] grid-cols-1 overflow-hidden rounded-[var(--radius-container)] border border-border bg-surface lg:grid-cols-12">
          {/* Inbox Sidebar */}
          <aside
            className={cn(
              'flex flex-col border-border lg:col-span-4 lg:border-r',
              selectedId !== null && 'hidden lg:flex'
            )}
          >
            {/* Driver / Passenger / Action-Needed Filter Pills */}
            <div className="flex flex-wrap gap-1.5 border-b border-border p-3">
              {(
                [
                  { id: 'all', label: t.driver.inboxFilters.all },
                  { id: 'driver', label: t.driver.inboxFilters.driver },
                  { id: 'passenger', label: t.driver.inboxFilters.passenger },
                  {
                    id: 'action_needed',
                    label: t.driver.inboxFilters.actionNeeded,
                  },
                  { id: 'unread', label: t.driver.inboxFilters.unread },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={inboxFilter === pill.id}
                  onClick={() => setInboxFilter(pill.id)}
                  className={cn(
                    'min-h-[36px] rounded-[var(--radius-control)] border px-2.5 text-xs font-medium transition-colors duration-150',
                    inboxFilter === pill.id
                      ? 'border-brand bg-brand/10 text-brand'
                      : 'border-border bg-surface text-ink-soft hover:text-ink'
                  )}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <ul className="flex-1 divide-y divide-border overflow-y-auto">
              {filteredConversations.map((conv) => {
                const active = conv.id === selectedId;
                const hasUnread = (conv.unreadCount ?? 0) > 0;
                const timeIso = conv.lastMessage?.sentAt ?? conv.createdAt;

                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(conv.id)}
                      className={cn(
                        'flex min-h-[76px] w-full flex-col gap-1 px-4 py-3 text-left transition-colors duration-150',
                        active
                          ? 'bg-brand/8'
                          : 'hover:bg-surface-muted/60'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-semibold text-ink">
                          {hasUnread && (
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand"
                              aria-label={t.messages.unreadBadge(
                                conv.unreadCount ?? 1
                              )}
                            />
                          )}
                          <span className="truncate">{conv.peer.firstName}</span>
                        </span>
                        <span className="shrink-0 font-mono text-xs tabular-nums text-ink-soft">
                          {formatRideTime24(timeIso, locale)}
                        </span>
                      </div>

                      <p className="truncate text-xs font-medium text-ink-soft">
                        {conv.offer.departure} → {conv.offer.destination}
                      </p>

                      <div className="mt-1 flex items-center justify-between gap-2">
                        <p className="truncate text-xs text-ink-soft">
                          {conv.lastMessage?.body ?? ''}
                        </p>
                        {conv.booking && (
                          <Badge
                            variant={
                              conv.booking.status === 'accepted' ||
                              conv.booking.status === 'completed'
                                ? 'success'
                                : conv.booking.status === 'pending'
                                  ? 'brand'
                                  : 'neutral'
                            }
                          >
                            {t.booking.statusBadge[conv.booking.status]}
                          </Badge>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Active Conversation Pane */}
          <section
            className={cn(
              'flex min-h-0 flex-col lg:col-span-8',
              selectedId === null && 'hidden lg:flex'
            )}
          >
            {!activeConversation ? (
              <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-ink-soft">
                {t.messages.selectConversation}
              </div>
            ) : (
              <>
                {/* Thread Header with Clickable Ride & Driver Links */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t.messages.backToInbox}
                      onClick={() => setSelectedId(null)}
                      className="lg:hidden"
                    >
                      <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                    </Button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/drivers/${activeConversation.peer.id}`}
                          className="inline-flex items-center gap-1.5 font-semibold text-ink hover:text-brand hover:underline"
                        >
                          <User className="h-4 w-4" aria-hidden="true" />
                          <span>{activeConversation.peer.firstName}</span>
                        </Link>
                        <span className="truncate text-xs text-ink-soft">
                          · {activeConversation.peer.schoolName}
                        </span>
                      </div>
                      <Link
                        href={`/offers/${activeConversation.offer.id}`}
                        className="mt-0.5 inline-flex max-w-full items-center gap-1.5 truncate text-xs text-ink-soft hover:text-brand hover:underline"
                      >
                        <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {activeConversation.offer.departure} →{' '}
                          {activeConversation.offer.destination} ·{' '}
                          {formatRideDate(
                            activeConversation.offer.departureTime,
                            locale
                          )}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {activeIsDriverThread &&
                      activeOfferObj &&
                      activeAcceptedPassengers.length > 0 && (
                        <Button
                          variant="outline"
                          size="compact"
                          onClick={() => setBroadcastOpen(true)}
                        >
                          <Megaphone className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                          <span className="hidden sm:inline">
                            {t.driver.commandCenter.broadcastCta}
                          </span>
                        </Button>
                      )}
                    <Link
                      href={`/report?type=message&targetId=${messages[messages.length - 1]?.id ?? activeConversation.id}&authorId=${activeConversation.peer.id}&authorName=${encodeURIComponent(activeConversation.peer.firstName)}&next=${encodeURIComponent(`/messages?c=${activeConversation.id}`)}`}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] border border-border px-3 text-xs font-medium text-ink-soft hover:bg-surface-muted hover:text-ink"
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {t.messages.reportMessage}
                      </span>
                    </Link>

                    {!isBlocked && (
                      <Button
                        variant="destructiveOutline"
                        size="compact"
                        onClick={() => setBlockOpen(true)}
                      >
                        <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">
                          {t.messages.blockPerson}
                        </span>
                      </Button>
                    )}
                  </div>
                </div>

                {/* Live Contextual Booking Status Card */}
                {activeConversation.booking && (
                  <div className="border-b border-border px-4 py-3">
                    <BookingStatusCard
                      booking={activeConversation.booking}
                      departureTime={activeConversation.offer.departureTime}
                      peerName={activeConversation.peer.firstName}
                      onUpdated={() => loadThread(activeConversation.id)}
                    />
                  </div>
                )}

                {/* Messages Scroll Area (internal scroll only) */}
                <div
                  ref={scrollContainerRef}
                  className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
                >
                  {loadingThread && messages.length === 0 ? (
                    <InboxSkeleton />
                  ) : (
                    messages.map((msg, idx) => {
                      const prev = messages[idx - 1];
                      const currentDay = formatRelativeDayLabel(
                        msg.sentAt,
                        locale,
                        t.messages.todayLabel,
                        t.messages.yesterdayLabel
                      );
                      const prevDay = prev
                        ? formatRelativeDayLabel(
                            prev.sentAt,
                            locale,
                            t.messages.todayLabel,
                            t.messages.yesterdayLabel
                          )
                        : null;
                      const showDivider = currentDay !== prevDay;
                      const isMine =
                        currentUser && msg.senderId === currentUser.id;
                      const isSystem = msg.messageType === 'system_booking';

                      return (
                        <React.Fragment key={msg.id}>
                          {showDivider && (
                            <div className="flex items-center justify-center py-2">
                              <span className="rounded-full bg-surface-muted px-3 py-0.5 text-xs font-medium text-ink-soft">
                                {currentDay}
                              </span>
                            </div>
                          )}

                          {isSystem ? (
                            <div className="flex justify-center">
                              <p className="max-w-md rounded-[var(--radius-control)] border border-border bg-bg px-4 py-2 text-center text-xs font-medium text-ink-soft">
                                {(() => {
                                  const meta = msg.systemMeta;
                                  if (!meta) return msg.body;
                                  switch (meta.event) {
                                    case 'booking_requested':
                                      return t.booking.systemEvents.booking_requested(
                                        meta.seatsRequested,
                                        meta.meetingSpotLabel
                                      );
                                    case 'booking_accepted':
                                      return t.booking.systemEvents.booking_accepted(
                                        meta.seatsRequested
                                      );
                                    case 'booking_declined':
                                      return t.booking.systemEvents.booking_declined();
                                    case 'booking_cancelled':
                                      return t.booking.systemEvents.booking_cancelled(
                                        meta.cancellationKind === 'late'
                                      );
                                    case 'ride_completed':
                                      return t.booking.systemEvents.ride_completed();
                                    case 'driver_arrived':
                                      return t.booking.systemEvents.driver_arrived(
                                        meta.maskedPlate
                                      );
                                    case 'trip_started':
                                      return t.booking.systemEvents.trip_started();
                                    case 'trip_delayed':
                                      return t.booking.systemEvents.trip_delayed(
                                        meta.delayMinutes ?? 5
                                      );
                                    case 'passenger_boarded':
                                      return t.booking.systemEvents.passenger_boarded(
                                        meta.actorName
                                      );
                                    case 'passenger_no_show':
                                      return t.booking.systemEvents.passenger_no_show(
                                        meta.actorName
                                      );
                                    case 'waitlist_promoted':
                                      return t.booking.systemEvents.waitlist_promoted(
                                        meta.seatsRequested
                                      );
                                    case 'offer_modified':
                                      return t.booking.systemEvents.offer_modified(
                                        meta.broadcastText
                                      );
                                    case 'series_paused':
                                      return t.booking.systemEvents.series_paused();
                                    case 'driver_broadcast':
                                      return t.booking.systemEvents.driver_broadcast(
                                        meta.broadcastText || msg.body
                                      );
                                    default:
                                      return msg.body;
                                  }
                                })()}
                              </p>
                            </div>
                          ) : (
                            <div
                              className={cn(
                                'flex flex-col',
                                isMine ? 'items-end' : 'items-start'
                              )}
                            >
                              <div
                                className={cn(
                                  'max-w-[82%] rounded-[var(--radius-container)] px-4 py-2.5 text-sm leading-relaxed',
                                  isMine
                                    ? 'bg-brand text-brand-fg'
                                    : 'border border-border bg-bg text-ink'
                                )}
                              >
                                <p className="whitespace-pre-wrap break-words">
                                  {msg.body}
                                </p>
                              </div>
                              <span className="mt-1 font-mono text-[11px] tabular-nums text-ink-soft">
                                {msg.senderFirstName} ·{' '}
                                {formatRideTime24(msg.sentAt, locale)}
                              </span>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </div>

                {/* Compose Footer */}
                <div className="border-t border-border bg-bg px-4 py-3">
                  {sendError && (
                    <div className="mb-3">
                      <ErrorBanner
                        whatHappened={t.errors.whatHappenedDefault}
                        whatToDo={sendError}
                      />
                    </div>
                  )}

                  {isBlocked ? (
                    <div
                      role="status"
                      className="flex items-center gap-2 rounded-[var(--radius-control)] border border-danger/30 bg-danger/10 p-3 text-sm text-ink"
                    >
                      <ShieldAlert
                        className="h-4 w-4 shrink-0 text-danger"
                        aria-hidden="true"
                      />
                      <span>{t.messages.blockedNotice}</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {/* Role-Aware Campus Quick Replies */}
                      <div className="flex flex-wrap gap-1.5">
                        {quickReplies.map((reply) => (
                          <button
                            key={reply}
                            type="button"
                            disabled={sending}
                            onClick={() => void handleSend(reply)}
                            className="min-h-[32px] rounded-full border border-border bg-surface px-3 text-xs font-medium text-ink-soft transition-colors duration-150 hover:border-brand/50 hover:text-ink"
                          >
                            {reply}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-end gap-2">
                        <div className="flex-1">
                          <label htmlFor="chat-compose" className="sr-only">
                            {t.messages.composeLabel}
                          </label>
                          <textarea
                            id="chat-compose"
                            rows={2}
                            maxLength={MAX_MESSAGE_LEN}
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder={t.messages.composePlaceholder}
                            className="w-full resize-none rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-soft/75 focus-visible:outline-2 focus-visible:outline-brand"
                          />
                        </div>
                        <Button
                          variant="primary"
                          loading={sending}
                          disabled={!draft.trim()}
                          onClick={() => void handleSend()}
                        >
                          <Send className="h-4 w-4" aria-hidden="true" />
                          <span className="hidden sm:inline">
                            {t.messages.sendButton}
                          </span>
                        </Button>
                      </div>

                      <div className="flex items-center justify-between text-xs text-ink-soft">
                        <span>{t.messages.enterHint}</span>
                        <span className="font-mono tabular-nums">
                          {draft.length}/{MAX_MESSAGE_LEN}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <ConfirmDialog
                  open={blockOpen}
                  onOpenChange={setBlockOpen}
                  title={t.offers.blockConfirmTitle(
                    activeConversation.peer.firstName
                  )}
                  description={t.offers.blockConfirmBody(
                    activeConversation.peer.firstName
                  )}
                  confirmLabel={t.offers.blockConfirmAction}
                  cancelLabel={t.common.cancel}
                  loading={blockBusy}
                  onConfirm={handleBlockPeer}
                />

                <DriverBroadcastSheet
                  open={broadcastOpen}
                  onOpenChange={setBroadcastOpen}
                  offer={activeOfferObj}
                  acceptedBookings={activeAcceptedPassengers}
                  onSent={async () => {
                    await refreshAll();
                    await loadThread(activeConversation.id);
                  }}
                />
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
