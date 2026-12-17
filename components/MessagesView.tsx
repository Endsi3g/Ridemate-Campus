'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Bell,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Flag,
  Megaphone,
  Navigation,
  PanelRight,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { ChatMessage, PlannedRouteSummary } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { RouteStudioMap } from '@/components/MapsWorkspace';
import { Tooltip } from '@/components/Tooltip';
import { BookingStatusCard } from '@/components/booking/BookingStatusCard';
import { DriverBroadcastSheet } from '@/components/driver/DriverBroadcastSheet';
import { MessageTemplatesPopover } from '@/components/messages/MessageTemplatesPopover';
import { NewMessageDialog } from '@/components/messages/NewMessageDialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  ChatThreadSkeleton,
  InboxSkeleton,
  MapSkeleton,
} from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  formatRelativeDayLabel,
  formatRideDate,
  formatRideTime24,
} from '@/lib/i18n';
import { fetchRealRoadRoute } from '@/lib/route-client';
import {
  dispatchAppNotification,
  getBrowserNotificationState,
  requestDeviceNotificationPermission,
  type BrowserNotificationState,
} from '@/lib/notifications';
import { subscribeToConversationLive } from '@/lib/realtime-chat';
import type { PublicAuthor } from '@/components/types';
import { cn } from '@/lib/utils';

const MAX_MESSAGE_LEN = 1000;

type InboxFilterKey =
  | 'all'
  | 'unread'
  | 'action_needed'
  | 'driver'
  | 'passenger';

interface PendingOutgoingMessage {
  tempId: string;
  convId: number;
  body: string;
  status: 'sending' | 'failed';
}

