'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AdminMemberItem,
  AdminReportItem,
  BlockedUserItem,
  ConversationSummary,
  DemoPersonaId,
  DriverFuelLedgerEntry,
  DriverLedgerSummary,
  MockEventLogEntry,
  RegularRider,
  ResilienceConfig,
  RideOffer,
  RideTemplate,
  SchoolItem,
  SeatBooking,
  UserProfile,
} from '@/components/types';
import { getApiClient, isMockMode, type ApiError } from '@/lib/api/client';
import { invalidateMemoryStoreCache, MOCK_STORE_KEY } from '@/lib/mock/store';
import { summarizeDriverLedger } from '@/lib/ridemate-rules';
import { dispatchAppNotification } from '@/lib/notifications';
import { useToast } from './ToastProvider';
import { useThemeLocale } from './ThemeLocaleProvider';
import { useAnalytics } from './AnalyticsProvider';

export type RoleViewMode = 'passenger' | 'driver';

const ROLE_VIEW_STORAGE_KEY = 'ridemate_role_view_v1';

interface RideMateStoreContextValue {
  mockMode: boolean;
  sessionReady: boolean;
  offersHydrated: boolean;
  currentUser: UserProfile | null;
  activeRoleView: RoleViewMode;
  setActiveRoleView: (mode: RoleViewMode, silent?: boolean) => void;
  activePersona: DemoPersonaId;
  schools: SchoolItem[];
  blockedUsers: BlockedUserItem[];
  publicOffers: RideOffer[];
  myOffers: RideOffer[];
  favorites: RideOffer[];
  favoriteIds: number[];
  bookings: SeatBooking[];
  conversations: ConversationSummary[];
  adminReports: AdminReportItem[];
  adminMembers: AdminMemberItem[];
  pendingApprovalsCount: number;
  openReportsCount: number;
  rideTemplates: RideTemplate[];
  driverLedger: DriverFuelLedgerEntry[];
  ledgerSummary: DriverLedgerSummary;
  regularRiders: RegularRider[];
  unreadMessagesCount: number;
  pendingDriverRequestsCount: number;
  isOffline: boolean;
  resilience: ResilienceConfig;
  eventLog: MockEventLogEntry[];
  hideMobileBottomNav: boolean;
  setHideMobileBottomNav: (hidden: boolean) => void;
  refreshAll: () => Promise<void>;
  refreshOffers: () => Promise<void>;
  refreshMessages: () => Promise<void>;
  refreshBookings: () => Promise<void>;
  refreshDriverSuite: () => Promise<void>;
  refreshAdminMembers: () => Promise<void>;
  switchDemoPersona: (persona: DemoPersonaId) => Promise<void>;
  resetDemoData: () => Promise<void>;
  updateResilience: (patch: Partial<ResilienceConfig>) => void;
  signOut: () => Promise<void>;
  signInPilot: (role?: 'student' | 'admin') => Promise<UserProfile>;
  toggleFavorite: (offerId: number) => Promise<void>;
  cleanExpiredFavorites: () => Promise<void>;
}

const RideMateStoreContext = createContext<RideMateStoreContextValue | null>(
  null
);

function inferPersona(user: UserProfile | null): DemoPersonaId {
  if (!user) return 'guest';
  if (user.role === 'admin' || user.id === 109) return 'admin';
  if (user.id === 102) return 'camille';
  if (user.id === 106) return 'nadia';
  return 'alex';
}

