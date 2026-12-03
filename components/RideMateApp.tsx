'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  Bookmark,
  Compass,
  Globe,
  Map as MapIcon,
  MessageSquare,
  Moon,
  PlusCircle,
  Search,
  ShieldCheck,
  Smartphone,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import {
  getAppleAuthProvider,
  getClientFirebaseAuth,
  getGoogleAuthProvider,
} from '../src/lib/firebase';
import {
  sortFavoriteOffers,
  toggleFavoriteId,
  type Locale,
  type ReportReason,
  type ReportTargetType,
} from '../lib/ridemate-rules';
import { DICTIONARY } from '../lib/i18n';
import { EDITORIAL_EASE, EDITORIAL_SPRING } from '../lib/motion-presets';
import type {
  AdminReportItem,
  AppView,
  BlockedUserItem,
  ChatMessage,
  ConversationSummary,
  DriverReview,
  PublicAuthor,
  RideOffer,
  SchoolItem,
  ThemeMode,
  UserProfile,
} from './types';
import { MapsProviderShell, MapsQuotaBanner } from './MapsWorkspace';
import { AuthPanel } from './AuthPanel';
import { OffersBoard } from './OffersBoard';
import { OfferDetail } from './OfferDetail';
import { DriverProfileView } from './DriverProfileView';
import { PublishOfferForm } from './PublishOfferForm';
import { MyOffersView } from './MyOffersView';
import { FavoritesView } from './FavoritesView';
import { MessagesView } from './MessagesView';
import { ProfileView } from './ProfileView';
import { LegalView } from './LegalView';
import { TripPlannerView } from './TripPlannerView';
import { FullScreenMenu } from './FullScreenMenu';
import {
  AuthFlowView,
  OnboardingFlowView,
  type OnboardingResultPayload,
} from './AuthAndOnboardingFlow';
import { ContactBookingFlow } from './ContactBookingFlow';
import { SafetyReportFlow } from './SafetyReportFlow';
import { MobileAppFlow, OfflineIndicator } from './MobileAppFlow';
import { Tooltip } from './Tooltip';
import { AppleLogo, GoogleLogo, GoogleMapsLogo } from './BrandLogos';

function hasScrollableParent(el: EventTarget | null): boolean {
  if (!(el instanceof Element)) return false;
  let current: Element | null = el;
  while (
    current &&
    current !== document.body &&
    current !== document.documentElement
  ) {
    if (
      current.classList.contains('maplibregl-map') ||
      current.classList.contains('maplibregl-canvas') ||
      current.tagName === 'TEXTAREA' ||
      current.tagName === 'SELECT'
    ) {
      return true;
    }
    const style = window.getComputedStyle(current);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      current.scrollHeight > current.clientHeight + 2
    ) {
      return true;
    }
    current = current.parentElement;
  }
  return false;
}