export function MessagesView() {
  const router = useAppRouter();
  const searchParams = useSearchParams();
  const { t, locale, theme } = useThemeLocale();
  const {
    currentUser,
    sessionReady,
    conversations,
    blockedUsers,
    myOffers,
    bookings,
    refreshMessages,
    refreshAll,
  } = useRideMateStore();
  const { pushToast } = useToast();
  const api = getApiClient();

  const [inboxFilter, setInboxFilter] = useState<InboxFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newMessageOpen, setNewMessageOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [inspectorInlineOpen, setInspectorInlineOpen] = useState(true);
  const [inspectorSheetOpen, setInspectorSheetOpen] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<number | null>(null);
  const [editingBody, setEditingBody] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState<number | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [notifState, setNotifState] = useState<BrowserNotificationState>(() =>
    getBrowserNotificationState()
  );

  const filterCounts = useMemo(() => {
    const counts: Record<InboxFilterKey, number> = {
      all: conversations.length,
      unread: 0,
      action_needed: 0,
      driver: 0,
      passenger: 0,
    };
    if (!currentUser) return counts;
    for (const conv of conversations) {
      const isDriverThread = conv.offer.authorId === currentUser.id;
      if (isDriverThread) counts.driver += 1;
      else counts.passenger += 1;
      if (isDriverThread && conv.booking?.status === 'pending') {
        counts.action_needed += 1;
      }
      if ((conv.unreadCount ?? 0) > 0) {
        counts.unread += 1;
      }
    }
    return counts;
  }, [conversations, currentUser]);

  const totalUnread = useMemo(
    () =>
      conversations.reduce(
        (sum, conv) => sum + (conv.unreadCount ?? 0),
        0
      ),
    [conversations]
  );

  useEffect(() => {
    const syncNotif = () => setNotifState(getBrowserNotificationState());
    syncNotif();
    window.addEventListener('ridemate-notif-pref-changed', syncNotif);
    return () =>
      window.removeEventListener('ridemate-notif-pref-changed', syncNotif);
  }, []);

  const handleEnableDeviceNotifications = async () => {
    const next = await requestDeviceNotificationPermission();
    setNotifState(next);
    if (next === 'granted') {
      pushToast({
        message: t.profile.notificationsSection.enabledToast,
        variant: 'success',
      });
    }
  };

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (currentUser) {
        const isDriverThread = conv.offer.authorId === currentUser.id;
        if (inboxFilter === 'driver' && !isDriverThread) return false;
        if (inboxFilter === 'passenger' && isDriverThread) return false;
        if (
          inboxFilter === 'action_needed' &&
          !(isDriverThread && conv.booking?.status === 'pending')
        ) {
          return false;
        }
        if (inboxFilter === 'unread' && (conv.unreadCount ?? 0) === 0) {
          return false;
        }
      }
      if (!q) return true;
      return (
        conv.peer.firstName.toLowerCase().includes(q) ||
        conv.peer.schoolName.toLowerCase().includes(q) ||
        conv.offer.departure.toLowerCase().includes(q) ||
        conv.offer.destination.toLowerCase().includes(q) ||
        (conv.lastMessage?.body.toLowerCase().includes(q) ?? false)
      );
    });
  }, [conversations, currentUser, inboxFilter, searchQuery]);

  const initialConvParam = Number(searchParams.get('c') ?? '0') || null;
  const [selectionOverride, setSelectionOverride] = useState<{
    param: number | null;
    id: number | null;
  } | null>(null);

  const selectedId =
    selectionOverride && selectionOverride.param === initialConvParam
      ? selectionOverride.id
      : (initialConvParam ??
        filteredConversations[0]?.id ??
        conversations[0]?.id ??
        null);

  const setSelectedId = useCallback(
    (id: number | null) => {
      setSelectionOverride({ param: initialConvParam, id });
    },
    [initialConvParam]
  );

  const [threadState, setThreadState] = useState<{
    convId: number;
    messages: ChatMessage[];
    isBlocked: boolean;
    error: string | null;
  } | null>(null);
  const messages = useMemo(
    () => (threadState?.convId === selectedId ? threadState.messages : []),
    [threadState, selectedId]
  );
  const isBlocked =
    threadState?.convId === selectedId ? threadState.isBlocked : false;
  const threadError =
    threadState?.convId === selectedId ? threadState.error : null;
  const loadingThread =
    Boolean(currentUser && selectedId) && threadState?.convId !== selectedId;

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingMessages, setPendingMessages] = useState<
    PendingOutgoingMessage[]
  >([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockedModalOpen, setBlockedModalOpen] = useState(false);
  const [unblockBusyId, setUnblockBusyId] = useState<number | null>(null);

  const [inspectorRouteState, setInspectorRouteState] = useState<{
    offerId: number;
    route: PlannedRouteSummary | null;
  } | null>(null);
  const [liveStatusState, setLiveStatusState] = useState<{
    convId: number;
    live: boolean;
  } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSeqRef = useRef(0);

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

  const vehicleLabel = useMemo(() => {
    const joined = [
      activeOfferObj?.vehicleModel || currentUser?.vehicleModel,
      activeOfferObj?.vehicleColor || currentUser?.vehicleColor,
    ]
      .filter(Boolean)
      .join(' ');
    return joined || t.offers.vehicleLabel;
  }, [
    activeOfferObj?.vehicleColor,
    activeOfferObj?.vehicleModel,
    currentUser?.vehicleColor,
    currentUser?.vehicleModel,
    t.offers.vehicleLabel,
  ]);

  const quickChipTemplates = useMemo(
    () =>
      t.messages
        .templatesByRole(activeIsDriverThread, vehicleLabel)
        .flatMap((g) => g.items)
        .slice(0, 4),
    [t.messages, activeIsDriverThread, vehicleLabel]
  );

  const activePendingMessages = useMemo(
    () => pendingMessages.filter((p) => p.convId === selectedId),
    [pendingMessages, selectedId]
  );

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
        await api.markConversationRead(convId).catch(() => {});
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
        await api.markConversationRead(selectedId).catch(() => {});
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

  // Responsive 4s fallback refresh when WebSocket realtime is not active (e.g. VPS PostgreSQL)
  const isRealtimeActive = Boolean(
    liveStatusState?.convId === selectedId && liveStatusState.live
  );
  useEffect(() => {
    if (!currentUser || !selectedId || isRealtimeActive) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      void api
        .getMessages(selectedId)
        .then((res) => {
          let incomingMsg: ChatMessage | null = null;
          setThreadState((prev) => {
            if (!prev || prev.convId !== selectedId) return prev;
            const prevMaxId = prev.messages.reduce(
              (max, m) => (m.id > max ? m.id : max),
              0
            );
            const newest = res.messages[res.messages.length - 1];
            if (
              newest &&
              newest.id > prevMaxId &&
              newest.senderId !== currentUser.id
            ) {
              incomingMsg = newest;
            }
            return {
              ...prev,
              messages: res.messages,
              isBlocked: res.isBlocked,
            };
          });
          if (incomingMsg) {
            const msg = incomingMsg as ChatMessage;
            const preview =
              msg.body.length > 70 ? `${msg.body.slice(0, 67)}…` : msg.body;
            pushToast({
              message: t.messages.newMessageToast(msg.senderFirstName, preview),
              variant: 'info',
            });
            void dispatchAppNotification({
              title: `${msg.senderFirstName} · RideMate CSSDA`,
              body: preview,
              tag: `conv-${selectedId}-${msg.id}`,
            });
            void api
              .markConversationRead(selectedId)
              .catch(() => {})
              .then(() => refreshMessages());
          }
        })
        .catch(() => {});
    }, 4000);
    return () => window.clearInterval(timer);
  }, [api, currentUser, selectedId, isRealtimeActive, pushToast, refreshMessages, t.messages]);

  // Live Neon Realtime subscription for the active conversation (degrades cleanly if unconfigured)
  useEffect(() => {
    if (
      !currentUser ||
      !selectedId ||
      !activeConversation ||
      !api.getRealtimeConversationSubscription
    ) {
      return;
    }

    const participantsById = new Map<number, PublicAuthor>([
      [
        currentUser.id,
        {
          id: currentUser.id,
          firstName: currentUser.firstName,
          schoolName: currentUser.schoolName ?? 'CSSDA',
          avatarUrl: currentUser.avatarUrl ?? null,
          emailVerified: currentUser.emailVerified,
        },
      ],
      [activeConversation.peer.id, activeConversation.peer],
    ]);

    const convId = selectedId;
    const getSealed = () => api.getRealtimeConversationSubscription!(convId);

    return subscribeToConversationLive({
      getSealed,
      participantsById,
      onStatus: (status) => {
        setLiveStatusState({ convId, live: status === 'live' });
      },
      onMessages: (liveMessages) => {
        setThreadState((prev) => {
          const hadCount = prev?.convId === convId ? prev.messages.length : 0;
          const latest = liveMessages[liveMessages.length - 1];
          if (
            liveMessages.length > hadCount &&
            latest &&
            latest.senderId !== currentUser.id
          ) {
            void api.markConversationRead(convId).then(() => refreshMessages());
          }
          return {
            convId,
            messages: liveMessages,
            isBlocked: prev?.convId === convId ? prev.isBlocked : false,
            error: null,
          };
        });
      },
    });
  }, [currentUser, selectedId, activeConversation, api, refreshMessages]);

  useEffect(() => {
    const offer = activeConversation?.offer;
    if ((!inspectorInlineOpen && !inspectorSheetOpen) || !offer) return;
    let cancelled = false;
    void fetchRealRoadRoute({
      originLabel: offer.departure,
      destinationLabel: offer.destination,
      originLat: offer.departureLat,
      originLng: offer.departureLng,
      destinationLat: offer.destinationLat,
      destinationLng: offer.destinationLng,
    }).then((route) => {
      if (!cancelled) {
        setInspectorRouteState({ offerId: offer.id, route });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [inspectorInlineOpen, inspectorSheetOpen, activeConversation?.offer]);

  // Keep internal chat panel scrolled to bottom without moving the outer page
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, activePendingMessages.length, selectedId]);

  // Smoothly auto-resize chat composer as message grows
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [draft]);

  const sendMessageText = useCallback(
    async (rawText: string, retryTempId?: string) => {
      if (!activeConversation) return;
      const text = rawText.trim();
      if (!text) return;

      const convId = activeConversation.id;
      const tempId =
        retryTempId ?? `temp-${(pendingSeqRef.current += 1)}`;

      setSending(true);
      setSendError(null);
      setPendingMessages((prev) => {
        const exists = prev.some((p) => p.tempId === tempId);
        if (exists) {
          return prev.map((p) =>
            p.tempId === tempId ? { ...p, status: 'sending' } : p
          );
        }
        return [...prev, { tempId, convId, body: text, status: 'sending' }];
      });

      if (!retryTempId && rawText === draft) {
        setDraft('');
      }

      try {
        const res = await api.sendMessage(convId, text);
        setPendingMessages((prev) => prev.filter((p) => p.tempId !== tempId));
        setThreadState((prev) => ({
          convId,
          messages: [
            ...(prev?.convId === convId ? prev.messages : []),
            res.message,
          ],
          isBlocked: prev?.isBlocked ?? false,
          error: null,
        }));
        pushToast({
          message: t.messages.messageSentToast(activeConversation.peer.firstName),
          variant: 'success',
        });
        // Immediately refresh authoritative thread, inbox list, and router state
        const [freshThread] = await Promise.allSettled([
          api.getMessages(convId),
          refreshMessages(),
        ]);
        if (freshThread.status === 'fulfilled') {
          setThreadState({
            convId,
            messages: freshThread.value.messages,
            isBlocked: freshThread.value.isBlocked,
            error: null,
          });
        }
        router.refresh();
      } catch (err) {
        const apiErr = err as ApiError;
        setPendingMessages((prev) =>
          prev.map((p) =>
            p.tempId === tempId ? { ...p, status: 'failed' } : p
          )
        );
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
    },
    [activeConversation, api, draft, pushToast, refreshMessages, router, t]
  );

  const handleInsertTemplate = (text: string) => {
    setDraft(text);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (draft.trim() && !sending) {
        void sendMessageText(draft);
      }
    }
  };

  const handleBlockPeer = async () => {
    if (!activeConversation) return;
    setBlockBusy(true);
    try {
      await api.blockUser(activeConversation.peer.id);
      setThreadState(null);
      setSelectionOverride(null);
      setBlockOpen(false);
      await refreshAll();
      pushToast({ message: t.offers.blockConfirmAction, variant: 'info' });
    } finally {
      setBlockBusy(false);
    }
  };

  const handleUnblockUser = async (target: { id: number; firstName: string }) => {
    setUnblockBusyId(target.id);
    try {
      await api.unblockUser(target.id);
      await refreshAll();
      if (activeConversation?.peer.id === target.id) {
        await loadThread(activeConversation.id);
      }
      pushToast({
        message: t.messages.unblockToast(target.firstName),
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
      setUnblockBusyId(null);
    }
  };

  const isPeerBlockedByMe = useMemo(
    () =>
      Boolean(
        activeConversation &&
          blockedUsers.some((b) => b.id === activeConversation.peer.id)
      ),
    [activeConversation, blockedUsers]
  );

  const handleSaveEditMessage = async (messageId: number) => {
    if (!activeConversation) return;
    const trimmed = editingBody.trim();
    if (!trimmed || editBusy) return;
    setEditBusy(true);
    try {
      const res = await api.editMessage(
        activeConversation.id,
        messageId,
        trimmed
      );
      setThreadState((prev) =>
        prev
          ? {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === messageId ? res.message : m
              ),
            }
          : prev
      );
      setEditingMessageId(null);
      setEditingBody('');
      pushToast({ message: t.messages.messageUpdatedToast, variant: 'success' });
      await refreshMessages();
    } catch {
      pushToast({ message: t.errors.networkAction, variant: 'error' });
    } finally {
      setEditBusy(false);
    }
  };

  const handleConfirmDeleteMessage = async () => {
    if (!activeConversation || deletingMessageId === null) return;
    const targetId = deletingMessageId;
    setDeleteBusy(true);
    try {
      const res = await api.deleteMessage(activeConversation.id, targetId);
      setThreadState((prev) =>
        prev
          ? {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === targetId ? res.message : m
              ),
            }
          : prev
      );
      setDeletingMessageId(null);
      pushToast({ message: t.messages.messageDeletedToast, variant: 'info' });
      await refreshMessages();
    } catch {
      pushToast({ message: t.errors.networkAction, variant: 'error' });
    } finally {
      setDeleteBusy(false);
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

  const loadingInspectorRoute = Boolean(
    activeConversation &&
      inspectorRouteState?.offerId !== activeConversation.offer.id
  );

  const inspectorBody = activeConversation ? (
    <>
      <div className="shrink-0 overflow-hidden rounded-[var(--radius-container)]">
        {loadingInspectorRoute ? (
          <MapSkeleton className="h-44" />
        ) : (
          <RouteStudioMap
            route={inspectorRouteState?.route ?? null}
            theme={theme}
            t={t}
            heightClass="h-44"
            showLiveControls={false}
          />
        )}
      </div>

      <div className="mt-4 space-y-3">
        <div className="rounded-[var(--radius-control)] border border-border bg-bg p-3">
          <div className="flex items-stretch gap-2.5">
            <div
              className="flex flex-col items-center py-1"
              aria-hidden="true"
            >
              <span className="h-2 w-2 rounded-full border-2 border-ink bg-surface" />
              <span className="my-1 w-px flex-1 bg-border" />
              <span className="h-2 w-2 rounded-full bg-brand" />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5 text-xs">
              <p className="font-semibold text-ink">
                {activeConversation.offer.departure}
              </p>
              <p className="font-medium text-ink-soft">
                {activeConversation.offer.destination}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-border pt-2.5 font-mono text-[11px] text-ink-soft tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3 text-brand" aria-hidden="true" />
              {formatRideDate(activeConversation.offer.departureTime, locale)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-brand" aria-hidden="true" />
              {formatRideTime24(activeConversation.offer.departureTime, locale)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3" aria-hidden="true" />
              {t.offers.seatsLabel(activeConversation.offer.seats)}
            </span>
          </div>
        </div>

        {/* Peer Trust Card */}
        <Link
          href={`/drivers/${activeConversation.peer.id}`}
          className="flex items-center gap-2.5 rounded-[var(--radius-control)] border border-border bg-bg p-3 transition-colors duration-150 hover:border-brand/50"
        >
          <Avatar size="sm">
            {activeConversation.peer.avatarUrl && (
              <AvatarImage
                src={activeConversation.peer.avatarUrl}
                alt={activeConversation.peer.firstName}
              />
            )}
            <AvatarFallback className="bg-surface-muted font-mono text-xs font-semibold">
              {activeConversation.peer.firstName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ink">
              {activeConversation.peer.firstName}
            </p>
            <p className="truncate text-[11px] text-ink-soft">
              {activeConversation.peer.schoolName}
              {activeConversation.peer.rating != null && (
                <>
                  {' · '}
                  <Star
                    className="mb-0.5 inline h-3 w-3 text-brand"
                    fill="currentColor"
                    aria-hidden="true"
                  />{' '}
                  {activeConversation.peer.rating.toFixed(1)}
                </>
              )}
            </p>
          </div>
        </Link>

        <div className="space-y-2 pt-1">
          <Link
            href={`/trajets/${activeConversation.offer.id}`}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-bg px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-muted"
          >
            <span>{t.messages.openRidePageCta}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          {activeIsDriverThread && (
            <Link
              href={`/my-offers/${activeConversation.offer.id}/live`}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-brand/10 px-3 text-xs font-medium text-brand transition-colors duration-150 hover:bg-brand/15"
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.driver.commandCenter.nextDepartureLiveCta}</span>
            </Link>
          )}
        </div>
      </div>
    </>
  ) : null;

  return (
    <div className="flex min-h-0 flex-1 w-full min-w-0 flex-col overflow-hidden bg-bg @container/messages">
      {!sessionReady ? (
        <div className="flex-1 overflow-hidden p-4">
          <div className="h-full rounded-[var(--radius-container)] border border-border bg-surface">
            <InboxSkeleton />
          </div>
        </div>
      ) : conversations.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4">
          <div className="w-full max-w-[540px]">
            <EmptyState
              variant="first-run"
              title={t.messages.emptyTitle}
              body={t.messages.emptyBody}
              actionLabel={t.messages.newMessageCta}
              onAction={() => setNewMessageOpen(true)}
              secondaryActionLabel={t.messages.emptyCta}
              onSecondaryAction={() => router.push('/trajets')}
            />
          </div>
          {blockedUsers.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="compact"
              onClick={() => setBlockedModalOpen(true)}
              className="gap-1.5"
            >
              <Ban className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
              <span>
                {t.messages.blockedManageLabel} ({blockedUsers.length})
              </span>
            </Button>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Inbox Column */}
          <aside
            className={cn(
              'flex w-full shrink-0 flex-col border-r border-border bg-surface @min-[760px]/messages:w-72 @min-[1180px]/messages:w-80',
              selectedId !== null && 'hidden @min-[760px]/messages:flex'
            )}
          >
            {/* Inbox Header + New Message CTA */}
            <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate font-display text-lg font-bold text-ink">
                  {t.messages.heading}
                </h1>
                {totalUnread > 0 && (
                  <Badge variant="brand" className="shrink-0 font-mono text-[11px]">
                    {t.messages.unreadBadge(totalUnread)}
                  </Badge>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {blockedUsers.length > 0 && (
                  <Tooltip content={t.messages.blockedManageTitle} side="bottom">
                    <Button
                      type="button"
                      variant="outline"
                      size="compact"
                      aria-label={t.messages.blockedManageTitle}
                      onClick={() => setBlockedModalOpen(true)}
                      className="shrink-0 gap-1"
                    >
                      <Ban className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                      <span className="font-mono text-[11px] tabular-nums">
                        {blockedUsers.length}
                      </span>
                    </Button>
                  </Tooltip>
                )}
                {notifState === 'default' && (
                  <Tooltip
                    content={t.messages.enableNotificationsTooltip}
                    side="bottom"
                  >
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={t.messages.enableNotificationsTooltip}
                      onClick={() => void handleEnableDeviceNotifications()}
                    >
                      <Bell className="h-3.5 w-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  </Tooltip>
                )}
                <Tooltip content={t.messages.newMessageCta} side="bottom">
                  <Button
                    type="button"
                    variant="primary"
                    size="compact"
                    onClick={() => setNewMessageOpen(true)}
                    className="shrink-0 gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    <span>{t.messages.newMessageCta}</span>
                  </Button>
                </Tooltip>
              </div>
            </div>

            {/* Instant Search */}
            <div className="border-b border-border px-3 py-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.messages.searchPlaceholder}
                  className="h-8 rounded-[var(--radius-control)] border-border bg-bg pr-7 pl-8 text-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label={t.offers.clearFilters}
                    onClick={() => setSearchQuery('')}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-ink-soft hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Single-line Scrollable Role & Status Filters */}
            <div className="no-scrollbar flex flex-nowrap items-center gap-1 overflow-x-auto border-b border-border px-3 py-2">
              {(
                [
                  { id: 'all', label: t.driver.inboxFilters.all },
                  { id: 'unread', label: t.driver.inboxFilters.unread },
                  {
                    id: 'action_needed',
                    label: t.driver.inboxFilters.actionNeeded,
                  },
                  { id: 'driver', label: t.driver.inboxFilters.driver },
                  { id: 'passenger', label: t.driver.inboxFilters.passenger },
                ] as const
              ).map((tab) => {
                const count = filterCounts[tab.id];
                const active = inboxFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setInboxFilter(tab.id)}
                    className={cn(
                      'relative inline-flex h-7 shrink-0 items-center overflow-hidden whitespace-nowrap rounded-full px-2.5 text-xs font-medium transition-[transform,color] duration-150 active:scale-[0.96]',
                      active ? 'text-brand-fg' : 'bg-bg text-ink-soft hover:text-ink'
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="messages-filter-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 520,
                          damping: 36,
                        }}
                        className="absolute inset-0 rounded-full bg-brand"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <span>{tab.label}</span>
                      {count > 0 && tab.id !== 'all' && (
                        <span
                          className={cn(
                            'rounded-full px-1 font-mono text-[10px] tabular-nums',
                            active
                              ? 'bg-brand-fg/20 text-brand-fg'
                              : 'bg-surface-muted text-ink'
                          )}
                        >
                          {count}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Conversation List */}
            <ul className="flex-1 divide-y divide-border overflow-y-auto">
              {filteredConversations.length === 0 ? (
                <li className="space-y-2.5 px-4 py-8 text-center text-xs text-ink-soft">
                  <p>{t.messages.emptyTitle}</p>
                  {(inboxFilter !== 'all' || searchQuery.trim().length > 0) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="compact"
                      onClick={() => {
                        setInboxFilter('all');
                        setSearchQuery('');
                      }}
                    >
                      {t.offers.clearFilters}
                    </Button>
                  )}
                </li>
              ) : (
                filteredConversations.map((conv) => {
                  const active = conv.id === selectedId;
                  const hasUnread = (conv.unreadCount ?? 0) > 0;
                  const timeIso = conv.lastMessage?.sentAt ?? conv.createdAt;

                  return (
                    <li key={conv.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(conv.id)}
                        className={cn(
                          'relative flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-[transform,background-color] duration-150 active:scale-[0.99]',
                          active ? 'bg-brand/8' : 'hover:bg-surface-muted/60'
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="messages-active-conv"
                            transition={{
                              type: 'spring',
                              stiffness: 520,
                              damping: 36,
                            }}
                            className="pointer-events-none absolute top-1.5 bottom-1.5 left-0 w-[2.5px] rounded-full bg-brand"
                            aria-hidden="true"
                          />
                        )}
                        <Avatar size="sm" className="mt-0.5 shrink-0">
                          {conv.peer.avatarUrl && (
                            <AvatarImage
                              src={conv.peer.avatarUrl}
                              alt={conv.peer.firstName}
                            />
                          )}
                          <AvatarFallback className="bg-surface-muted font-mono text-[11px] font-semibold text-ink">
                            {conv.peer.firstName.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-ink">
                              {hasUnread && (
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full bg-brand"
                                  aria-label={t.messages.unreadBadge(
                                    conv.unreadCount ?? 1
                                  )}
                                />
                              )}
                              <span className="truncate">
                                {conv.peer.firstName}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-soft">
                              {formatRideTime24(timeIso, locale)}
                            </span>
                          </div>

                          <p className="truncate text-[11px] font-medium text-ink-soft">
                            {conv.offer.departure} → {conv.offer.destination}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <p className="truncate text-xs text-ink-soft">
                              {conv.lastMessage?.deletedAt
                                ? t.messages.deletedPlaceholder
                                : (conv.lastMessage?.body ?? '')}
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
                                className="shrink-0 px-1.5 py-0 text-[10px]"
                              >
                                {t.booking.statusBadge[conv.booking.status]}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </aside>

          {/* Center Thread Column */}
          <section
            className={cn(
              'flex min-w-0 flex-1 flex-col bg-bg',
              selectedId === null && 'hidden @min-[760px]/messages:flex'
            )}
          >
            {!activeConversation ? (
              <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-ink-soft">
                {t.messages.selectConversation}
              </div>
            ) : (
              <>
                {/* Sticky Compact Thread Header */}
                <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 sm:px-4">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Tooltip content={t.messages.backToInbox} side="bottom">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t.messages.backToInbox}
                        onClick={() => setSelectedId(null)}
                        className="@min-[760px]/messages:hidden"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </Tooltip>

                    <Avatar size="sm" className="shrink-0">
                      {activeConversation.peer.avatarUrl && (
                        <AvatarImage
                          src={activeConversation.peer.avatarUrl}
                          alt={activeConversation.peer.firstName}
                        />
                      )}
                      <AvatarFallback className="bg-surface-muted font-mono text-[11px] font-semibold text-ink">
                        {activeConversation.peer.firstName
                          .slice(0, 2)
                          .toUpperCase()}
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Link
                          href={`/drivers/${activeConversation.peer.id}`}
                          className="shrink-0 text-sm font-semibold text-ink hover:text-brand hover:underline"
                        >
                          {activeConversation.peer.firstName}
                        </Link>
                        <span className="hidden min-w-0 truncate text-xs text-ink-soft sm:inline">
                          · {activeConversation.peer.schoolName}
                        </span>
                        {liveStatusState?.convId === selectedId &&
                          liveStatusState.live && (
                            <Tooltip content={t.messages.liveConnectedTooltip} side="bottom">
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-success/30 bg-success/10 px-1.5 py-0.5 text-[10px] font-medium text-success">
                                <span
                                  className="size-1.5 rounded-full bg-success"
                                  aria-hidden="true"
                                />
                                <span>{t.messages.liveConnectedBadge}</span>
                              </span>
                            </Tooltip>
                          )}
                      </div>
                      <Link
                        href={`/trajets/${activeConversation.offer.id}`}
                        className="flex max-w-full items-center gap-1 truncate text-[11px] text-ink-soft hover:text-brand hover:underline"
                      >
                        <Calendar
                          className="h-3 w-3 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {activeConversation.offer.departure} →{' '}
                          {activeConversation.offer.destination} ·{' '}
                          {formatRideDate(
                            activeConversation.offer.departureTime,
                            locale
                          )}
                        </span>
                        <ExternalLink
                          className="h-2.5 w-2.5 shrink-0"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  </div>

                  {/* Action Toolbar with Tooltips */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    {notifState === 'default' && (
                      <Tooltip
                        content={t.messages.enableNotificationsTooltip}
                        side="bottom"
                      >
                        <Button
                          variant="outline"
                          size="icon-sm"
                          aria-label={t.messages.enableNotificationsTooltip}
                          onClick={() => void handleEnableDeviceNotifications()}
                        >
                          <Bell
                            className="h-3.5 w-3.5 text-brand"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </Button>
                      </Tooltip>
                    )}
                    {activeIsDriverThread &&
                      activeOfferObj &&
                      activeAcceptedPassengers.length > 0 && (
                        <Tooltip
                          content={t.driver.commandCenter.broadcastCta}
                          side="bottom"
                        >
                          <Button
                            variant="outline"
                            size="compact"
                            onClick={() => setBroadcastOpen(true)}
                          >
                            <Megaphone
                              className="h-3.5 w-3.5 text-brand"
                              aria-hidden="true"
                            />
                            <span className="hidden sm:inline">
                              {t.driver.commandCenter.broadcastCta}
                            </span>
                          </Button>
                        </Tooltip>
                      )}

                    <Tooltip
                      content={t.messages.inspectorToggleTooltip}
                      side="bottom"
                    >
                      <Button
                        variant={inspectorInlineOpen ? 'secondary' : 'outline'}
                        size="icon-sm"
                        aria-pressed={inspectorInlineOpen}
                        aria-label={t.messages.inspectorToggleTooltip}
                        onClick={() => setInspectorInlineOpen((prev) => !prev)}
                        className="hidden @min-[1060px]/messages:inline-flex"
                      >
                        <PanelRight className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </Tooltip>

                    <Tooltip
                      content={t.messages.inspectorToggleTooltip}
                      side="bottom"
                    >
                      <Button
                        variant={inspectorSheetOpen ? 'secondary' : 'outline'}
                        size="icon-sm"
                        aria-pressed={inspectorSheetOpen}
                        aria-label={t.messages.inspectorToggleTooltip}
                        onClick={() => setInspectorSheetOpen(true)}
                        className="inline-flex @min-[1060px]/messages:hidden"
                      >
                        <PanelRight className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </Tooltip>

                    <Tooltip content={t.messages.reportMessage} side="bottom">
                      <Link
                        href={`/report?type=message&targetId=${messages[messages.length - 1]?.id ?? activeConversation.id}&authorId=${activeConversation.peer.id}&authorName=${encodeURIComponent(activeConversation.peer.firstName)}&next=${encodeURIComponent(`/messages?c=${activeConversation.id}`)}`}
                        aria-label={t.messages.reportMessage}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border bg-bg text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink sm:w-auto sm:gap-1.5 sm:px-2.5 sm:text-xs sm:font-medium"
                      >
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden 2xl:inline">
                          {t.messages.reportMessage}
                        </span>
                      </Link>
                    </Tooltip>

                    {isBlocked ? (
                      isPeerBlockedByMe && (
                        <Button
                          variant="outline"
                          size="compact"
                          loading={unblockBusyId === activeConversation.peer.id}
                          onClick={() =>
                            void handleUnblockUser({
                              id: activeConversation.peer.id,
                              firstName: activeConversation.peer.firstName,
                            })
                          }
                        >
                          {t.profile.unblockButton}
                        </Button>
                      )
                    ) : (
                      <Tooltip content={t.messages.blockPerson} side="bottom">
                        <Button
                          variant="destructiveOutline"
                          size="icon-sm"
                          aria-label={t.messages.blockPerson}
                          onClick={() => setBlockOpen(true)}
                          className="sm:w-auto sm:gap-1.5 sm:px-2.5"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden 2xl:inline">
                            {t.messages.blockPerson}
                          </span>
                        </Button>
                      </Tooltip>
                    )}
                  </div>
                </div>

                {/* Live Contextual Booking Status Card */}
                {activeConversation.booking && (
                  <div className="shrink-0 border-b border-border bg-surface/60 px-3 py-2 sm:px-4">
                    <BookingStatusCard
                      booking={activeConversation.booking}
                      departureTime={activeConversation.offer.departureTime}
                      peerName={activeConversation.peer.firstName}
                      onUpdated={() => loadThread(activeConversation.id)}
                    />
                  </div>
                )}

                {/* Internal Scrollable Messages Feed */}
                <div
                  ref={scrollContainerRef}
                  className="flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3.5 sm:px-5"
                >
                  {threadError && (
                    <ErrorBanner
                      whatHappened={t.errors.whatHappenedDefault}
                      whatToDo={threadError}
                      retryLabel={t.errors.retryButton}
                      onRetry={() => void loadThread(activeConversation.id)}
                    />
                  )}

                  {isBlocked ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-12 text-center">
                      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-danger">
                        <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p className="max-w-sm text-sm text-ink-soft">
                        {t.messages.blockedThreadHidden}
                      </p>
                    </div>
                  ) : loadingThread && messages.length === 0 ? (
                    <ChatThreadSkeleton />
                  ) : (
                    <AnimatePresence initial={false}>
                      {messages.map((msg, idx) => {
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
                              <div className="flex items-center justify-center py-1.5">
                                <span className="rounded-full bg-surface-muted px-3 py-0.5 text-[11px] font-medium text-ink-soft">
                                  {currentDay}
                                </span>
                              </div>
                            )}

                            {isSystem ? (
                              <div className="flex justify-center py-0.5">
                                <p className="max-w-md rounded-[var(--radius-control)] border border-border bg-surface px-3.5 py-1.5 text-center text-xs font-medium text-ink-soft">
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
                              <motion.div
                                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                transition={{ duration: 0.16, ease: 'easeOut' }}
                                className={cn(
                                  'group/msg flex flex-col',
                                  isMine ? 'items-end' : 'items-start'
                                )}
                              >
                                {msg.deletedAt ? (
                                  <div className="max-w-[82%] rounded-[var(--radius-container)] border border-dashed border-border bg-surface/60 px-3.5 py-2 text-xs italic text-ink-soft sm:max-w-[70%]">
                                    {t.messages.deletedPlaceholder}
                                  </div>
                                ) : editingMessageId === msg.id ? (
                                  <div className="w-full max-w-[88%] space-y-2 rounded-[var(--radius-container)] border border-brand/40 bg-surface p-2.5 sm:max-w-[72%]">
                                    <textarea
                                      rows={2}
                                      maxLength={MAX_MESSAGE_LEN}
                                      value={editingBody}
                                      onChange={(e) =>
                                        setEditingBody(e.target.value)
                                      }
                                      className="min-h-[56px] w-full resize-none rounded-[var(--radius-control)] border border-border bg-bg px-3 py-2 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:text-sm"
                                    />
                                    <div className="flex items-center justify-end gap-1.5">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="compact"
                                        disabled={editBusy}
                                        onClick={() => {
                                          setEditingMessageId(null);
                                          setEditingBody('');
                                        }}
                                      >
                                        {t.messages.cancelEditButton}
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="primary"
                                        size="compact"
                                        loading={editBusy}
                                        disabled={!editingBody.trim() || editBusy}
                                        onClick={() =>
                                          void handleSaveEditMessage(msg.id)
                                        }
                                      >
                                        {t.messages.saveEditButton}
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <div
                                    className={cn(
                                      'max-w-[82%] rounded-[var(--radius-container)] px-3.5 py-2 text-sm leading-relaxed sm:max-w-[70%]',
                                      isMine
                                        ? 'bg-brand text-brand-fg'
                                        : 'border border-border bg-surface text-ink'
                                    )}
                                  >
                                    <p className="whitespace-pre-wrap break-words">
                                      {msg.body}
                                    </p>
                                  </div>
                                )}

                                <div className="mt-1 flex items-center gap-1.5 px-1 font-mono text-[11px] text-ink-soft tabular-nums">
                                  <span>{formatRideTime24(msg.sentAt, locale)}</span>
                                  {msg.editedAt && !msg.deletedAt && (
                                    <span className="font-sans text-[10px] italic">
                                      · {t.messages.editedBadge}
                                    </span>
                                  )}
                                  {isMine && !msg.deletedAt && (
                                    <Check
                                      className="h-3 w-3 text-brand"
                                      strokeWidth={2}
                                      aria-label={t.messages.statusSent}
                                    />
                                  )}
                                  {isMine &&
                                    !msg.deletedAt &&
                                    editingMessageId !== msg.id && (
                                      <span className="ml-1 inline-flex items-center gap-0.5">
                                        <Tooltip
                                          content={t.messages.editTooltip}
                                          side="top"
                                        >
                                          <button
                                            type="button"
                                            aria-label={t.messages.editTooltip}
                                            onClick={() => {
                                              setEditingMessageId(msg.id);
                                              setEditingBody(msg.body);
                                            }}
                                            className="inline-flex h-6 w-6 items-center justify-center rounded text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink"
                                          >
                                            <Pencil
                                              className="h-3 w-3"
                                              strokeWidth={1.75}
                                              aria-hidden="true"
                                            />
                                          </button>
                                        </Tooltip>
                                        <Tooltip
                                          content={t.messages.deleteTooltip}
                                          side="top"
                                        >
                                          <button
                                            type="button"
                                            aria-label={t.messages.deleteTooltip}
                                            onClick={() =>
                                              setDeletingMessageId(msg.id)
                                            }
                                            className="inline-flex h-6 w-6 items-center justify-center rounded text-ink-soft transition-colors hover:bg-danger/10 hover:text-danger"
                                          >
                                            <Trash2
                                              className="h-3 w-3"
                                              strokeWidth={1.75}
                                              aria-hidden="true"
                                            />
                                          </button>
                                        </Tooltip>
                                      </span>
                                    )}
                                </div>
                              </motion.div>
                            )}
                          </React.Fragment>
                        );
                      })}

                      {/* Optimistic Outgoing / Failed Messages */}
                      {activePendingMessages.map((pending) => (
                        <motion.div
                          key={pending.tempId}
                          initial={{ opacity: 0, y: 6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ duration: 0.16, ease: 'easeOut' }}
                          className="flex flex-col items-end"
                        >
                          <div
                            className={cn(
                              'max-w-[82%] rounded-[var(--radius-container)] px-3.5 py-2 text-sm leading-relaxed sm:max-w-[70%]',
                              pending.status === 'failed'
                                ? 'border border-danger bg-danger/10 text-ink'
                                : 'bg-brand/85 text-brand-fg'
                            )}
                          >
                            <p className="whitespace-pre-wrap break-words">
                              {pending.body}
                            </p>
                          </div>

                          <div className="mt-1 flex items-center gap-2 px-1 text-[11px]">
                            {pending.status === 'sending' ? (
                              <span className="inline-flex items-center gap-1 text-ink-soft">
                                <Spinner className="size-3" aria-hidden="true" />
                                <span>{t.messages.statusSending}</span>
                              </span>
                            ) : (
                              <>
                                <span className="inline-flex items-center gap-1 font-medium text-danger">
                                  <AlertCircle
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  {t.messages.statusFailed}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void sendMessageText(
                                      pending.body,
                                      pending.tempId
                                    )
                                  }
                                  className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
                                >
                                  <RotateCcw
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  {t.messages.retrySendCta}
                                </button>
                              </>
                            )}
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  )}
                </div>

                {/* Bottom Sticky Composer + Ready-to-Send Quick Templates */}
                <div className="shrink-0 border-t border-border bg-surface p-2.5 sm:p-3">
                  {isBlocked ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-bg p-3 text-sm text-ink-soft">
                      <div className="flex min-w-0 items-center gap-2">
                        <ShieldAlert
                          className="h-4 w-4 shrink-0 text-danger"
                          aria-hidden="true"
                        />
                        <span>{t.messages.blockedNotice}</span>
                      </div>
                      {isPeerBlockedByMe && (
                        <Button
                          type="button"
                          variant="outline"
                          size="compact"
                          loading={unblockBusyId === activeConversation.peer.id}
                          onClick={() =>
                            void handleUnblockUser({
                              id: activeConversation.peer.id,
                              firstName: activeConversation.peer.firstName,
                            })
                          }
                        >
                          {t.profile.unblockButton}
                        </Button>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void sendMessageText(draft);
                      }}
                      className="space-y-2"
                    >
                      {sendError && (
                        <p role="alert" className="text-xs font-medium text-danger">
                          {sendError}
                        </p>
                      )}

                      {/* 1-Line Scrollable Ready-to-Send Template Chips */}
                      <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
                        {quickChipTemplates.map((qr) => (
                          <div
                            key={qr}
                            className="inline-flex shrink-0 items-center rounded-full border border-border bg-bg p-0.5 transition-colors duration-150 hover:border-brand/50"
                          >
                            <Tooltip
                              content={t.messages.insertTemplateTooltip}
                              side="top"
                            >
                              <button
                                type="button"
                                onClick={() => handleInsertTemplate(qr)}
                                className="whitespace-nowrap px-2.5 py-1 text-xs font-medium text-ink-soft transition-[transform,color] duration-150 hover:text-ink active:scale-[0.96]"
                              >
                                {qr}
                              </button>
                            </Tooltip>
                            <Tooltip
                              content={t.messages.sendNowTooltip}
                              side="top"
                            >
                              <button
                                type="button"
                                disabled={sending}
                                aria-label={`${t.messages.sendNowTooltip}: ${qr}`}
                                onClick={() => void sendMessageText(qr)}
                                className="group/send inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand/10 text-brand transition-[transform,background-color,color] duration-150 hover:bg-brand hover:text-brand-fg active:scale-90 disabled:opacity-50"
                              >
                                <Send
                                  className="h-3 w-3 transition-transform duration-150 group-hover/send:translate-x-[1px] group-hover/send:-translate-y-[1px]"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                              </button>
                            </Tooltip>
                          </div>
                        ))}
                      </div>

                      {draft.length > 700 && (
                        <div className="flex justify-end px-1 font-mono text-[10px] tabular-nums text-ink-soft">
                          {MAX_MESSAGE_LEN - draft.length}
                        </div>
                      )}

                      <div className="flex min-w-0 items-end gap-2">
                        <MessageTemplatesPopover
                          isDriver={activeIsDriverThread}
                          vehicleLabel={vehicleLabel}
                          disabled={sending}
                          onInsert={handleInsertTemplate}
                          onSendNow={(txt) => void sendMessageText(txt)}
                        />

                        <label htmlFor="chat-compose" className="sr-only">
                          {t.messages.composeLabel}
                        </label>
                        <textarea
                          ref={textareaRef}
                          id="chat-compose"
                          rows={1}
                          maxLength={MAX_MESSAGE_LEN}
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={handleKeyDown}
                          placeholder={t.messages.composePlaceholder}
                          className="min-h-[44px] max-h-28 min-w-0 flex-1 resize-none rounded-[var(--radius-control)] border border-border bg-bg px-3 py-2.5 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[40px] sm:py-2 sm:text-sm"
                        />

                        <Tooltip content={t.messages.sendButton} side="top">
                          <Button
                            type="submit"
                            variant="primary"
                            size="icon"
                            disabled={!draft.trim() || sending}
                            aria-label={t.messages.sendButton}
                            className="h-11 w-11 shrink-0 sm:h-10 sm:w-10"
                          >
                            {sending ? (
                              <Spinner className="size-4" aria-hidden="true" />
                            ) : (
                              <Send className="h-4 w-4" aria-hidden="true" />
                            )}
                          </Button>
                        </Tooltip>
                      </div>
                    </form>
                  )}
                </div>
              </>
            )}
          </section>

          {/* Right Collapsible Ride Inspector Column (Wide container >= 1060px) */}
          {inspectorInlineOpen && activeConversation && (
            <aside
              aria-label={t.messages.inspectorTitle}
              className="hidden w-72 shrink-0 flex-col overflow-y-auto border-l border-border bg-surface p-4 @min-[1060px]/messages:flex @min-[1260px]/messages:w-80"
            >
              <div className="flex items-center justify-between gap-2 pb-3">
                <h2 className="text-xs font-semibold tracking-[0.05em] text-ink-soft uppercase">
                  {t.messages.inspectorTitle}
                </h2>
                <Tooltip content={t.messages.inspectorToggleTooltip} side="left">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t.messages.inspectorToggleTooltip}
                    onClick={() => setInspectorInlineOpen(false)}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Tooltip>
              </div>

              {inspectorBody}
            </aside>
          )}
        </div>
      )}

      {/* Slide-over Ride Inspector Sheet for Mobile & Compact/Sidebar-Open Viewports */}
      <Sheet
        open={inspectorSheetOpen && Boolean(activeConversation)}
        onOpenChange={setInspectorSheetOpen}
      >
        <SheetContent
          side="right"
          className="w-[330px] max-w-[92vw] overflow-y-auto bg-surface p-4"
        >
          <SheetHeader className="p-0 pb-3">
            <SheetTitle className="text-xs font-semibold tracking-[0.05em] text-ink-soft uppercase">
              {t.messages.inspectorTitle}
            </SheetTitle>
          </SheetHeader>
          {inspectorBody}
        </SheetContent>
      </Sheet>

      <NewMessageDialog
        open={newMessageOpen}
        onOpenChange={setNewMessageOpen}
        onConversationReady={async (convId) => {
          setSelectedId(convId);
          await loadThread(convId);
        }}
      />

      <DriverBroadcastSheet
        open={broadcastOpen}
        onOpenChange={setBroadcastOpen}
        offer={activeOfferObj}
        acceptedBookings={activeAcceptedPassengers}
        onSent={async () => {
          if (activeConversation) {
            await loadThread(activeConversation.id);
          }
        }}
      />

      <ConfirmDialog
        open={deletingMessageId !== null}
        onOpenChange={(next) => {
          if (!next) setDeletingMessageId(null);
        }}
        title={t.messages.deleteConfirmTitle}
        description={t.messages.deleteConfirmBody}
        confirmLabel={t.messages.deleteConfirmAction}
        cancelLabel={t.common.cancel}
        loading={deleteBusy}
        onConfirm={handleConfirmDeleteMessage}
      />

      {activeConversation && (
        <ConfirmDialog
          open={blockOpen}
          onOpenChange={setBlockOpen}
          title={t.offers.blockConfirmTitle(activeConversation.peer.firstName)}
          description={t.offers.blockConfirmBody(
            activeConversation.peer.firstName
          )}
          confirmLabel={t.offers.blockConfirmAction}
          cancelLabel={t.common.cancel}
          loading={blockBusy}
          onConfirm={handleBlockPeer}
        />
      )}

      <Dialog open={blockedModalOpen} onOpenChange={setBlockedModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t.messages.blockedManageTitle}</DialogTitle>
            <DialogDescription>
              {t.messages.blockedManageBody}
            </DialogDescription>
          </DialogHeader>
          {blockedUsers.length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-soft">
              {t.messages.blockedEmpty}
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto py-1">
              {blockedUsers.map((b) => (
                <li
                  key={b.id}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-bg px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {b.firstName}
                    </p>
                    <p className="truncate text-xs text-ink-soft">
                      {b.schoolName}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="compact"
                    loading={unblockBusyId === b.id}
                    onClick={() => void handleUnblockUser(b)}
                  >
                    {t.profile.unblockButton}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