export function RideMateStoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const api = getApiClient();
  const mockMode = isMockMode();
  const { pushToast } = useToast();
  const { t } = useThemeLocale();
  const { track } = useAnalytics();

  const [sessionReady, setSessionReady] = useState(false);
  const [offersHydrated, setOffersHydrated] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [activeRoleView, setActiveRoleViewState] =
    useState<RoleViewMode>('passenger');
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);
  const [publicOffers, setPublicOffers] = useState<RideOffer[]>([]);
  const [myOffers, setMyOffers] = useState<RideOffer[]>([]);
  const [favorites, setFavorites] = useState<RideOffer[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<number[]>([]);
  const [bookings, setBookings] = useState<SeatBooking[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const lastNotifiedMsgByConvRef = useRef<Map<number, number>>(new Map());
  const convNotificationsSeededRef = useRef(false);
  const lastNotifiedReportIdsRef = useRef<Set<number>>(new Set());
  const reportNotificationsSeededRef = useRef(false);
  const [adminReports, setAdminReports] = useState<AdminReportItem[]>([]);
  const [adminMembers, setAdminMembers] = useState<AdminMemberItem[]>([]);
  const [rideTemplates, setRideTemplates] = useState<RideTemplate[]>([]);
  const [driverLedger, setDriverLedger] = useState<DriverFuelLedgerEntry[]>([]);
  const [ledgerSummary, setLedgerSummary] = useState<DriverLedgerSummary>(() =>
    summarizeDriverLedger([])
  );
  const [regularRiders, setRegularRiders] = useState<RegularRider[]>([]);
  const [browserOffline, setBrowserOffline] = useState(false);
  const [resilience, setResilience] = useState<ResilienceConfig>(() =>
    api.getResilienceConfig
      ? api.getResilienceConfig()
      : { latencyMs: 0, failNextRequest: false, offlineMode: false }
  );
  const [eventLog, setEventLog] = useState<MockEventLogEntry[]>([]);
  const [hideMobileBottomNav, setHideMobileBottomNav] = useState(false);

  const setActiveRoleView = useCallback(
    (mode: RoleViewMode, silent = false) => {
      setActiveRoleViewState(mode);
      try {
        window.localStorage.setItem(ROLE_VIEW_STORAGE_KEY, mode);
      } catch {
        // Ignore storage errors
      }
      if (!silent) {
        pushToast({
          message:
            mode === 'driver'
              ? t.nav.roleSwitchToDriverToast
              : t.nav.roleSwitchToPassengerToast,
          variant: 'info',
        });
      }
    },
    [pushToast, t.nav.roleSwitchToDriverToast, t.nav.roleSwitchToPassengerToast]
  );

  const syncMockMeta = useCallback(() => {
    if (api.getEventLog) setEventLog(api.getEventLog());
    if (api.getResilienceConfig) setResilience(api.getResilienceConfig());
  }, [api]);

  const refreshOffers = useCallback(async () => {
    if (!currentUser) {
      setPublicOffers([]);
      setMyOffers([]);
      return;
    }
    const [pub, mine] = await Promise.all([
      api.listPublicOffers().catch(() => []),
      api.listMyOffers().catch(() => []),
    ]);
    setPublicOffers(pub);
    setMyOffers(mine);
    syncMockMeta();
  }, [api, currentUser, syncMockMeta]);

  const refreshMessages = useCallback(async () => {
    if (!currentUser) {
      setConversations([]);
      return;
    }
    const convs = await api.listConversations().catch(() => []);
    setConversations(convs);
    syncMockMeta();
  }, [api, currentUser, syncMockMeta]);

  const refreshBookings = useCallback(async () => {
    if (!currentUser) {
      setBookings([]);
      return;
    }
    const list = await api.listBookings().catch(() => []);
    setBookings(list);
    syncMockMeta();
  }, [api, currentUser, syncMockMeta]);

  const refreshDriverSuite = useCallback(async () => {
    if (!currentUser) {
      setRideTemplates([]);
      setDriverLedger([]);
      setLedgerSummary(summarizeDriverLedger([]));
      setRegularRiders([]);
      return;
    }
    const [tplRes, ledgerRes, regRes] = await Promise.allSettled([
      api.listRideTemplates(),
      api.listDriverLedger('all'),
      api.listRegularRiders(),
    ]);
    if (tplRes.status === 'fulfilled') setRideTemplates(tplRes.value);
    if (ledgerRes.status === 'fulfilled') {
      setDriverLedger(ledgerRes.value.entries);
      setLedgerSummary(ledgerRes.value.summary);
    }
    if (regRes.status === 'fulfilled') setRegularRiders(regRes.value);
    syncMockMeta();
  }, [api, currentUser, syncMockMeta]);

  const refreshAll = useCallback(async () => {
    try {
      const session = await api.getSession();
      setCurrentUser(session.user);
      if (session.user) {
        try {
          const stored = window.localStorage.getItem(ROLE_VIEW_STORAGE_KEY);
          if (stored === 'driver' || stored === 'passenger') {
            setActiveRoleViewState(stored);
          } else {
            setActiveRoleViewState(
              session.user.commuteRole === 'driver' ? 'driver' : 'passenger'
            );
          }
        } catch {
          // Ignore
        }
      }
      setSchools(session.schools);
      setBlockedUsers(session.blockedUsers);
      // Unblock UI shell immediately once auth session is known (zero multi-second full-page stall)
      setSessionReady(true);

      if (session.user) {
        // Wave 1: core interactive workspace data
        const [pubRes, mineRes, favsRes, bksRes, convsRes] =
          await Promise.allSettled([
            api.listPublicOffers(),
            api.listMyOffers(),
            api.listFavorites(),
            api.listBookings(),
            api.listConversations(),
          ]);
        if (pubRes.status === 'fulfilled') setPublicOffers(pubRes.value);
        if (mineRes.status === 'fulfilled') setMyOffers(mineRes.value);
        if (favsRes.status === 'fulfilled') {
          setFavorites(favsRes.value.offers);
          setFavoriteIds(favsRes.value.favoriteIds);
        }
        if (bksRes.status === 'fulfilled') setBookings(bksRes.value);
        if (convsRes.status === 'fulfilled') setConversations(convsRes.value);
        setOffersHydrated(true);

        // Wave 2: secondary driver suite & admin moderation
        const [reportsRes, membersRes, tplRes, ledgerRes, regRes] =
          await Promise.allSettled([
            session.user.role === 'admin'
              ? api.listAdminReports()
              : Promise.resolve([]),
            session.user.role === 'admin'
              ? api.listAdminMembers()
              : Promise.resolve([]),
            api.listRideTemplates(),
            api.listDriverLedger('all'),
            api.listRegularRiders(),
          ]);
        if (reportsRes.status === 'fulfilled') setAdminReports(reportsRes.value);
        if (membersRes.status === 'fulfilled') setAdminMembers(membersRes.value);
        if (tplRes.status === 'fulfilled') setRideTemplates(tplRes.value);
        if (ledgerRes.status === 'fulfilled') {
          setDriverLedger(ledgerRes.value.entries);
          setLedgerSummary(ledgerRes.value.summary);
        }
        if (regRes.status === 'fulfilled') setRegularRiders(regRes.value);
      } else {
        setPublicOffers([]);
        setMyOffers([]);
        setFavorites([]);
        setFavoriteIds([]);
        setBookings([]);
        setConversations([]);
        setAdminReports([]);
        setAdminMembers([]);
        setRideTemplates([]);
        setDriverLedger([]);
        setLedgerSummary(summarizeDriverLedger([]));
        setRegularRiders([]);
        setOffersHydrated(false);
      }
      syncMockMeta();
    } catch {
      // Preserve last-known cached state on transient bootstrap failure
    } finally {
      setSessionReady(true);
    }
  }, [api, syncMockMeta]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshAll]);

  // Live background sync (12s visible poll + tab focus/visibility return) in HTTP mode
  // so a driver with /my-offers open sees new passenger bookings without manual reload.
  useEffect(() => {
    if (typeof window === 'undefined' || mockMode || !currentUser || browserOffline) {
      return;
    }
    let lastSyncMs = Date.now();
    let inFlight = false;

    const syncLiveWorkspace = async () => {
      if (inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      lastSyncMs = Date.now();
      try {
        const isAdmin = currentUser.role === 'admin';
        const [pubRes, mineRes, bksRes, convsRes, reportsRes, membersRes] =
          await Promise.allSettled([
            api.listPublicOffers(),
            api.listMyOffers(),
            api.listBookings(),
            api.listConversations(),
            isAdmin ? api.listAdminReports() : Promise.resolve(null),
            isAdmin ? api.listAdminMembers() : Promise.resolve(null),
          ]);
        const anyUnauthorized = [
          pubRes,
          mineRes,
          bksRes,
          convsRes,
          reportsRes,
          membersRes,
        ].some(
          (r) =>
            r.status === 'rejected' &&
            typeof r.reason === 'object' &&
            r.reason !== null &&
            (r.reason as { status?: number }).status === 401
        );
        if (anyUnauthorized) {
          setCurrentUser(null);
          setMyOffers([]);
          setBookings([]);
          setConversations([]);
          setAdminReports([]);
          setAdminMembers([]);
          return;
        }
        if (pubRes.status === 'fulfilled') setPublicOffers(pubRes.value);
        if (mineRes.status === 'fulfilled') setMyOffers(mineRes.value);
        if (bksRes.status === 'fulfilled') setBookings(bksRes.value);
        if (convsRes.status === 'fulfilled') setConversations(convsRes.value);
        if (isAdmin && reportsRes.status === 'fulfilled' && reportsRes.value) {
          setAdminReports(reportsRes.value);
        }
        if (isAdmin && membersRes.status === 'fulfilled' && membersRes.value) {
          setAdminMembers(membersRes.value);
        }
      } catch {
        // Keep current UI state on transient background sync failure
      } finally {
        inFlight = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void syncLiveWorkspace();
    }, 8_000);

    const handleVisibleOrFocus = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSyncMs >= 4_000) {
        void syncLiveWorkspace();
      }
    };

    window.addEventListener('focus', handleVisibleOrFocus);
    document.addEventListener('visibilitychange', handleVisibleOrFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibleOrFocus);
      document.removeEventListener('visibilitychange', handleVisibleOrFocus);
    };
  }, [api, mockMode, currentUser, browserOffline]);

  // Global in-app & device notification whenever a new incoming unread message arrives
  useEffect(() => {
    if (!currentUser) {
      lastNotifiedMsgByConvRef.current.clear();
      convNotificationsSeededRef.current = false;
      return;
    }

    if (!convNotificationsSeededRef.current) {
      for (const conv of conversations) {
        if (conv.lastMessage?.id) {
          lastNotifiedMsgByConvRef.current.set(conv.id, conv.lastMessage.id);
        }
      }
      if (conversations.length > 0 || sessionReady) {
        convNotificationsSeededRef.current = true;
      }
      return;
    }

    for (const conv of conversations) {
      const latest = conv.lastMessage;
      if (!latest?.id) continue;
      const prevSeenId = lastNotifiedMsgByConvRef.current.get(conv.id) ?? 0;
      if (latest.id > prevSeenId) {
        lastNotifiedMsgByConvRef.current.set(conv.id, latest.id);
        if ((conv.unreadCount ?? 0) > 0 && latest.senderId !== currentUser.id) {
          const preview =
            latest.body.length > 70
              ? `${latest.body.slice(0, 67)}…`
              : latest.body;
          pushToast({
            message: t.messages.newMessageToast(conv.peer.firstName, preview),
            variant: 'info',
          });
          void dispatchAppNotification({
            title: `${conv.peer.firstName} · RideMate CSSDA`,
            body: preview,
            tag: `conv-${conv.id}-${latest.id}`,
          });
        }
      }
    }
  }, [conversations, currentUser, sessionReady, pushToast, t.messages]);

  // Global in-app & device notification for administrators whenever safety reports are open/submitted
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') {
      lastNotifiedReportIdsRef.current.clear();
      reportNotificationsSeededRef.current = false;
      return;
    }

    const openReports = adminReports.filter((r) => r.status === 'open');
    const navigateToReports = () => {
      if (typeof window === 'undefined') return;
      if (window.location.pathname.startsWith('/admin')) {
        const el = document.getElementById('moderation-reports');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      window.location.assign('/admin#moderation-reports');
    };

    if (!reportNotificationsSeededRef.current) {
      if (!sessionReady) return;
      for (const rep of openReports) {
        lastNotifiedReportIdsRef.current.add(rep.id);
      }
      reportNotificationsSeededRef.current = true;
      if (openReports.length > 0) {
        pushToast({
          message: t.adminApprovals.openReportsBannerTitle(openReports.length),
          variant: 'warning',
          actionLabel: t.adminApprovals.openReportsAction,
          onAction: navigateToReports,
          durationMs: 7000,
        });
      }
      return;
    }

    const newlyOpened = openReports.filter(
      (rep) => !lastNotifiedReportIdsRef.current.has(rep.id)
    );
    if (newlyOpened.length === 0) return;

    for (const rep of newlyOpened) {
      lastNotifiedReportIdsRef.current.add(rep.id);
    }

    const latest = newlyOpened[0];
    pushToast({
      message: t.adminApprovals.newReportToast(newlyOpened.length),
      variant: 'warning',
      actionLabel: t.adminApprovals.openReportsAction,
      onAction: navigateToReports,
      durationMs: 8000,
    });
    void dispatchAppNotification({
      title: `${t.brand} · ${t.adminApprovals.newReportToast(newlyOpened.length)}`,
      body: latest.details?.trim()
        ? latest.details
        : t.adminApprovals.openReportsBannerBody(newlyOpened.length),
      tag: `admin-report-${latest.id}`,
    });
  }, [adminReports, currentUser, sessionReady, pushToast, t.adminApprovals, t.brand]);

  useEffect(() => {
    if (typeof window === 'undefined' || !mockMode) return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === MOCK_STORE_KEY) {
        invalidateMemoryStoreCache();
        void refreshAll();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [mockMode, refreshAll]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncInitial = () => setBrowserOffline(!window.navigator.onLine);
    const handleOnline = () => {
      setBrowserOffline(false);
      void refreshAll();
    };
    const handleOffline = () => {
      setBrowserOffline(true);
    };
    syncInitial();
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshAll]);

  const switchDemoPersona = useCallback(
    async (persona: DemoPersonaId) => {
      if (!api.switchDemoPersona) return;
      await api.switchDemoPersona(persona);
      track('demo_persona_switched', { persona });
      await refreshAll();
      pushToast({
        message: `${t.demo.personaLabel} : ${t.demo.personas[persona]}`,
        variant: 'info',
      });
    },
    [api, refreshAll, pushToast, t, track]
  );

  const resetDemoData = useCallback(async () => {
    if (!api.resetDemoData) return;
    await api.resetDemoData();
    await refreshAll();
    pushToast({ message: t.demo.resetDone, variant: 'success' });
  }, [api, refreshAll, pushToast, t]);

  const updateResilience = useCallback(
    (patch: Partial<ResilienceConfig>) => {
      if (!api.setResilienceConfig) return;
      const next = api.setResilienceConfig(patch);
      setResilience(next);
    },
    [api]
  );

  const signOut = useCallback(async () => {
    await api.signOut();
    await refreshAll();
    pushToast({ message: t.auth.signOut, variant: 'info' });
  }, [api, pushToast, refreshAll, t]);

  const refreshAdminMembers = useCallback(async () => {
    if (!currentUser || currentUser.role !== 'admin') {
      setAdminMembers([]);
      return;
    }
    const members = await api.listAdminMembers().catch(() => []);
    setAdminMembers(members);
    syncMockMeta();
  }, [api, currentUser, syncMockMeta]);

  const signInPilot = useCallback(
    async (role?: 'student' | 'admin') => {
      const res = await api.signInPilot(role);
      await refreshAll();
      return res.user;
    },
    [api, refreshAll]
  );

  const toggleFavorite = useCallback(
    async (offerId: number) => {
      if (!currentUser) {
        pushToast({ message: t.favorites.signInToSave, variant: 'warning' });
        return;
      }
      const currentlySaved = favoriteIds.includes(offerId);
      // Optimistic update (< 400ms Doherty Threshold)
      setFavoriteIds((prev) =>
        currentlySaved ? prev.filter((id) => id !== offerId) : [...prev, offerId]
      );

      try {
        if (currentlySaved) {
          await api.removeFavorite(offerId);
          setFavorites((prev) => prev.filter((o) => o.id !== offerId));
          track('favorite_toggled', { offerId, saved: false });
          pushToast({
            message: t.favorites.removedToast,
            variant: 'info',
            actionLabel: t.favorites.undoAction,
            onAction: () => {
              setFavoriteIds((prev) =>
                prev.includes(offerId) ? prev : [...prev, offerId]
              );
              void api
                .addFavorite(offerId)
                .then(() => refreshAll())
                .catch((undoErr: ApiError) => {
                  setFavoriteIds((prev) => prev.filter((id) => id !== offerId));
                  pushToast({
                    message: undoErr?.isOffline
                      ? t.errors.offlineAction
                      : t.errors.networkAction,
                    variant: 'error',
                  });
                });
            },
          });
        } else {
          await api.addFavorite(offerId);
          const fresh = await api.listFavorites();
          setFavorites(fresh.offers);
          setFavoriteIds(fresh.favoriteIds);
          track('favorite_toggled', { offerId, saved: true });
          pushToast({ message: t.favorites.savedToast, variant: 'success' });
        }
        syncMockMeta();
      } catch (err) {
        // Revert optimistic update on failure
        setFavoriteIds((prev) =>
          currentlySaved ? [...prev, offerId] : prev.filter((id) => id !== offerId)
        );
        const apiErr = err as ApiError;
        track('api_error', { code: apiErr?.code ?? 'favorite_error' });
        pushToast({
          message: apiErr?.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction,
          variant: 'error',
        });
      }
    },
    [api, currentUser, favoriteIds, pushToast, refreshAll, syncMockMeta, t, track]
  );

  const cleanExpiredFavorites = useCallback(async () => {
    const expiredIds = favorites
      .filter((o) => o.status === 'expired')
      .map((o) => o.id);
    if (expiredIds.length === 0) return;
    try {
      await Promise.all(expiredIds.map((id) => api.removeFavorite(id)));
      await refreshAll();
      pushToast({
        message: t.favorites.cleanedExpiredToast(expiredIds.length),
        variant: 'success',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr?.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    }
  }, [api, favorites, pushToast, refreshAll, t]);

  const unreadMessagesCount = useMemo(
    () =>
      conversations.reduce((sum, conv) => sum + (conv.unreadCount ?? 0), 0),
    [conversations]
  );

  const pendingDriverRequestsCount = useMemo(() => {
    if (!currentUser) return 0;
    const inactiveOfferIds = new Set(
      myOffers
        .filter((o) => o.status === 'expired' || o.status === 'deleted')
        .map((o) => o.id)
    );
    return bookings.filter(
      (b) =>
        b.driverId === currentUser.id &&
        b.status === 'pending' &&
        !inactiveOfferIds.has(b.offerId)
    ).length;
  }, [bookings, currentUser, myOffers]);

  const pendingApprovalsCount = useMemo(() => {
    if (currentUser?.role !== 'admin') return 0;
    return adminMembers.filter(
      (m) =>
        m.accountApprovalStatus === 'pending' ||
        m.driverApprovalStatus === 'pending'
    ).length;
  }, [adminMembers, currentUser?.role]);

  const openReportsCount = useMemo(() => {
    if (currentUser?.role !== 'admin') return 0;
    return adminReports.filter((r) => r.status === 'open').length;
  }, [adminReports, currentUser?.role]);

  const activePersona = useMemo(() => inferPersona(currentUser), [currentUser]);
  const isOffline = browserOffline || resilience.offlineMode;

  const value = useMemo<RideMateStoreContextValue>(
    () => ({
      mockMode,
      sessionReady,
      offersHydrated,
      currentUser,
      activeRoleView,
      setActiveRoleView,
      activePersona,
      schools,
      blockedUsers,
      publicOffers,
      myOffers,
      favorites,
      favoriteIds,
      bookings,
      conversations,
      adminReports,
      adminMembers,
      pendingApprovalsCount,
      openReportsCount,
      rideTemplates,
      driverLedger,
      ledgerSummary,
      regularRiders,
      unreadMessagesCount,
      pendingDriverRequestsCount,
      isOffline,
      resilience,
      eventLog,
      hideMobileBottomNav,
      setHideMobileBottomNav,
      refreshAll,
      refreshOffers,
      refreshMessages,
      refreshBookings,
      refreshDriverSuite,
      refreshAdminMembers,
      switchDemoPersona,
      resetDemoData,
      updateResilience,
      signOut,
      signInPilot,
      toggleFavorite,
      cleanExpiredFavorites,
    }),
    [
      mockMode,
      sessionReady,
      offersHydrated,
      currentUser,
      activeRoleView,
      setActiveRoleView,
      activePersona,
      schools,
      blockedUsers,
      publicOffers,
      myOffers,
      favorites,
      favoriteIds,
      bookings,
      conversations,
      adminReports,
      adminMembers,
      pendingApprovalsCount,
      openReportsCount,
      rideTemplates,
      driverLedger,
      ledgerSummary,
      regularRiders,
      unreadMessagesCount,
      pendingDriverRequestsCount,
      isOffline,
      resilience,
      eventLog,
      hideMobileBottomNav,
      refreshAll,
      refreshOffers,
      refreshMessages,
      refreshBookings,
      refreshDriverSuite,
      refreshAdminMembers,
      switchDemoPersona,
      resetDemoData,
      updateResilience,
      signOut,
      signInPilot,
      toggleFavorite,
      cleanExpiredFavorites,
    ]
  );

  return (
    <RideMateStoreContext.Provider value={value}>
      {children}
    </RideMateStoreContext.Provider>
  );
}

export function useRideMateStore(): RideMateStoreContextValue {
  const ctx = useContext(RideMateStoreContext);
  if (!ctx) {
    throw new Error('useRideMateStore must be used inside RideMateStoreProvider');
  }
  return ctx;
}