export function RideMateApp({
  mapsApiKey,
  initialSchools = [],
  initialOffers = [],
}: {
  mapsApiKey: string;
  initialSchools?: SchoolItem[];
  initialOffers?: RideOffer[];
}) {
  const [locale, setLocale] = useState<Locale>('fr');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [view, setView] = useState<AppView>('welcome');
  const [previousView, setPreviousView] = useState<AppView>('offers');

  // Navigation Overlay & Scroll Compression State
  const [menuOpen, setMenuOpen] = useState(false);
  const [isHeaderCompressed, setIsHeaderCompressed] = useState(false);

  // Dedicated Full-Page Flow Contexts
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authReturnView, setAuthReturnView] = useState<AppView>('offers');
  const [contactOffer, setContactOffer] = useState<RideOffer | null>(null);
  const [mobileReturnView, setMobileReturnView] = useState<AppView>('welcome');
  const [reportContext, setReportContext] = useState<{
    targetType: ReportTargetType;
    targetId: number;
    targetAuthorId?: number | null;
    targetAuthorName?: string | null;
    returnView: AppView;
  }>({
    targetType: 'offer',
    targetId: 0,
    returnView: 'offers',
  });

  // Auth state (Bearer token stored strictly in React memory)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Domain data (hydrated immediately from SSR preload)
  const [schools, setSchools] = useState<SchoolItem[]>(initialSchools);
  const [publicOffers, setPublicOffers] = useState<RideOffer[]>(initialOffers);
  const [offersLoading, setOffersLoading] = useState(false);
  const [offersError, setOffersError] = useState<string | null>(null);

  const [myOffers, setMyOffers] = useState<RideOffer[]>([]);
  const [myOffersLoading, setMyOffersLoading] = useState(false);

  const [favoriteOffers, setFavoriteOffers] = useState<RideOffer[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<number[]>([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [offerReturnView, setOfferReturnView] = useState<
    'offers' | 'favorites' | 'planner' | 'welcome' | 'driver-profile'
  >('offers');

  const [selectedOffer, setSelectedOffer] = useState<RideOffer | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<PublicAuthor | null>(
    null
  );
  const [driverReturnView, setDriverReturnView] = useState<AppView>('offers');
  const [customReviews, setCustomReviews] = useState<DriverReview[]>([]);
  const [editingOffer, setEditingOffer] = useState<RideOffer | null>(null);
  const [publishPrefill, setPublishPrefill] = useState<{
    departure: string;
    destination: string;
    departureLat: number | null;
    departureLng: number | null;
    destinationLat: number | null;
    destinationLng: number | null;
  } | null>(null);

  // Trip Planner initial origin/destination handoff
  const [plannerInit, setPlannerInit] = useState<{
    origin: string;
    destination: string;
  }>({
    origin: 'Métro Longueuil–Université-de-Sherbrooke',
    destination: 'Pavillon Roger-Gaudry — Université de Montréal',
  });

  // Filters
  const [departureFilter, setDepartureFilter] = useState('');
  const [destinationFilter, setDestinationFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  // Messaging
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const [threadMessages, setThreadMessages] = useState<ChatMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [pendingDraftOffer, setPendingDraftOffer] = useState<RideOffer | null>(
    null
  );
  const [initialDraftText, setInitialDraftText] = useState('');

  // Safety, blocks & admin reports
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);
  const [adminReports, setAdminReports] = useState<AdminReportItem[]>([]);

  // Transient confirmation banner
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const t = DICTIONARY[locale];

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4200);
  }, []);

  // Load saved UI language, theme preference, and locally added driver ratings
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const savedLocale = window.localStorage.getItem('ridemate_locale');
        if (savedLocale === 'en' || savedLocale === 'fr') {
          setLocale(savedLocale);
          document.documentElement.lang = savedLocale;
        }
        const savedTheme = window.localStorage.getItem('ridemate_theme');
        if (savedTheme === 'dark' || savedTheme === 'light') {
          setTheme(savedTheme);
          document.documentElement.classList.toggle(
            'dark',
            savedTheme === 'dark'
          );
        }
        const savedReviews = window.localStorage.getItem(
          'ridemate_driver_reviews'
        );
        if (savedReviews) {
          const parsed = JSON.parse(savedReviews);
          if (Array.isArray(parsed)) {
            setCustomReviews(parsed as DriverReview[]);
          }
        }
      } catch {
        // ignore storage access issues
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Keep <html class="dark"> in sync with theme state
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('ridemate_theme', theme);
    } catch {
      // ignore storage issues
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  // Reset scroll to top on view transitions
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [view]);

  // Slower, editorial header scroll compression with hysteresis
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleScroll = () => {
      const y = window.scrollY;
      setIsHeaderCompressed((prev) => {
        if (prev) return y > 45;
        return y > 90;
      });
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Gentle slow-scroll damper for mouse wheels that immediately yields to native scrollbar dragging, touch, and keyboard navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedMotionQuery = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );
    if (reducedMotionQuery.matches) return;

    let rafId: number | null = null;
    let targetY = window.scrollY;
    let lastProgrammaticY = window.scrollY;
    let isAnimating = false;

    const stopAnimationAndSync = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      isAnimating = false;
      targetY = window.scrollY;
      lastProgrammaticY = window.scrollY;
    };

    const animateScroll = () => {
      const currentY = window.scrollY;
      // If user dragged the browser scrollbar or jumped via browser controls, immediately stop fighting it
      if (Math.abs(currentY - lastProgrammaticY) > 4) {
        stopAnimationAndSync();
        return;
      }

      const diff = targetY - currentY;
      if (Math.abs(diff) < 0.75) {
        lastProgrammaticY = targetY;
        window.scrollTo({ top: targetY, behavior: 'instant' });
        isAnimating = false;
        rafId = null;
        return;
      }
      const nextY = currentY + diff * 0.16;
      lastProgrammaticY = nextY;
      window.scrollTo({ top: nextY, behavior: 'instant' });
      rafId = window.requestAnimationFrame(animateScroll);
    };

    const handleWheel = (e: WheelEvent) => {
      if (menuOpen) return;
      if (e.ctrlKey || e.metaKey) return;
      if (Math.abs(e.deltaY) < 1) return;
      if (hasScrollableParent(e.target)) return;

      e.preventDefault();

      // Normalize line/page scroll modes to pixel deltas
      const lineMultiplier = e.deltaMode === 1 ? 28 : e.deltaMode === 2 ? 320 : 1;
      const rawDelta = e.deltaY * lineMultiplier;
      // Scale downward/upward speed gently (~55% of raw mouse wheel velocity)
      const dampedDelta = rawDelta * 0.55;

      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      if (!isAnimating) {
        targetY = window.scrollY;
        lastProgrammaticY = window.scrollY;
      }
      targetY = Math.max(0, Math.min(maxScroll, targetY + dampedDelta));

      if (!isAnimating) {
        isAnimating = true;
        rafId = window.requestAnimationFrame(animateScroll);
      }
    };

    const handleNativeScrollSync = () => {
      if (!isAnimating) {
        targetY = window.scrollY;
        lastProgrammaticY = window.scrollY;
      } else if (Math.abs(window.scrollY - lastProgrammaticY) > 4) {
        // User actively moved the scrollbar thumb while wheel animation was still coasting
        stopAnimationAndSync();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'PageUp' ||
        e.key === 'PageDown' ||
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === ' '
      ) {
        stopAnimationAndSync();
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('scroll', handleNativeScrollSync, { passive: true });
    window.addEventListener('pointerdown', stopAnimationAndSync, {
      passive: true,
    });
    window.addEventListener('mousedown', stopAnimationAndSync, {
      passive: true,
    });
    window.addEventListener('touchstart', stopAnimationAndSync, {
      passive: true,
    });
    window.addEventListener('keydown', handleKeyDown, { passive: true });
    return () => {
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('scroll', handleNativeScrollSync);
      window.removeEventListener('pointerdown', stopAnimationAndSync);
      window.removeEventListener('mousedown', stopAnimationAndSync);
      window.removeEventListener('touchstart', stopAnimationAndSync);
      window.removeEventListener('keydown', handleKeyDown);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [menuOpen]);

  const openAuthFlow = useCallback(
    (mode: 'signin' | 'signup', returnOverride?: AppView) => {
      setAuthMode(mode);
      setAuthError(null);
      setAuthReturnView(
        returnOverride ??
          (view === 'auth' || view === 'onboarding' ? 'offers' : view)
      );
      setView('auth');
    },
    [view]
  );

  const openMobileAppFlow = useCallback(() => {
    setMobileReturnView(view === 'mobile-app' ? 'welcome' : view);
    setView('mobile-app');
  }, [view]);

  const openReportFlow = useCallback(
    (
      targetType: ReportTargetType,
      targetId: number,
      targetAuthorId?: number | null,
      targetAuthorName?: string | null
    ) => {
      if (!currentUser) {
        openAuthFlow('signin', view);
        return;
      }
      setReportContext({
        targetType,
        targetId,
        targetAuthorId: targetAuthorId ?? null,
        targetAuthorName: targetAuthorName ?? null,
        returnView: view === 'report-flow' ? 'offers' : view,
      });
      setView('report-flow');
    },
    [currentUser, openAuthFlow, view]
  );

  const handleViewDriver = useCallback(
    (author: PublicAuthor) => {
      setDriverReturnView(view === 'driver-profile' ? driverReturnView : view);
      setSelectedDriver(author);
      setView('driver-profile');
    },
    [view, driverReturnView]
  );

  const handleAddDriverReview = useCallback(
    (review: DriverReview) => {
      setCustomReviews((prev) => {
        const next = [review, ...prev];
        try {
          window.localStorage.setItem(
            'ridemate_driver_reviews',
            JSON.stringify(next)
          );
        } catch {
          // ignore storage limits
        }
        return next;
      });
      showToast(
        locale === 'fr'
          ? 'Merci ! Votre évaluation étoilée a été publiée.'
          : 'Thank you! Your star rating has been published.'
      );
    },
    [locale, showToast]
  );

  const handleLocaleChange = useCallback((next: Locale) => {
    setLocale(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
    try {
      window.localStorage.setItem('ridemate_locale', next);
    } catch {
      // ignore
    }
  }, []);

  const toggleLocale = useCallback(() => {
    handleLocaleChange(locale === 'fr' ? 'en' : 'fr');
  }, [locale, handleLocaleChange]);

  const authHeaders = useCallback(
    (tokenOverride?: string | null): HeadersInit => {
      const tok = tokenOverride !== undefined ? tokenOverride : authToken;
      return tok
        ? {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tok}`,
          }
        : { 'Content-Type': 'application/json' };
    },
    [authToken]
  );

  // Load schools on mount
  useEffect(() => {
    fetch('/api/schools')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.schools)) setSchools(data.schools);
      })
      .catch(() => {});
  }, []);

  // Support ?autostart=1 or ?view=planner
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'planner') {
        setView('planner');
      } else if (params.get('autostart') === '1') {
        setView('offers');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Sync Firebase Auth session if user signed in via Google or Apple
  useEffect(() => {
    const firebaseAuth = getClientFirebaseAuth();
    if (!firebaseAuth) return;
    const unsub = onAuthStateChanged(firebaseAuth, async (fbUser) => {
      if (!fbUser) return;
      try {
        const idToken = await fbUser.getIdToken();
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          setAuthToken(idToken);
          setCurrentUser(data.user);
          if (Array.isArray(data.blockedUsers)) {
            setBlockedUsers(data.blockedUsers);
          }
          setView((v) => (v === 'welcome' ? 'offers' : v));
        }
      } catch {
        // Ignore silent background sync failure
      }
    });
    return () => unsub();
  }, []);

  const offersReqSeqRef = useRef(0);
  const genericErrorRef = useRef(t.common.errorGeneric);

  useEffect(() => {
    genericErrorRef.current = t.common.errorGeneric;
  }, [t.common.errorGeneric]);

  const fetchPublicOffers = useCallback(async () => {
    const seq = ++offersReqSeqRef.current;
    await Promise.resolve();
    if (seq !== offersReqSeqRef.current) return;
    setOffersLoading(true);
    setOffersError(null);
    try {
      const qs = new URLSearchParams();
      if (departureFilter.trim()) qs.set('departure', departureFilter.trim());
      if (destinationFilter.trim())
        qs.set('destination', destinationFilter.trim());
      if (dateFilter.trim()) qs.set('date', dateFilter.trim());

      const requestUrl = `/api/offers?${qs.toString()}`;
      const reqHeaders: HeadersInit = authToken
        ? { Authorization: `Bearer ${authToken}` }
        : {};

      let res = await fetch(requestUrl, { headers: reqHeaders });
      if (!res.ok && res.status >= 500) {
        // Retry once transparently if Cloud SQL just woke from scale-to-zero
        await new Promise((resolve) => setTimeout(resolve, 450));
        if (seq !== offersReqSeqRef.current) return;
        res = await fetch(requestUrl, { headers: reqHeaders });
      }
      const data = await res.json();
      if (seq !== offersReqSeqRef.current) return;
      if (!res.ok) {
        setOffersError(data.error || genericErrorRef.current);
        return;
      }
      setPublicOffers(Array.isArray(data.offers) ? data.offers : []);
    } catch {
      if (seq !== offersReqSeqRef.current) return;
      setOffersError(genericErrorRef.current);
    } finally {
      if (seq === offersReqSeqRef.current) {
        setOffersLoading(false);
      }
    }
  }, [authToken, departureFilter, destinationFilter, dateFilter]);

  const fetchMyOffers = useCallback(
    async (tokenOverride?: string | null) => {
      const tok = tokenOverride !== undefined ? tokenOverride : authToken;
      if (!tok) return;
      await Promise.resolve();
      setMyOffersLoading(true);
      try {
        const res = await fetch('/api/offers?mine=1', {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (res.ok) {
          const data = await res.json();
          setMyOffers(Array.isArray(data.offers) ? data.offers : []);
        }
      } finally {
        setMyOffersLoading(false);
      }
    },
    [authToken]
  );

  const fetchFavorites = useCallback(
    async (tokenOverride?: string | null) => {
      const tok = tokenOverride !== undefined ? tokenOverride : authToken;
      if (!tok) return;
      await Promise.resolve();
      setFavoritesLoading(true);
      try {
        const res = await fetch('/api/favorites', {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (res.ok) {
          const data = await res.json();
          const offersList: RideOffer[] = Array.isArray(data.offers)
            ? data.offers
            : [];
          const idsList: number[] = Array.isArray(data.favoriteIds)
            ? data.favoriteIds
            : offersList.map((o) => o.id);
          setFavoriteOffers(offersList);
          setFavoriteIds(idsList);
        }
      } finally {
        setFavoritesLoading(false);
      }
    },
    [authToken]
  );

  const fetchConversations = useCallback(
    async (tokenOverride?: string | null) => {
      const tok = tokenOverride !== undefined ? tokenOverride : authToken;
      if (!tok) return;
      await Promise.resolve();
      setInboxLoading(true);
      try {
        const res = await fetch('/api/conversations', {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (res.ok) {
          const data = await res.json();
          setConversations(
            Array.isArray(data.conversations) ? data.conversations : []
          );
        }
      } finally {
        setInboxLoading(false);
      }
    },
    [authToken]
  );

  const fetchMessages = useCallback(
    async (conversationId: number, tokenOverride?: string | null) => {
      const tok = tokenOverride !== undefined ? tokenOverride : authToken;
      if (!tok) return;
      await Promise.resolve();
      setThreadLoading(true);
      try {
        const res = await fetch(
          `/api/conversations/${conversationId}/messages`,
          {
            headers: { Authorization: `Bearer ${tok}` },
          }
        );
        if (res.ok) {
          const data = await res.json();
          setThreadMessages(Array.isArray(data.messages) ? data.messages : []);
        }
      } finally {
        setThreadLoading(false);
      }
    },
    [authToken]
  );

  const fetchProfileExtras = useCallback(
    async (tokenOverride?: string | null, roleOverride?: string) => {
      const tok = tokenOverride !== undefined ? tokenOverride : authToken;
      if (!tok) return;
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentUser((prev) => ({
          ...prev,
          ...data.user,
        }));
        setBlockedUsers(
          Array.isArray(data.blockedUsers) ? data.blockedUsers : []
        );
        if ((roleOverride || data.user?.role) === 'admin') {
          const repRes = await fetch('/api/reports', {
            headers: { Authorization: `Bearer ${tok}` },
          });
          if (repRes.ok) {
            const repData = await repRes.json();
            setAdminReports(
              Array.isArray(repData.reports) ? repData.reports : []
            );
          }
        }
      }
    },
    [authToken]
  );

  useEffect(() => {
    void fetchPublicOffers();
  }, [fetchPublicOffers]);

  useEffect(() => {
    if (!authToken) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void fetchFavorites();
      void fetchConversations();
    });
    return () => {
      active = false;
    };
  }, [authToken, fetchFavorites, fetchConversations]);

  useEffect(() => {
    if (!authToken) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (view === 'favorites') {
        void fetchFavorites();
      } else if (view === 'my-offers') {
        void fetchMyOffers();
      } else if (view === 'messages') {
        void fetchConversations();
      } else if (view === 'profile') {
        void fetchProfileExtras();
      }
    });
    return () => {
      active = false;
    };
  }, [
    view,
    authToken,
    fetchFavorites,
    fetchMyOffers,
    fetchConversations,
    fetchProfileExtras,
  ]);

  useEffect(() => {
    if (!selectedConvId || !authToken) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void fetchMessages(selectedConvId);
    });
    return () => {
      active = false;
    };
  }, [selectedConvId, authToken, fetchMessages]);

  // Helper to apply onboarding preferences after Google or Apple Sign-In
  const applyPostOAuthMeta = async (
    idToken: string,
    meta?: {
      commuteRole: 'driver' | 'passenger' | 'both';
      schoolId: number | null;
      nurturingOptIn: boolean;
    }
  ) => {
    if (!meta) return;
    try {
      await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          schoolId: meta.schoolId,
          commuteRole: meta.commuteRole,
          nurturingOptIn: meta.nurturingOptIn,
        }),
      });
    } catch {
      // ignore non-critical profile sync error
    }
  };

  const resolvePostAuthView = (startOnboarding?: boolean): AppView => {
    if (startOnboarding) return 'onboarding';
    if (
      authReturnView === 'welcome' ||
      authReturnView === 'auth' ||
      authReturnView === 'onboarding'
    ) {
      return 'offers';
    }
    return authReturnView;
  };

  // Auth handlers: Google, Apple, Email, Pilot
  const handleGoogleSignIn = async (
    meta?: {
      commuteRole: 'driver' | 'passenger' | 'both';
      schoolId: number | null;
      nurturingOptIn: boolean;
    },
    startOnboarding?: boolean
  ) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const firebaseAuth = getClientFirebaseAuth();
      if (!firebaseAuth) {
        setAuthError(t.common.errorGeneric);
        return;
      }
      const cred = await signInWithPopup(firebaseAuth, getGoogleAuthProvider());
      const idToken = await cred.user.getIdToken();
      await applyPostOAuthMeta(idToken, meta);
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) {
        setAuthError(t.common.errorGeneric);
        return;
      }
      const data = await res.json();
      setAuthToken(idToken);
      setCurrentUser(data.user);
      setBlockedUsers(
        Array.isArray(data.blockedUsers) ? data.blockedUsers : []
      );
      setView(resolvePostAuthView(startOnboarding));
      showToast(
        locale === 'fr'
          ? `Bienvenue ${data.user.firstName} !`
          : `Welcome ${data.user.firstName}!`
      );
    } catch {
      setAuthError(
        locale === 'fr'
          ? 'La fenêtre Google a été fermée ou bloquée. Utilisez le courriel ou le compte pilote ci-dessous.'
          : 'Google sign-in popup was closed or blocked. Use email verification or the pilot account below.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAppleSignIn = async (
    meta?: {
      commuteRole: 'driver' | 'passenger' | 'both';
      schoolId: number | null;
      nurturingOptIn: boolean;
    },
    startOnboarding?: boolean
  ) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const firebaseAuth = getClientFirebaseAuth();
      if (!firebaseAuth) {
        setAuthError(t.common.errorGeneric);
        return;
      }
      const cred = await signInWithPopup(firebaseAuth, getAppleAuthProvider());
      const idToken = await cred.user.getIdToken();
      await applyPostOAuthMeta(idToken, meta);
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) {
        setAuthError(t.common.errorGeneric);
        return;
      }
      const data = await res.json();
      setAuthToken(idToken);
      setCurrentUser(data.user);
      setBlockedUsers(
        Array.isArray(data.blockedUsers) ? data.blockedUsers : []
      );
      setView(resolvePostAuthView(startOnboarding));
      showToast(
        locale === 'fr'
          ? `Bienvenue ${data.user.firstName} !`
          : `Welcome ${data.user.firstName}!`
      );
    } catch {
      setAuthError(
        locale === 'fr'
          ? 'Connexion Apple non activée dans cet aperçu navigateur. Utilisez Google, votre courriel ou le compte pilote instantané ci-dessous.'
          : 'Apple sign-in is not enabled in this browser preview. Use Google, email verification, or the instant Pilot Account below.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSchoolAuthSuccess = (
    token: string,
    user: UserProfile,
    startOnboarding?: boolean
  ) => {
    setAuthToken(token);
    setCurrentUser(user);
    setAuthError(null);
    setView(resolvePostAuthView(startOnboarding));
    void fetchProfileExtras(token, user.role);
    showToast(
      startOnboarding
        ? locale === 'fr'
          ? `Compte prêt pour ${user.firstName} — personnalisons votre parcours !`
          : `Account ready for ${user.firstName} — let’s personalize your setup!`
        : locale === 'fr'
          ? `Connecté en tant que ${user.firstName} (${user.schoolName ?? 'Campus'}).`
          : `Signed in as ${user.firstName} (${user.schoolName ?? 'Campus'}).`
    );
  };

  const handlePilotSignIn = async (startOnboarding?: boolean) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/school-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pilot' }),
      });
      const data = await res.json();
      if (!res.ok || !data.token || !data.user) {
        setAuthError(
          locale === 'fr'
            ? 'Impossible d’activer le compte pilote pour le moment. Réessayez.'
            : 'Unable to activate the pilot account right now. Please retry.'
        );
        return;
      }
      handleSchoolAuthSuccess(data.token, data.user, startOnboarding);
    } catch {
      setAuthError(t.common.errorGeneric);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCompleteOnboarding = async (
    payload: OnboardingResultPayload,
    nextAction: 'offers' | 'planner' | 'publish'
  ) => {
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({
          firstName: payload.firstName,
          schoolId: payload.schoolId,
          commuteRole: payload.commuteRole,
          nurturingOptIn: payload.nurturingOptIn,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentUser({
          ...data.user,
          vehicleModel: payload.vehicleModel || undefined,
          vehicleColor: payload.vehicleColor || undefined,
          defaultSeats: payload.defaultSeats,
          preferredAmenities: payload.preferredAmenities,
          bio: payload.bio || undefined,
          avatarUrl: payload.avatarUrl ?? data.user?.avatarUrl ?? null,
        });
      } else if (currentUser) {
        setCurrentUser({
          ...currentUser,
          firstName: payload.firstName,
          schoolId: payload.schoolId,
          commuteRole: payload.commuteRole,
          nurturingOptIn: payload.nurturingOptIn,
          vehicleModel: payload.vehicleModel || undefined,
          vehicleColor: payload.vehicleColor || undefined,
          defaultSeats: payload.defaultSeats,
          preferredAmenities: payload.preferredAmenities,
          bio: payload.bio || undefined,
          avatarUrl: payload.avatarUrl ?? currentUser.avatarUrl ?? null,
        });
      }
    } catch {
      // keep local state even if network is slow
    }
    showToast(
      locale === 'fr'
        ? `Bienvenue sur RideMate Campus, ${payload.firstName} !`
        : `Welcome to RideMate Campus, ${payload.firstName}!`
    );
    setView(nextAction);
  };

  const handleSignOut = async () => {
    try {
      const firebaseAuth = getClientFirebaseAuth();
      if (firebaseAuth) {
        await signOut(firebaseAuth);
      }
    } catch {
      // ignore if signed in via app session token
    }
    setAuthToken(null);
    setCurrentUser(null);
    setMyOffers([]);
    setFavoriteOffers([]);
    setFavoriteIds([]);
    setConversations([]);
    setThreadMessages([]);
    setSelectedConvId(null);
    setPendingDraftOffer(null);
    setContactOffer(null);
    setBlockedUsers([]);
    setAdminReports([]);
    setView('welcome');
    showToast(
      locale === 'fr'
        ? 'Vous avez été déconnecté.'
        : 'You have been signed out.'
    );
  };

  const handleNavigate = (target: AppView) => {
    if (target === 'favorites' || target === 'my-offers') {
      if (!currentUser) {
        showToast(
          locale === 'fr'
            ? 'Connectez-vous pour accéder à vos trajets sauvegardés et publiés.'
            : 'Sign in to access your saved and posted rides.'
        );
        openAuthFlow('signin', target);
        return;
      }
    }
    if (target === 'publish') {
      setEditingOffer(null);
    }
    if (target === 'mobile-app') {
      openMobileAppFlow();
      return;
    }
    setView(target);
  };

  // Offer CRUD handlers — keep user on PublishOfferForm so Step 5 confirmation renders
  const handlePublishOrUpdateOffer = async (payload: {
    id?: number;
    departure: string;
    destination: string;
    departureLat: number | null;
    departureLng: number | null;
    destinationLat: number | null;
    destinationLng: number | null;
    departureTime: string;
    seats: number;
    description: string;
    vehicleModel: string;
    vehicleColor: string;
    photoUrl: string | null;
    ridePreferences: string[];
  }) => {
    const isEdit = Boolean(payload.id);
    const url = isEdit ? `/api/offers/${payload.id}` : '/api/offers';
    const method = isEdit ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error('Failed to save offer');
    }
    await Promise.all([fetchPublicOffers(), fetchMyOffers()]);
    showToast(
      locale === 'fr'
        ? isEdit
          ? 'Offre mise à jour.'
          : 'Votre offre a été publiée.'
        : isEdit
          ? 'Ride offer updated.'
          : 'Your ride offer is now live.'
    );
  };

  const handleToggleOfferStatus = async (offer: RideOffer) => {
    const nextStatus = offer.status === 'full' ? 'open' : 'full';
    const res = await fetch(`/api/offers/${offer.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await Promise.all([
        fetchMyOffers(),
        fetchPublicOffers(),
        fetchFavorites(),
      ]);
      showToast(
        nextStatus === 'full'
          ? locale === 'fr'
            ? 'Offre marquée « Complète ».'
            : 'Ride marked as Full.'
          : locale === 'fr'
            ? 'Offre rouverte.'
            : 'Ride reopened.'
      );
    }
  };

  const handleDeleteOffer = async (offerId: number) => {
    const res = await fetch(`/api/offers/${offerId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      await Promise.all([
        fetchMyOffers(),
        fetchPublicOffers(),
        fetchFavorites(),
      ]);
      showToast(locale === 'fr' ? 'Offre supprimée.' : 'Ride offer deleted.');
    }
  };

  const handleToggleFavorite = async (offer: RideOffer) => {
    if (!currentUser || !authToken) {
      showToast(t.favorites.signInToSave);
      openAuthFlow('signin', view);
      return;
    }

    const wasSaved = favoriteIds.includes(offer.id);
    const prevIds = favoriteIds;
    const prevOffers = favoriteOffers;

    const { nextIds } = toggleFavoriteId(prevIds, offer.id);
    const nextOffers = wasSaved
      ? prevOffers.filter((item) => item.id !== offer.id)
      : sortFavoriteOffers([
          ...prevOffers.filter((item) => item.id !== offer.id),
          offer,
        ]);

    setFavoriteIds(nextIds);
    setFavoriteOffers(nextOffers);

    try {
      const res = wasSaved
        ? await fetch(`/api/favorites?offerId=${offer.id}`, {
            method: 'DELETE',
            headers: authHeaders(),
          })
        : await fetch('/api/favorites', {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ offerId: offer.id }),
          });

      if (!res.ok) {
        setFavoriteIds(prevIds);
        setFavoriteOffers(prevOffers);
        showToast(t.common.errorGeneric);
        return;
      }

      showToast(wasSaved ? t.favorites.removedToast : t.favorites.savedToast);
      void fetchFavorites();
    } catch {
      setFavoriteIds(prevIds);
      setFavoriteOffers(prevOffers);
      showToast(t.common.errorGeneric);
    }
  };

  // Route "Contacter {prénom}" into the full dedicated ContactBookingFlow
  const handleContactDriver = (offer: RideOffer) => {
    if (!currentUser) {
      setSelectedOffer(offer);
      openAuthFlow('signin', 'offer-detail');
      return;
    }
    setContactOffer(offer);
    setView('contact-flow');
  };

  const handleStartNewConversation = async (offerId: number, text: string) => {
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ offerId, initialMessage: text }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to start conversation');
    }
    setPendingDraftOffer(null);
    setInitialDraftText('');
    await fetchConversations();
    setSelectedConvId(data.conversationId);
    await fetchMessages(data.conversationId);
  };

  const handleSendInExisting = async (conversationId: number, text: string) => {
    const res = await fetch(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ body: text }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to send message');
    }
    await Promise.all([fetchMessages(conversationId), fetchConversations()]);
  };

  const handleContactBookingSubmit = async (offer: RideOffer, body: string) => {
    const existing = conversations.find((c) => c.offerId === offer.id);
    if (existing) {
      await handleSendInExisting(existing.id, body);
      setSelectedConvId(existing.id);
    } else {
      await handleStartNewConversation(offer.id, body);
    }
    showToast(
      locale === 'fr'
        ? `Demande envoyée à ${offer.author.firstName} !`
        : `Request sent to ${offer.author.firstName}!`
    );
  };

  const handleSubmitReport = async (payload: {
    targetType: ReportTargetType;
    targetId: number;
    reason: ReportReason;
    details: string;
  }) => {
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to submit report');
    showToast(t.report.successMessage);
    if (currentUser?.role === 'admin') {
      void fetchProfileExtras();
    }
  };

  const handleBlockUser = async (blockedId: number, blockedName: string) => {
    const res = await fetch('/api/blocks', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ blockedId }),
    });
    if (res.ok) {
      await Promise.all([
        fetchPublicOffers(),
        fetchFavorites(),
        fetchConversations(),
        fetchProfileExtras(),
      ]);
      if (selectedOffer?.authorId === blockedId) {
        setSelectedOffer(null);
        if (view === 'offer-detail') {
          setView('offers');
        }
      }
      showToast(
        locale === 'fr'
          ? `${blockedName} a été bloqué(e). Aucun nouveau message n’est possible.`
          : `${blockedName} has been blocked. No new messages can be sent.`
      );
    }
  };

  const handleUnblockUser = async (blockedId: number) => {
    const res = await fetch(`/api/blocks?blockedId=${blockedId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      await Promise.all([
        fetchProfileExtras(),
        fetchPublicOffers(),
        fetchFavorites(),
        fetchConversations(),
      ]);
    }
  };

  const handleUpdateProfile = async (payload: {
    firstName: string;
    schoolId: number;
    commuteRole: 'driver' | 'passenger' | 'both';
    nurturingOptIn: boolean;
    showSchoolOnProfile?: boolean;
    allowDirectMessages?: boolean;
    sameSchoolOnly?: boolean;
    hideAvatarPublicly?: boolean;
  }) => {
    const res = await fetch('/api/auth/me', {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      setCurrentUser((prev) => ({ ...prev, ...data.user }));
      await fetchPublicOffers();
    }
  };

  const handleExportUserData = async () => {
    const res = await fetch('/api/auth/me/export', {
      headers: authHeaders(),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ridemate-mes-donnees.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleCheckReservation = async (offerId: number): Promise<boolean> => {
    if (!currentUser) return false;
    const res = await fetch(`/api/offers/${offerId}/reserve`, {
      headers: authHeaders(),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.reserved);
  };

  const handleToggleReservation = async (
    offer: RideOffer,
    reserve: boolean
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const res = await fetch(`/api/offers/${offer.id}/reserve`, {
      method: reserve ? 'POST' : 'DELETE',
      headers: authHeaders(),
      body: reserve ? JSON.stringify({ seats: 1 }) : undefined,
    });
    if (!res.ok) return !reserve;
    const data = await res.json();
    const nextSeats =
      typeof data.seatsRemaining === 'number' ? data.seatsRemaining : offer.seats;
    const nextStatus = (data.offerStatus as RideOffer['status']) ?? offer.status;

    setSelectedOffer((prev) =>
      prev && prev.id === offer.id
        ? { ...prev, seats: nextSeats, status: nextStatus }
        : prev
    );
    setPublicOffers((prev) =>
      prev.map((o) =>
        o.id === offer.id ? { ...o, seats: nextSeats, status: nextStatus } : o
      )
    );
    showToast(
      reserve
        ? locale === 'fr'
          ? 'Place confirmée sur ce trajet !'
          : 'Seat confirmed on this ride!'
        : locale === 'fr'
          ? 'Réservation annulée et place libérée.'
          : 'Reservation cancelled and seat released.'
    );
    return reserve;
  };

  const handleUpdateReportStatus = async (
    id: number,
    status: 'reviewed' | 'resolved'
  ) => {
    const res = await fetch('/api/reports', {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      await fetchProfileExtras();
    }
  };

  const handleDeleteAccount = async () => {
    const res = await fetch('/api/auth/me', {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      await handleSignOut();
      showToast(
        locale === 'fr'
          ? 'Votre compte et vos données ont été supprimés.'
          : 'Your account and personal data have been deleted.'
      );
    }
  };

  const openLegal = (target: 'terms' | 'privacy') => {
    setPreviousView(view === 'terms' || view === 'privacy' ? 'offers' : view);
    setView(target);
  };

  return (
    <MotionConfig reducedMotion="user">
      <MapsProviderShell apiKey={mapsApiKey} locale={locale}>
        <div className="min-h-screen flex flex-col bg-bg text-ink pb-20 md:pb-0 transition-colors duration-300">
          {/* Mandatory Section 8 Case A Google Maps Quota Banner */}
          <MapsQuotaBanner />

          {/* Unified Sticky Header — slower graceful scroll compression into a wider floating pill with zero black box around hamburger */}
          <header
            data-compressed={isHeaderCompressed ? 'true' : 'false'}
            className={`sticky top-0 z-30 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isHeaderCompressed
                ? 'px-4 pt-3 pb-1.5 bg-transparent border-transparent pointer-events-none'
                : 'h-[56px] md:h-16 bg-surface/92 backdrop-blur-md border-b border-border'
            }`}
          >
            <div
              className={`mx-auto flex items-center justify-between gap-4 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isHeaderCompressed
                  ? 'pointer-events-auto max-w-2xl h-[54px] px-6 rounded-full bg-surface/95 backdrop-blur-md border border-border shadow-md'
                  : 'max-w-7xl h-full px-4 sm:px-6'
              }`}
            >
              {/* Left Zone: Editorial Serif Brand Wordmark */}
              <div className="flex items-center min-w-0 shrink">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setView(currentUser ? 'offers' : 'welcome')}
                  className="font-display text-[17px] sm:text-xl font-semibold tracking-tight text-ink hover:text-brand transition-colors whitespace-nowrap truncate"
                >
                  {t.brand}
                </motion.button>
              </div>

              {/* Center Zone: Desktop Nav (hidden completely when compressed into clean floating pill) */}
              <AnimatePresence mode="wait" initial={false}>
                {!isHeaderCompressed && (
                  <motion.nav
                    key="top-desktop-nav"
                    aria-label="Navigation principale"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.38, ease: EDITORIAL_EASE }}
                    className="hidden lg:flex items-center gap-6 text-sm font-medium text-ink-soft"
                  >
                    {(
                      [
                        {
                          id: 'offers' as const,
                          label: t.nav.offers,
                          icon: Compass,
                          active:
                            view === 'offers' ||
                            (view === 'offer-detail' &&
                              offerReturnView === 'offers'),
                          tip:
                            locale === 'fr'
                              ? 'Consulter tous les trajets disponibles et la carte'
                              : 'Browse all available campus rides and map',
                        },
                        {
                          id: 'planner' as const,
                          label: locale === 'fr' ? 'Carte' : 'Map',
                          icon: MapIcon,
                          active:
                            view === 'planner' ||
                            (view === 'offer-detail' &&
                              offerReturnView === 'planner'),
                          tip:
                            locale === 'fr'
                              ? 'Planifier votre itinéraire A → B sur la carte interactive'
                              : 'Plan your A → B campus route live on the interactive map',
                        },
                        {
                          id: 'favorites' as const,
                          label:
                            favoriteIds.length > 0
                              ? `${t.nav.favorites} (${favoriteIds.length})`
                              : t.nav.favorites,
                          icon: Bookmark,
                          active:
                            view === 'favorites' ||
                            (view === 'offer-detail' &&
                              offerReturnView === 'favorites'),
                          tip:
                            locale === 'fr'
                              ? 'Retrouver vos offres sauvegardées en favoris'
                              : 'Access your bookmarked carpool offers',
                        },
                        {
                          id: 'messages' as const,
                          label: t.nav.messages,
                          icon: MessageSquare,
                          active:
                            view === 'messages' || view === 'contact-flow',
                          tip:
                            locale === 'fr'
                              ? 'Ouvrir vos conversations étudiantes'
                              : 'Open your student inbox',
                        },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      return (
                        <Tooltip key={item.id} content={item.tip}>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            onClick={() => handleNavigate(item.id)}
                            className={`relative py-2 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                              item.active
                                ? 'text-ink font-semibold'
                                : 'hover:text-ink'
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                item.active ? 'text-brand' : 'text-ink-soft'
                              }`}
                            />
                            <span>{item.label}</span>
                            {item.active && (
                              <motion.span
                                layoutId="top-nav-active-underline"
                                transition={EDITORIAL_SPRING}
                                className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-brand"
                              />
                            )}
                          </motion.button>
                        </Tooltip>
                      );
                    })}
                  </motion.nav>
                )}
              </AnimatePresence>

              {/* Right Zone: Theme Toggle | FR/EN Toggle | Auth Actions (hidden when compressed) | Clean Animated Hamburger (NO black container) */}
              <div className="flex items-center gap-2 shrink-0">
                <div
                  className={`flex items-center gap-2 ${
                    isHeaderCompressed ? 'hidden' : 'flex'
                  }`}
                >
                  {/* Animated Light / Dark Theme Toggle */}
                  <Tooltip
                    content={
                      theme === 'light'
                        ? locale === 'fr'
                          ? 'Activer le mode sombre'
                          : 'Switch to dark mode'
                        : locale === 'fr'
                          ? 'Revenir au thème clair crème'
                          : 'Switch to cream light mode'
                    }
                    align="end"
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.93 }}
                      onClick={toggleTheme}
                      data-testid="theme-toggle-button"
                      aria-label={
                        theme === 'light'
                          ? locale === 'fr'
                            ? 'Activer le mode sombre'
                            : 'Switch to dark mode'
                          : locale === 'fr'
                            ? 'Activer le mode clair'
                            : 'Switch to light mode'
                      }
                      className="min-h-[38px] min-w-[38px] px-2 rounded-lg border border-border bg-surface-muted/70 hover:bg-surface-muted text-ink inline-flex items-center justify-center transition-colors"
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {theme === 'light' ? (
                          <motion.span
                            key="moon-icon"
                            initial={{ opacity: 0, rotate: -35, scale: 0.8 }}
                            animate={{ opacity: 1, rotate: 0, scale: 1 }}
                            exit={{ opacity: 0, rotate: 35, scale: 0.8 }}
                            transition={{ duration: 0.22 }}
                            className="inline-flex"
                          >
                            <Moon className="w-4 h-4 text-brand" />
                          </motion.span>
                        ) : (
                          <motion.span
                            key="sun-icon"
                            initial={{ opacity: 0, rotate: -35, scale: 0.8 }}
                            animate={{ opacity: 1, rotate: 0, scale: 1 }}
                            exit={{ opacity: 0, rotate: 35, scale: 0.8 }}
                            transition={{ duration: 0.22 }}
                            className="inline-flex"
                          >
                            <Sun className="w-4 h-4 text-highlight" />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.button>
                  </Tooltip>

                  {/* Single 1-Click Language Toggle */}
                  <Tooltip
                    content={
                      locale === 'fr'
                        ? 'Cliquer pour traduire toute l’application en anglais (EN)'
                        : 'Click to translate the entire app into French (FR)'
                    }
                    align="end"
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={toggleLocale}
                      aria-label={
                        locale === 'fr'
                          ? 'Changer la langue en anglais'
                          : 'Switch language to French'
                      }
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-border bg-surface-muted/70 hover:bg-surface-muted text-xs font-mono font-semibold text-ink inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5 text-brand" />
                      <span>{locale.toUpperCase()}</span>
                    </motion.button>
                  </Tooltip>

                  <span
                    aria-hidden="true"
                    className="h-5 w-px bg-border shrink-0"
                  />

                  {currentUser ? (
                    <>
                      <Tooltip
                        content={
                          locale === 'fr'
                            ? `Profil de ${currentUser.firstName} · Paramètres & Déconnexion`
                            : `${currentUser.firstName}’s profile · Settings & Sign out`
                        }
                        align="end"
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => setView('profile')}
                          aria-label={t.nav.profile}
                          className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                            view === 'profile'
                              ? 'border-brand bg-brand/10 text-brand'
                              : 'border-border bg-surface text-ink hover:border-brand/50'
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full bg-brand text-brand-fg text-[10px] font-bold flex items-center justify-center">
                            {currentUser.firstName.slice(0, 1).toUpperCase()}
                          </span>
                          <span className="hidden sm:inline">
                            {currentUser.firstName}
                          </span>
                        </motion.button>
                      </Tooltip>

                      <Tooltip
                        content={
                          locale === 'fr'
                            ? 'Publier une nouvelle offre de covoiturage guidée'
                            : 'Publish a new guided campus carpool offer'
                        }
                        align="end"
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => {
                            setEditingOffer(null);
                            setPublishPrefill(null);
                            setView('publish');
                          }}
                          className="min-h-[38px] px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <span className="sm:hidden">
                            {locale === 'fr' ? 'Publier' : 'Post'}
                          </span>
                          <span className="hidden sm:inline">
                            {t.nav.postOffer}
                          </span>
                        </motion.button>
                      </Tooltip>
                    </>
                  ) : (
                    <>
                      <Tooltip
                        content={
                          locale === 'fr'
                            ? 'Ouvrir la page d’inscription + onboarding adaptatif'
                            : 'Open full sign-up page + adaptive onboarding'
                        }
                        align="end"
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => openAuthFlow('signup')}
                          aria-label={
                            locale === 'fr'
                              ? 'S’inscrire — créer un compte'
                              : 'Sign up — create an account'
                          }
                          className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-border bg-surface hover:border-brand hover:text-brand text-ink text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <UserPlus className="w-4 h-4" />
                          <span className="hidden sm:inline">
                            {locale === 'fr' ? 'S’inscrire' : 'Sign up'}
                          </span>
                        </motion.button>
                      </Tooltip>

                      <Tooltip
                        content={
                          locale === 'fr'
                            ? 'Se connecter avec Google, Apple, courriel ou compte pilote'
                            : 'Sign in with Google, Apple, email, or pilot account'
                        }
                        align="end"
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => openAuthFlow('signin')}
                          className="min-h-[38px] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          {t.nav.signIn}
                        </motion.button>
                      </Tooltip>
                    </>
                  )}
                </div>

                {/* Clean Animated Morphing Hamburger Button — zero black container around it */}
                <Tooltip
                  content={
                    menuOpen
                      ? locale === 'fr'
                        ? 'Fermer le menu plein écran'
                        : 'Close full-screen menu'
                      : locale === 'fr'
                        ? 'Ouvrir le menu plein écran avec aperçu en direct'
                        : 'Open full-screen menu with live page previews'
                  }
                  align="end"
                >
                  <motion.button
                    type="button"
                    layout
                    whileTap={{ scale: 0.93 }}
                    onClick={() => setMenuOpen((prev) => !prev)}
                    data-testid="header-hamburger-button"
                    aria-label={
                      menuOpen
                        ? locale === 'fr'
                          ? 'Fermer le menu'
                          : 'Close navigation menu'
                        : locale === 'fr'
                          ? 'Ouvrir le menu de navigation'
                          : 'Open navigation menu'
                    }
                    aria-expanded={menuOpen}
                    aria-haspopup="dialog"
                    className={`${
                      isHeaderCompressed || menuOpen
                        ? 'inline-flex'
                        : 'inline-flex lg:hidden'
                    } min-h-[40px] min-w-[40px] px-2 py-1.5 rounded-full text-ink hover:bg-surface-muted hover:text-brand transition-colors items-center justify-center`}
                  >
                    <span
                      aria-hidden="true"
                      className="relative w-5 h-3.5 flex flex-col justify-between"
                    >
                      <motion.span
                        animate={
                          menuOpen
                            ? { rotate: 45, y: 6 }
                            : { rotate: 0, y: 0 }
                        }
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 30,
                        }}
                        className="block h-[2px] w-full rounded-full bg-current origin-center"
                      />
                      <motion.span
                        animate={
                          menuOpen
                            ? { opacity: 0, scaleX: 0.3 }
                            : { opacity: 1, scaleX: 1 }
                        }
                        transition={{ duration: 0.16 }}
                        className="block h-[2px] w-full rounded-full bg-current origin-center"
                      />
                      <motion.span
                        animate={
                          menuOpen
                            ? { rotate: -45, y: -6 }
                            : { rotate: 0, y: 0 }
                        }
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 30,
                        }}
                        className="block h-[2px] w-full rounded-full bg-current origin-center"
                      />
                    </span>
                  </motion.button>
                </Tooltip>
              </div>
            </div>
          </header>

          {/* Animated Editorial Floating Confirmation Toast */}
          <AnimatePresence>
            {toastMessage && (
              <motion.div
                key={toastMessage}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
                role="status"
                className="bg-brand text-brand-fg text-xs sm:text-sm font-medium py-2.5 px-4 text-center shadow-sm"
              >
                {toastMessage}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Content Viewport */}
          <main className="flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={view}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
              >
                {view === 'welcome' && (
                  <AuthPanel
                    locale={locale}
                    theme={theme}
                    t={t}
                    schools={schools}
                    offers={publicOffers}
                    customReviews={customReviews}
                    authLoading={authLoading}
                    authError={authError}
                    onOpenAuthModal={(mode) => openAuthFlow(mode, 'welcome')}
                    onPilotSignIn={() => handlePilotSignIn(false)}
                    onBrowseGuest={() => setView('offers')}
                    onOpenPlanner={(origin, destination) => {
                      if (origin || destination) {
                        setPlannerInit({
                          origin: origin || plannerInit.origin,
                          destination: destination || plannerInit.destination,
                        });
                      }
                      setView('planner');
                    }}
                    onSelectOffer={(offer) => {
                      setOfferReturnView('welcome');
                      setSelectedOffer(offer);
                      setView('offer-detail');
                    }}
                    onViewDriver={handleViewDriver}
                    onOpenPwaModal={openMobileAppFlow}
                  />
                )}

                {view === 'auth' && (
                  <AuthFlowView
                    initialMode={authMode}
                    locale={locale}
                    t={t}
                    schools={schools}
                    authLoading={authLoading}
                    authError={authError}
                    onBack={() =>
                      setView(
                        authReturnView === 'auth' ? 'welcome' : authReturnView
                      )
                    }
                    onGoogleSignIn={handleGoogleSignIn}
                    onAppleSignIn={handleAppleSignIn}
                    onSchoolAuthSuccess={handleSchoolAuthSuccess}
                    onPilotSignIn={handlePilotSignIn}
                  />
                )}

                {view === 'onboarding' && currentUser && (
                  <OnboardingFlowView
                    currentUser={currentUser}
                    schools={schools}
                    locale={locale}
                    t={t}
                    onSchoolAdded={(added) => {
                      setSchools((prev) =>
                        prev.some((s) => s.id === added.id)
                          ? prev
                          : [...prev, added]
                      );
                    }}
                    onComplete={handleCompleteOnboarding}
                    onSkipToOffers={() => setView('offers')}
                  />
                )}

                {view === 'offers' && (
                  <OffersBoard
                    offers={publicOffers}
                    loading={offersLoading}
                    error={offersError}
                    locale={locale}
                    theme={theme}
                    t={t}
                    mapsApiKey={mapsApiKey}
                    customReviews={customReviews}
                    departureFilter={departureFilter}
                    destinationFilter={destinationFilter}
                    dateFilter={dateFilter}
                    onDepartureFilterChange={setDepartureFilter}
                    onDestinationFilterChange={setDestinationFilter}
                    onDateFilterChange={setDateFilter}
                    onClearFilters={() => {
                      setDepartureFilter('');
                      setDestinationFilter('');
                      setDateFilter('');
                    }}
                    onSelectOffer={(offer) => {
                      setOfferReturnView('offers');
                      setSelectedOffer(offer);
                      setView('offer-detail');
                    }}
                    onViewDriver={handleViewDriver}
                    onPublishClick={() => {
                      setEditingOffer(null);
                      setPublishPrefill(null);
                      setView('publish');
                    }}
                    onOpenPlanner={() => setView('planner')}
                    favoriteIds={favoriteIds}
                    onToggleFavorite={handleToggleFavorite}
                  />
                )}

                {view === 'planner' && (
                  <TripPlannerView
                    offers={publicOffers}
                    locale={locale}
                    theme={theme}
                    t={t}
                    mapsApiKey={mapsApiKey}
                    customReviews={customReviews}
                    initialOrigin={plannerInit.origin}
                    initialDestination={plannerInit.destination}
                    onSelectOffer={(offer) => {
                      setOfferReturnView('planner');
                      setSelectedOffer(offer);
                      setView('offer-detail');
                    }}
                    onViewDriver={handleViewDriver}
                    onPublishPlannedRoute={(prefill) => {
                      setEditingOffer(null);
                      setPublishPrefill(prefill);
                      setView('publish');
                    }}
                    onOpenOffers={() => setView('offers')}
                  />
                )}

                {view === 'favorites' && currentUser && (
                  <FavoritesView
                    offers={favoriteOffers}
                    loading={favoritesLoading}
                    locale={locale}
                    t={t}
                    customReviews={customReviews}
                    onSelectOffer={(offer) => {
                      setOfferReturnView('favorites');
                      setSelectedOffer(offer);
                      setView('offer-detail');
                    }}
                    onViewDriver={handleViewDriver}
                    onToggleFavorite={handleToggleFavorite}
                    onBrowseOffers={() => setView('offers')}
                  />
                )}

                {view === 'offer-detail' && selectedOffer && (
                  <OfferDetail
                    offer={selectedOffer}
                    currentUser={currentUser}
                    locale={locale}
                    theme={theme}
                    t={t}
                    mapsApiKey={mapsApiKey}
                    customReviews={customReviews}
                    onBack={() => setView(offerReturnView)}
                    onContact={handleContactDriver}
                    onViewDriver={handleViewDriver}
                    onRequireAuth={() => openAuthFlow('signin', 'offer-detail')}
                    onReportOffer={(offerId) =>
                      openReportFlow(
                        'offer',
                        offerId,
                        selectedOffer.authorId,
                        selectedOffer.author.firstName
                      )
                    }
                    onBlockDriver={handleBlockUser}
                    isFavorite={favoriteIds.includes(selectedOffer.id)}
                    onToggleFavorite={handleToggleFavorite}
                    onCheckReservation={handleCheckReservation}
                    onToggleReservation={handleToggleReservation}
                  />
                )}

                {view === 'contact-flow' && contactOffer && currentUser && (
                  <ContactBookingFlow
                    offer={contactOffer}
                    currentUser={currentUser}
                    locale={locale}
                    t={t}
                    onBack={() => {
                      setSelectedOffer(contactOffer);
                      setView('offer-detail');
                    }}
                    onSubmitMessage={handleContactBookingSubmit}
                    onOpenMessages={() => setView('messages')}
                    onBackToOffers={() => setView('offers')}
                  />
                )}

                {view === 'report-flow' && (
                  <SafetyReportFlow
                    targetType={reportContext.targetType}
                    targetId={reportContext.targetId}
                    targetAuthorId={reportContext.targetAuthorId}
                    targetAuthorName={reportContext.targetAuthorName}
                    locale={locale}
                    t={t}
                    onBack={() => setView(reportContext.returnView)}
                    onSubmitReport={handleSubmitReport}
                    onBlockUser={handleBlockUser}
                  />
                )}

                {view === 'mobile-app' && (
                  <MobileAppFlow
                    locale={locale}
                    onBack={() => setView(mobileReturnView)}
                    onOpenPlanner={() => setView('planner')}
                  />
                )}

                {view === 'driver-profile' && selectedDriver && (
                  <DriverProfileView
                    driver={selectedDriver}
                    allOffers={publicOffers}
                    currentUser={currentUser}
                    customReviews={customReviews}
                    locale={locale}
                    onBack={() => setView(driverReturnView)}
                    onSelectOffer={(offer) => {
                      setOfferReturnView('driver-profile');
                      setSelectedOffer(offer);
                      setView('offer-detail');
                    }}
                    onAddReview={handleAddDriverReview}
                  />
                )}

                {view === 'publish' && (
                  <PublishOfferForm
                    currentUser={currentUser}
                    editingOffer={editingOffer}
                    prefillRoute={publishPrefill}
                    locale={locale}
                    t={t}
                    mapsApiKey={mapsApiKey}
                    onSubmit={handlePublishOrUpdateOffer}
                    onCancel={() => {
                      setEditingOffer(null);
                      setPublishPrefill(null);
                      setView(editingOffer ? 'my-offers' : 'offers');
                    }}
                    onOpenAuth={(mode) => openAuthFlow(mode, 'publish')}
                    onPilotSignIn={() => handlePilotSignIn(false)}
                    onViewMyOffers={() => {
                      setEditingOffer(null);
                      setPublishPrefill(null);
                      setView('my-offers');
                    }}
                    onViewAllOffers={() => {
                      setEditingOffer(null);
                      setPublishPrefill(null);
                      setView('offers');
                    }}
                  />
                )}

                {view === 'my-offers' && currentUser && (
                  <MyOffersView
                    offers={myOffers}
                    loading={myOffersLoading}
                    locale={locale}
                    t={t}
                    onPublishClick={() => {
                      setEditingOffer(null);
                      setPublishPrefill(null);
                      setView('publish');
                    }}
                    onEditOffer={(offer) => {
                      setEditingOffer(offer);
                      setPublishPrefill(null);
                      setView('publish');
                    }}
                    onToggleStatus={handleToggleOfferStatus}
                    onDeleteOffer={handleDeleteOffer}
                  />
                )}

                {view === 'messages' && (
                  <MessagesView
                    currentUser={currentUser}
                    conversations={conversations}
                    selectedConversationId={selectedConvId}
                    messages={threadMessages}
                    pendingDraftOffer={pendingDraftOffer}
                    initialDraftText={initialDraftText}
                    loadingInbox={inboxLoading}
                    loadingThread={threadLoading}
                    locale={locale}
                    t={t}
                    onSelectConversation={(id) => {
                      setPendingDraftOffer(null);
                      setSelectedConvId(id);
                    }}
                    onSendInExisting={handleSendInExisting}
                    onStartNewConversation={handleStartNewConversation}
                    onReportMessage={(messageId) =>
                      openReportFlow('message', messageId)
                    }
                    onBlockUser={handleBlockUser}
                    onBrowseOffers={() => setView('offers')}
                    onOpenAuth={(mode) => openAuthFlow(mode, 'messages')}
                    onPilotSignIn={() => handlePilotSignIn(false)}
                  />
                )}

                {view === 'profile' && (
                  <ProfileView
                    user={currentUser}
                    schools={schools}
                    blockedUsers={blockedUsers}
                    adminReports={adminReports}
                    locale={locale}
                    t={t}
                    onLocaleChange={handleLocaleChange}
                    onUpdateProfile={handleUpdateProfile}
                    onExportData={handleExportUserData}
                    onUnblockUser={handleUnblockUser}
                    onUpdateReportStatus={handleUpdateReportStatus}
                    onDeleteAccount={handleDeleteAccount}
                    onSignOut={handleSignOut}
                    onOpenAuth={(mode) => openAuthFlow(mode, 'profile')}
                    onPilotSignIn={() => handlePilotSignIn(false)}
                  />
                )}

                {(view === 'terms' || view === 'privacy') && (
                  <LegalView
                    mode={view}
                    locale={locale}
                    t={t}
                    onBack={() => setView(previousView)}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>

          {/* Editorial 4-Column Footer */}
          <footer className="border-t border-border bg-surface mt-16 transition-colors">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 text-sm">
              {/* Col 1: Brand, Mission & Official Logos */}
              <div className="lg:col-span-4 space-y-3">
                <p className="font-display text-xl font-semibold text-ink tracking-tight">
                  {t.brand}
                </p>
                <p className="text-xs text-ink-soft leading-relaxed max-w-sm">
                  {locale === 'fr'
                    ? 'La plateforme gratuite de covoiturage entre étudiants d’universités, cégeps et centres de formation du Québec. Zéro commission, respect strict de la Loi 25.'
                    : 'Free peer-to-peer carpooling for universities, colleges, and training centers across Quebec. Zero platform fees and strict Law 25 privacy.'}
                </p>
                <div className="flex items-center gap-4 pt-1 text-xs text-ink-soft">
                  <span className="inline-flex items-center gap-1.5">
                    <GoogleLogo className="w-3.5 h-3.5" />
                    <span>Google</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <AppleLogo className="w-3.5 h-3.5" />
                    <span>Apple</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <GoogleMapsLogo className="w-3.5 h-3.5" />
                    <span>Maps</span>
                  </span>
                </div>
              </div>

              {/* Col 2: Navigation */}
              <div className="lg:col-span-2 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink">
                  {locale === 'fr' ? 'Explorer' : 'Explore'}
                </p>
                <ul className="space-y-2 text-xs text-ink-soft">
                  <li>
                    <button
                      type="button"
                      onClick={() => handleNavigate('offers')}
                      className="hover:text-brand transition-colors"
                    >
                      {t.nav.offers}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => handleNavigate('planner')}
                      className="hover:text-brand transition-colors"
                    >
                      {locale === 'fr' ? 'Carte & Planifier' : 'Map & Planner'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => handleNavigate('favorites')}
                      className="hover:text-brand transition-colors"
                    >
                      {t.nav.favorites}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => handleNavigate('messages')}
                      className="hover:text-brand transition-colors"
                    >
                      {t.nav.messages}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => handleNavigate('profile')}
                      className="hover:text-brand transition-colors"
                    >
                      {t.nav.profile}
                    </button>
                  </li>
                </ul>
              </div>

              {/* Col 3: Safety & Legal */}
              <div className="lg:col-span-3 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink">
                  {locale === 'fr'
                    ? 'Sécurité & Conformité'
                    : 'Safety & Legal'}
                </p>
                <ul className="space-y-2 text-xs text-ink-soft">
                  <li className="flex items-center gap-1.5 text-success font-medium">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {locale === 'fr'
                        ? 'Modération humaine sous 24 h'
                        : 'Human moderation under 24h'}
                    </span>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => openLegal('terms')}
                      className="hover:text-brand underline-offset-4 hover:underline"
                    >
                      {t.legal.termsLink}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => openLegal('privacy')}
                      className="hover:text-brand underline-offset-4 hover:underline"
                    >
                      {t.legal.privacyLink}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => openAuthFlow('signup')}
                      className="hover:text-brand underline-offset-4 hover:underline"
                    >
                      {locale === 'fr'
                        ? 'Ajouter mon école / centre de formation'
                        : 'Register my school / training center'}
                    </button>
                  </li>
                </ul>
              </div>

              {/* Col 4: Mobile App Download Card */}
              <div className="lg:col-span-3">
                <div className="p-4 rounded-xl bg-surface-muted/70 border border-border space-y-2.5">
                  <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-brand" />
                    <span>
                      {locale === 'fr'
                        ? 'Version mobile (iOS & Android)'
                        : 'Mobile App (iOS & Android)'}
                    </span>
                  </p>
                  <p className="text-[11px] text-ink-soft leading-relaxed">
                    {locale === 'fr'
                      ? 'Installez RideMate Campus sur votre écran d’accueil pour retrouver vos trajets et la carte en un geste.'
                      : 'Install RideMate Campus on your home screen for one-tap map & commute access.'}
                  </p>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={openMobileAppFlow}
                    className="w-full min-h-[38px] px-3 py-2 text-xs font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg transition-colors"
                  >
                    {locale === 'fr'
                      ? 'Télécharger l’application'
                      : 'Download Mobile App'}
                  </motion.button>
                </div>
              </div>
            </div>

            <div className="border-t border-border py-4 px-4 sm:px-6">
              <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-ink-soft">
                <p>© 2026 RideMate Campus · Montréal & Québec</p>
                <p>
                  {locale === 'fr'
                    ? 'Covoiturage non lucratif entre étudiants · Aucun paiement intégré'
                    : 'Non-profit student carpooling · No in-app payments'}
                </p>
              </div>
            </div>
          </footer>

          {/* Mobile Bottom Tab Bar */}
          <nav
            aria-label="Navigation mobile"
            className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-surface/95 backdrop-blur-md border-t border-border grid grid-cols-5 items-center"
          >
            <button
              type="button"
              onClick={() => handleNavigate('offers')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                view === 'offers' || view === 'offer-detail'
                  ? 'text-brand font-semibold'
                  : 'text-ink-soft'
              }`}
            >
              <Search className="w-5 h-5" />
              <span className="truncate">{t.nav.offers}</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('planner')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                view === 'planner'
                  ? 'text-brand font-semibold'
                  : 'text-ink-soft'
              }`}
            >
              <MapIcon className="w-5 h-5" />
              <span className="truncate">
                {locale === 'fr' ? 'Carte' : 'Map'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingOffer(null);
                setPublishPrefill(null);
                setView('publish');
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                view === 'publish'
                  ? 'text-brand font-semibold'
                  : 'text-ink-soft'
              }`}
            >
              <PlusCircle className="w-5 h-5" />
              <span className="truncate">
                {locale === 'fr' ? 'Publier' : 'Post'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('messages')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                view === 'messages' || view === 'contact-flow'
                  ? 'text-brand font-semibold'
                  : 'text-ink-soft'
              }`}
            >
              <MessageSquare className="w-5 h-5" />
              <span className="truncate">{t.nav.messages}</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('profile')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                view === 'profile'
                  ? 'text-brand font-semibold'
                  : 'text-ink-soft'
              }`}
            >
              <User className="w-5 h-5" />
              <span className="truncate">{t.nav.profile}</span>
            </button>
          </nav>

          {/* Full-Screen 100% Viewport Interactive Menu with Live Hover Page Previews */}
          <FullScreenMenu
            open={menuOpen}
            view={view}
            currentUser={currentUser}
            favoriteCount={favoriteIds.length}
            offerCount={publicOffers.length}
            locale={locale}
            theme={theme}
            t={t}
            onClose={() => setMenuOpen(false)}
            onNavigate={handleNavigate}
            onOpenAuth={(mode) => openAuthFlow(mode)}
            onToggleLocale={toggleLocale}
            onToggleTheme={toggleTheme}
            onSignOut={handleSignOut}
          />

          {/* Offline Network Indicator */}
          <OfflineIndicator locale={locale} />
        </div>
      </MapsProviderShell>
    </MotionConfig>
  );
}
