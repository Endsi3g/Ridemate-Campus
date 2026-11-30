'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Ban,
  Check,
  Clock,
  Flag,
  LogIn,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import type { Locale } from '../lib/ridemate-rules';
import {
  formatRideDate,
  formatRideTime24,
  type Translations,
} from '../lib/i18n';
import { fetchRealRoadRoute } from '../lib/route-client';
import type {
  ChatMessage,
  ConversationSummary,
  RideOffer,
  UserProfile,
} from './types';

function buildDemoConversations(locale: Locale): {
  conversations: ConversationSummary[];
  messagesByConv: Record<number, ChatMessage[]>;
} {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const inTwoDays = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const sent1 = new Date(Date.now() - 55 * 60 * 1000).toISOString();
  const sent2 = new Date(Date.now() - 42 * 60 * 1000).toISOString();
  const sent3 = new Date(Date.now() - 18 * 60 * 1000).toISOString();

  const conversations: ConversationSummary[] = [
    {
      id: -101,
      offerId: -1,
      createdAt: sent1,
      isBlocked: false,
      offer: {
        id: -1,
        departure: 'Métro Longueuil–Université-de-Sherbrooke',
        destination: 'Pavillon Roger-Gaudry — Université de Montréal',
        departureTime: tomorrow,
        seats: 3,
        status: 'open',
        authorId: -501,
      },
      peer: {
        id: -501,
        firstName: 'Camille',
        schoolName: 'Université de Montréal',
        emailVerified: true,
      },
      lastMessage: {
        id: -2,
        body:
          locale === 'fr'
            ? 'Oui j’ai encore 2 places ! Je serai devant la sortie principale en Honda Civic grise.'
            : 'Yes, I still have 2 seats! I’ll be right outside the main exit in a grey Honda Civic.',
        senderId: -501,
        sentAt: sent2,
      },
    },
    {
      id: -102,
      offerId: -2,
      createdAt: sent3,
      isBlocked: false,
      offer: {
        id: -2,
        departure: 'Station Montmorency — Laval',
        destination: 'Pavillon Principal — Polytechnique Montréal',
        departureTime: inTwoDays,
        seats: 2,
        status: 'open',
        authorId: -502,
      },
      peer: {
        id: -502,
        firstName: 'Malik',
        schoolName: 'Polytechnique Montréal',
        emailVerified: true,
      },
      lastMessage: {
        id: -3,
        body:
          locale === 'fr'
            ? 'Super, on se retrouve à 07 h 35 près du dépose-minute STM.'
            : 'Sounds great, let’s meet at 07:35 near the STM drop-off lane.',
        senderId: -502,
        sentAt: sent3,
      },
    },
  ];

  const messagesByConv: Record<number, ChatMessage[]> = {
    [-101]: [
      {
        id: -1,
        conversationId: -101,
        senderId: 0,
        senderFirstName: locale === 'fr' ? 'Vous (Démo)' : 'You (Demo)',
        body:
          locale === 'fr'
            ? 'Bonjour Camille, j’ai vu ton trajet de Métro Longueuil vers Roger-Gaudry demain matin. As-tu encore une place disponible ?'
            : 'Hi Camille, I saw your ride from Longueuil Metro to Roger-Gaudry tomorrow morning. Do you still have a seat available?',
        emailNotified: true,
        sentAt: sent1,
      },
      {
        id: -2,
        conversationId: -101,
        senderId: -501,
        senderFirstName: 'Camille',
        body:
          locale === 'fr'
            ? 'Oui j’ai encore 2 places ! Je serai devant la sortie principale en Honda Civic grise. On partage juste l’essence.'
            : 'Yes, I still have 2 seats! I’ll be right outside the main exit in a grey Honda Civic. We just split gas.',
        emailNotified: true,
        sentAt: sent2,
      },
    ],
    [-102]: [
      {
        id: -3,
        conversationId: -102,
        senderId: -502,
        senderFirstName: 'Malik',
        body:
          locale === 'fr'
            ? 'Super, on se retrouve à 07 h 35 près du dépose-minute STM.'
            : 'Sounds great, let’s meet at 07:35 near the STM drop-off lane.',
        emailNotified: true,
        sentAt: sent3,
      },
    ],
  };

  return { conversations, messagesByConv };
}

export function MessagesView({
  currentUser,
  conversations,
  selectedConversationId,
  messages,
  pendingDraftOffer,
  initialDraftText,
  loadingInbox,
  loadingThread,
  locale,
  t,
  onSelectConversation,
  onSendInExisting,
  onStartNewConversation,
  onReportMessage,
  onBlockUser,
  onBrowseOffers,
  onOpenAuth,
  onPilotSignIn,
}: {
  currentUser: UserProfile | null;
  conversations: ConversationSummary[];
  selectedConversationId: number | null;
  messages: ChatMessage[];
  pendingDraftOffer: RideOffer | null;
  initialDraftText: string;
  loadingInbox: boolean;
  loadingThread: boolean;
  locale: Locale;
  t: Translations;
  onSelectConversation: (conversationId: number | null) => void;
  onSendInExisting: (conversationId: number, text: string) => Promise<void>;
  onStartNewConversation: (offerId: number, text: string) => Promise<void>;
  onReportMessage: (messageId: number) => void;
  onBlockUser: (peerId: number, peerName: string) => Promise<void>;
  onBrowseOffers: () => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onPilotSignIn: () => Promise<void>;
}) {
  const isDemoMode = !currentUser;
  const demoData = buildDemoConversations(locale);
  const [demoSelectedId, setDemoSelectedId] = useState<number>(-101);
  const [demoPromptVisible, setDemoPromptVisible] = useState(false);

  const displayedConversations = isDemoMode
    ? demoData.conversations
    : conversations;
  const effectiveSelectedId = isDemoMode
    ? demoSelectedId
    : selectedConversationId;
  const displayedMessages = isDemoMode
    ? demoData.messagesByConv[demoSelectedId] ?? []
    : messages;

  const syncKey = `${effectiveSelectedId ?? 'new'}:${pendingDraftOffer?.id ?? 0}:${initialDraftText}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  const [draft, setDraft] = useState(initialDraftText);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    setDraft(initialDraftText);
    setSendError(null);
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [displayedMessages.length]);

  const activeConversation =
    displayedConversations.find((c) => c.id === effectiveSelectedId) ?? null;

  const activeOrigin =
    activeConversation?.offer.departure ?? pendingDraftOffer?.departure ?? '';
  const activeDest =
    activeConversation?.offer.destination ?? pendingDraftOffer?.destination ?? '';

  const [linkedRouteEta, setLinkedRouteEta] = useState<{
    key: string;
    durationMinutes: number;
    distanceKm: number;
  } | null>(null);

  useEffect(() => {
    if (!activeOrigin || !activeDest) return;
    const key = `${activeOrigin}->${activeDest}`;
    let cancelled = false;
    void fetchRealRoadRoute({
      originLabel: activeOrigin,
      destinationLabel: activeDest,
    }).then((route) => {
      if (!cancelled && route) {
        setLinkedRouteEta({
          key,
          durationMinutes: route.durationMinutes,
          distanceKm: route.distanceKm,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeOrigin, activeDest]);

  const activeEta =
    linkedRouteEta && linkedRouteEta.key === `${activeOrigin}->${activeDest}`
      ? linkedRouteEta
      : null;

  const isComposingNew =
    !isDemoMode && Boolean(pendingDraftOffer && !activeConversation);
  const hasRightPane = Boolean(activeConversation || isComposingNew);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) {
      setDemoPromptVisible(true);
      return;
    }
    const trimmed = draft.trim();
    if (!trimmed) return;
    setSending(true);
    setSendError(null);
    try {
      if (isComposingNew && pendingDraftOffer) {
        await onStartNewConversation(pendingDraftOffer.id, trimmed);
      } else if (activeConversation) {
        await onSendInExisting(activeConversation.id, trimmed);
      }
      setDraft('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'rate_limit_exceeded') {
        setSendError(t.messages.rateLimitError);
      } else if (msg === 'user_blocked') {
        setSendError(t.messages.blockedNotice);
      } else {
        setSendError(t.common.errorGeneric);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
            {t.messages.heading}
          </h1>
          <p className="text-sm text-ink-soft mt-1">{t.messages.subheading}</p>
        </div>
      </div>

      {/* Interactive Demo Mode Banner for Guests */}
      {isDemoMode && (
        <div className="p-4 sm:p-5 rounded-2xl bg-brand/8 border border-brand/25 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-brand shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-ink space-y-0.5">
              <p className="font-semibold text-ink">
                {locale === 'fr'
                  ? 'Aperçu interactif de la messagerie (Mode démo)'
                  : 'Interactive Messaging Preview (Demo Mode)'}
              </p>
              <p className="text-ink-soft">
                {locale === 'fr'
                  ? 'Explorez comment les étudiants coordonnent leur trajet en toute confidentialité. Connectez-vous pour envoyer de vrais messages.'
                  : 'Explore how students coordinate pickup details privately. Sign in to send real messages to drivers.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => onOpenAuth('signin')}
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t.nav.signIn}</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => void onPilotSignIn()}
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-ink bg-surface border border-border hover:border-brand rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-brand" />
              <span>{locale === 'fr' ? 'Compte pilote' : 'Pilot Account'}</span>
            </motion.button>
          </div>
        </div>
      )}

      {!isDemoMode &&
      !loadingInbox &&
      displayedConversations.length === 0 &&
      !isComposingNew ? (
        <div className="bg-surface border border-border rounded-2xl p-10 text-center max-w-xl mx-auto shadow-xs">
          <MessageSquare className="w-7 h-7 text-ink-soft mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-ink">
            {t.messages.emptyTitle}
          </h2>
          <p className="text-sm text-ink-soft mt-2">{t.messages.emptyBody}</p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onBrowseOffers}
            className="mt-6 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl transition-colors whitespace-nowrap"
          >
            {t.hero.primaryCta}
          </motion.button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 bg-surface border border-border rounded-2xl overflow-hidden min-h-[560px] shadow-xs">
          {/* Left Pane: Conversations List */}
          <aside
            className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-border divide-y divide-border overflow-y-auto ${
              hasRightPane ? 'hidden lg:block' : 'block'
            }`}
          >
            {isComposingNew && pendingDraftOffer && (
              <div className="p-4 bg-brand/8">
                <p className="text-xs font-semibold text-brand">
                  {locale === 'fr'
                    ? 'Nouvelle discussion'
                    : 'New conversation'}
                </p>
                <p className="text-sm font-semibold text-ink mt-0.5">
                  {pendingDraftOffer.author.firstName} ·{' '}
                  {pendingDraftOffer.author.schoolName}
                </p>
                <p className="text-xs text-ink-soft truncate mt-0.5">
                  {pendingDraftOffer.departure} → {pendingDraftOffer.destination}
                </p>
              </div>
            )}

            {displayedConversations.map((conv) => {
              const selected = conv.id === effectiveSelectedId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    if (isDemoMode) {
                      setDemoSelectedId(conv.id);
                    } else {
                      onSelectConversation(conv.id);
                    }
                  }}
                  className={`w-full text-left p-4 transition-colors min-h-[76px] ${
                    selected
                      ? 'bg-surface-muted border-l-2 border-l-brand'
                      : 'hover:bg-surface-muted/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink truncate">
                      {conv.peer.firstName}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-ink-soft shrink-0">
                      {formatRideDate(conv.offer.departureTime, locale)}
                    </span>
                  </div>
                  <p className="text-xs text-ink-soft truncate mt-0.5">
                    {conv.offer.departure} → {conv.offer.destination}
                  </p>
                  {conv.lastMessage && (
                    <p className="text-xs text-ink-soft/90 truncate mt-1.5">
                      {conv.lastMessage.body}
                    </p>
                  )}
                </button>
              );
            })}
          </aside>

          {/* Right Pane: Active Thread or Prefilled New Thread */}
          <div
            className={`lg:col-span-8 flex flex-col ${
              hasRightPane ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {!hasRightPane ? (
              <div className="flex-1 flex items-center justify-center p-8 text-sm text-ink-soft">
                {t.messages.selectConversation}
              </div>
            ) : (
              <>
                <header className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-surface-muted/50">
                  <div className="flex items-center gap-3 min-w-0">
                    {!isDemoMode && (
                      <button
                        type="button"
                        onClick={() => onSelectConversation(null)}
                        aria-label={t.messages.backToInbox}
                        className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-surface-muted text-ink"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">
                        {activeConversation
                          ? `${activeConversation.peer.firstName} · ${activeConversation.peer.schoolName}`
                          : `${pendingDraftOffer?.author.firstName} · ${pendingDraftOffer?.author.schoolName}`}
                      </p>
                      <p className="text-xs text-ink-soft truncate">
                        {t.messages.linkedRide} :{' '}
                        {activeConversation
                          ? `${activeConversation.offer.departure} → ${activeConversation.offer.destination} (${formatRideDate(activeConversation.offer.departureTime, locale)} · ${formatRideTime24(activeConversation.offer.departureTime, locale)})`
                          : pendingDraftOffer
                            ? `${pendingDraftOffer.departure} → ${pendingDraftOffer.destination} (${formatRideDate(pendingDraftOffer.departureTime, locale)} · ${formatRideTime24(pendingDraftOffer.departureTime, locale)})`
                            : ''}
                      </p>
                      {activeEta && (
                        <p className="text-[11px] font-mono tabular-nums text-brand font-semibold inline-flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>
                            {locale === 'fr' ? 'Durée estimée :' : 'Est. trip:'}{' '}
                            ~{activeEta.durationMinutes} min ·{' '}
                            {activeEta.distanceKm} km
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  {!isDemoMode &&
                    activeConversation &&
                    !activeConversation.isBlocked && (
                      <button
                        type="button"
                        onClick={() =>
                          void onBlockUser(
                            activeConversation.peer.id,
                            activeConversation.peer.firstName
                          )
                        }
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-soft hover:text-danger hover:bg-danger/10 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        {t.messages.blockPerson}
                      </button>
                    )}
                </header>

                {/* Messages Stream */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[440px]">
                  <div className="p-3 rounded-xl bg-surface-muted/70 border border-border text-xs text-ink-soft">
                    {t.offers.safetyNotice}
                  </div>

                  {isComposingNew ? (
                    <p className="text-xs text-ink-soft text-center py-6">
                      {t.messages.starterHint}
                    </p>
                  ) : !isDemoMode && loadingThread ? (
                    <p className="text-xs text-ink-soft text-center py-6">
                      {t.common.loading}
                    </p>
                  ) : (
                    displayedMessages.map((msg) => {
                      const mine = isDemoMode
                        ? msg.senderId === 0
                        : msg.senderId === currentUser.id;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${
                            mine ? 'items-end' : 'items-start'
                          }`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                              mine
                                ? 'bg-brand text-brand-fg'
                                : 'bg-surface-muted text-ink'
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">
                              {msg.body}
                            </p>
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-ink-soft font-mono tabular-nums">
                            <span>
                              {msg.senderFirstName} ·{' '}
                              {formatRideTime24(msg.sentAt, locale)}
                            </span>
                            {mine && msg.emailNotified && (
                              <span className="inline-flex items-center gap-1 font-sans text-ink-soft">
                                <Check className="w-3 h-3 text-success" />
                                {t.messages.emailNotifiedHint}
                              </span>
                            )}
                            {!isDemoMode && !mine && (
                              <button
                                type="button"
                                onClick={() => onReportMessage(msg.id)}
                                className="font-sans inline-flex items-center gap-1 text-ink-soft hover:text-danger ml-1"
                              >
                                <Flag className="w-3 h-3" />
                                {t.messages.reportMessage}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                {/* Composer */}
                <div className="p-4 border-t border-border bg-surface">
                  {demoPromptVisible && isDemoMode && (
                    <div className="mb-3 p-3.5 rounded-xl bg-ink text-bg text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <span>
                        {locale === 'fr'
                          ? 'Créez un compte ou connectez-vous pour envoyer de vrais messages aux conducteurs.'
                          : 'Sign in or create an account to send real messages to campus drivers.'}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenAuth('signup')}
                          className="px-3 py-1.5 rounded-lg bg-brand text-brand-fg hover:bg-brand-hover font-semibold inline-flex items-center gap-1"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>
                            {locale === 'fr' ? 'S’inscrire' : 'Sign up'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onPilotSignIn()}
                          className="px-3 py-1.5 rounded-lg bg-bg/15 hover:bg-bg/25 font-semibold"
                        >
                          {locale === 'fr' ? 'Pilote' : 'Pilot'}
                        </button>
                      </div>
                    </div>
                  )}

                  {activeConversation?.isBlocked ? (
                    <p
                      role="status"
                      className="text-xs font-medium text-danger text-center py-2"
                    >
                      {t.messages.blockedNotice}
                    </p>
                  ) : (
                    <form onSubmit={handleSend} className="space-y-2">
                      {sendError && (
                        <p
                          role="alert"
                          className="text-xs font-medium text-danger"
                        >
                          {sendError}
                        </p>
                      )}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <label htmlFor="message-composer" className="sr-only">
                          {t.messages.composePlaceholder}
                        </label>
                        <textarea
                          id="message-composer"
                          rows={isComposingNew ? 4 : 3}
                          maxLength={1000}
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          placeholder={
                            isDemoMode
                              ? locale === 'fr'
                                ? 'Écrivez un message test (mode démo)…'
                                : 'Type a sample message (demo mode)…'
                              : t.messages.composePlaceholder
                          }
                          className={`flex-1 px-3.5 py-2.5 text-sm leading-relaxed rounded-xl border border-border bg-bg text-ink placeholder:text-ink-soft/70 resize-none focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand ${
                            isComposingNew ? 'min-h-[112px]' : 'min-h-[76px]'
                          }`}
                        />
                        <motion.button
                          type="submit"
                          whileTap={{ scale: 0.97 }}
                          disabled={sending || (!isDemoMode && !draft.trim())}
                          className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover disabled:opacity-50 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap self-end sm:self-stretch"
                        >
                          <Send className="w-4 h-4" />
                          {t.messages.sendButton}
                        </motion.button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
