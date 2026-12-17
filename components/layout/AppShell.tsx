'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Bookmark,
  Building2,
  Car,
  ChevronDown,
  ChevronsUpDown,
  Clock,
  Compass,
  Database,
  Globe,
  Home,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  PlusCircle,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  User,
  WifiOff,
} from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { DemoPersonaBar } from './DemoPersonaBar';
import { CommandPalette } from './CommandPalette';
import { NavGroup } from './NavGroup';
import { FullScreenMenu } from '@/components/FullScreenMenu';
import { RideMateLogo } from '@/components/BrandLogos';
import { Tooltip } from '@/components/Tooltip';
import { LoadingStateCard } from '@/components/ui/loading-state-card';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from '@/components/ui/navigation-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { Spinner } from '@/components/ui/spinner';
import {
  useAppRouter,
  useRouteTransition,
} from '@/components/layout/RouteTransitionProvider';
import { cn } from '@/lib/utils';
import { getSchoolSlug } from '@/lib/ridemate-rules';

const PUBLIC_ROUTES = ['/auth', '/legal', '/etablissements'];
const PROTECTED_ROUTE_PREFIXES = [
  '/trajets',
  '/offers',
  '/publish',
  '/my-offers',
  '/favorites',
  '/messages',
  '/drivers',
  '/profile',
  '/onboarding',
  '/admin',
  '/report',
  '/install',
  '/guide',
];
const FOCUSED_MOBILE_PREFIXES = ['/auth', '/legal', '/onboarding', '/report'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useAppRouter();
  const { t, theme, toggleTheme, locale, toggleLocale } = useThemeLocale();
  const { isNavigating, pendingHref } = useRouteTransition();
  const {
    sessionReady,
    currentUser,
    activeRoleView,
    setActiveRoleView,
    unreadMessagesCount,
    pendingDriverRequestsCount,
    pendingApprovalsCount,
    isOffline,
    hideMobileBottomNav,
    signOut,
  } = useRideMateStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const isPublicRoute = PUBLIC_ROUTES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  const isGuestOnlyPublicRoute =
    isPublicRoute &&
    (!currentUser ||
      pathname.startsWith('/auth') ||
      pathname.startsWith('/legal'));
  const isProtectedRoute = PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isUnknownRoute = pathname !== '/' && !isPublicRoute && !isProtectedRoute;
  const isPublicLanding = sessionReady && !currentUser && pathname === '/';
  const isOnboardingRoute = pathname.startsWith('/onboarding');
  const isMessagesRoute = pathname.startsWith('/messages');
  const isLiveDrivingRoute =
    pathname.startsWith('/my-offers/') && pathname.endsWith('/live');

  const canSwitchRole = !currentUser || currentUser.commuteRole === 'both';

  // Auto-sync workspace role view for 'both' users, and block passenger-only users from driver routes
  useEffect(() => {
    if (!currentUser) return;
    if (
      currentUser.commuteRole === 'passenger' &&
      (pathname.startsWith('/my-offers') || pathname.startsWith('/publish'))
    ) {
      router.replace('/trajets');
      return;
    }
    if (
      canSwitchRole &&
      (pathname.startsWith('/my-offers') || pathname.startsWith('/publish')) &&
      activeRoleView !== 'driver'
    ) {
      setActiveRoleView('driver', true);
    }
  }, [currentUser, canSwitchRole, pathname, activeRoleView, setActiveRoleView, router]);

  // Strict global CSSDA auth gate: every protected route requires an active CSSDA session (unknown 404 routes stay on not-found)
  useEffect(() => {
    if (sessionReady && !currentUser && isProtectedRoute) {
      const nextParam =
        pathname && pathname !== '/'
          ? `?next=${encodeURIComponent(pathname)}`
          : '';
      router.replace(`/auth${nextParam}`);
    }
  }, [sessionReady, currentUser, isProtectedRoute, pathname, router]);

  const isFocusedMobile =
    FOCUSED_MOBILE_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    pathname.endsWith('/contact') ||
    isLiveDrivingRoute;

  const showMobileBar =
    Boolean(currentUser) && !isFocusedMobile && !hideMobileBottomNav;

  const isActive = (href: string) =>
    href === '/'
      ? pathname === '/'
      : href === '/my-offers'
        ? pathname === '/my-offers'
        : href === '/profile'
          ? pathname === '/profile'
          : pathname.startsWith(href);

  // Build crisp Vercel-style breadcrumb label for active route
  const currentBreadcrumb = (() => {
    if (pathname === '/') return t.nav.home;
    if (pathname.startsWith('/trajets') || pathname.startsWith('/offers')) return t.nav.offers;
    if (pathname.startsWith('/publish')) return t.nav.postOffer;
    if (pathname.startsWith('/my-offers/ledger')) return t.nav.ledger;
    if (pathname.startsWith('/my-offers')) return t.nav.myOffers;
    if (pathname.startsWith('/favorites')) return t.nav.favorites;
    if (pathname.startsWith('/messages')) return t.nav.messages;
    if (pathname === '/profile/privacy') return t.nav.privacy;
    if (pathname === '/profile/data') return t.nav.dataAccess;
    if (pathname.startsWith('/profile')) return t.nav.profile;
    if (pathname.startsWith('/drivers')) return t.offers.driverLabel;
    if (pathname.startsWith('/install')) return t.nav.installApp;
    if (pathname.startsWith('/guide')) return t.nav.guide;
    if (pathname.startsWith('/report')) return t.nav.report;
    if (pathname.startsWith('/onboarding')) return t.onboarding.heading;
    if (pathname.startsWith('/admin')) return t.nav.admin;
    if (pathname.startsWith('/etablissements')) return t.schoolsDirectory.navLabel;
    if (pathname.startsWith('/legal')) return t.legal.termsLink;
    if (isUnknownRoute) return t.errors.notFoundCode;
    return t.brand;
  })();

  // Unauthenticated / hydrating gate screen (never flashes wrong workspace)
  if (isProtectedRoute && (!sessionReady || !currentUser)) {
    return (
      <div className="flex min-h-dvh flex-col bg-bg text-ink">
        <DemoPersonaBar />
        <div className="flex flex-1 items-center justify-center p-6">
          <LoadingStateCard
            title={t.common.loadingWorkspaceTitle}
            description={t.common.loadingWorkspaceSubtitle}
            fullHeight={false}
          />
        </div>
      </div>
    );
  }

  // Focused full-bleed shell for / (unauthenticated landing), /auth, /legal, guest /etablissements, /onboarding, guest 404, and live driving cockpit
  if (
    isGuestOnlyPublicRoute ||
    isPublicLanding ||
    isLiveDrivingRoute ||
    isOnboardingRoute ||
    (isUnknownRoute && !currentUser)
  ) {
    return (
      <div className="flex min-h-dvh flex-col bg-bg text-ink">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-[var(--radius-control)] focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-fg"
        >
          {t.skipToMain}
        </a>

        <DemoPersonaBar />

        {!isLiveDrivingRoute && (
          <header className="sticky top-0 z-40 overflow-x-clip border-b border-border bg-bg/95 backdrop-blur-sm">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8 2xl:max-w-[1440px] 2xl:px-10">
              <Link
                href="/"
                className="flex min-h-[40px] min-w-0 items-center gap-2 text-sm font-semibold tracking-tight text-ink transition-colors duration-150 hover:text-brand"
              >
                <RideMateLogo className="size-6 shrink-0" />
                <span className="truncate">{t.brand}</span>
              </Link>

              <NavigationMenu className="hidden md:flex">
                <NavigationMenuList>
                  <NavigationMenuItem>
                    <NavigationMenuTrigger>
                      {t.nav.publicMenu.network}
                    </NavigationMenuTrigger>
                    <NavigationMenuContent>
                      <ul className="grid gap-2 md:w-[420px] lg:w-[480px] lg:grid-cols-[0.85fr_1fr]">
                        <li className="row-span-3">
                          <NavigationMenuLink
                            render={
                              <Link
                                href="/"
                                className="flex h-full w-full flex-col justify-end rounded-[var(--radius-control)] border border-border bg-surface-muted/60 p-4 no-underline"
                              />
                            }
                          >
                            <RideMateLogo className="size-7" />
                            <div className="mt-3 mb-1 text-sm font-semibold text-ink">
                              {t.brand}
                            </div>
                            <p className="text-xs leading-relaxed text-ink-soft">
                              {t.nav.publicMenu.networkDesc}
                            </p>
                          </NavigationMenuLink>
                        </li>
                        <li>
                          <NavigationMenuLink
                            render={<Link href="/auth?mode=signup" />}
                          >
                            <div className="text-xs font-semibold text-ink">
                              {t.nav.publicMenu.howItWorks}
                            </div>
                            <p className="line-clamp-2 text-xs leading-snug text-ink-soft">
                              {t.nav.publicMenu.howItWorksDesc}
                            </p>
                          </NavigationMenuLink>
                        </li>
                        <li>
                          <NavigationMenuLink
                            render={<Link href="/#testimonials" />}
                          >
                            <div className="text-xs font-semibold text-ink">
                              {t.nav.publicMenu.testimonialsLabel}
                            </div>
                            <p className="line-clamp-2 text-xs leading-snug text-ink-soft">
                              {t.nav.publicMenu.testimonialsDesc}
                            </p>
                          </NavigationMenuLink>
                        </li>
                        <li>
                          <NavigationMenuLink
                            render={<Link href="/legal?tab=privacy" />}
                          >
                            <div className="text-xs font-semibold text-ink">
                              {t.nav.publicMenu.privacyLabel}
                            </div>
                            <p className="line-clamp-2 text-xs leading-snug text-ink-soft">
                              {t.nav.publicMenu.privacyDesc}
                            </p>
                          </NavigationMenuLink>
                        </li>
                      </ul>
                    </NavigationMenuContent>
                  </NavigationMenuItem>

                  <NavigationMenuItem>
                    <NavigationMenuTrigger>
                      {t.nav.publicMenu.schools}
                    </NavigationMenuTrigger>
                    <NavigationMenuContent>
                      <div className="w-[380px] space-y-2 p-1 md:w-[440px]">
                        <ul className="grid grid-cols-2 gap-1.5">
                          {[
                            {
                              title: 'CFP des Riverains',
                              sub: 'Repentigny',
                              slugSource: 'Centre de formation professionnelle des Riverains (CFPR)',
                            },
                            {
                              title: 'CFP des Moulins',
                              sub: 'Terrebonne & Mascouche',
                              slugSource: 'Centre de formation professionnelle des Moulins — Terrebonne',
                            },
                            {
                              title: 'É.S. Félix-Leclerc',
                              sub: 'Repentigny',
                              slugSource: 'École secondaire Félix-Leclerc',
                            },
                            {
                              title: 'É.S. Armand-Corbeil',
                              sub: 'Terrebonne',
                              slugSource: 'École secondaire Armand-Corbeil',
                            },
                            {
                              title: 'É.S. Jean-Baptiste-Meilleur',
                              sub: 'Repentigny',
                              slugSource: 'École secondaire Jean-Baptiste-Meilleur',
                            },
                            {
                              title: "Centre L'Avenir",
                              sub: 'Terrebonne',
                              slugSource: "Centre L'Avenir — Éducation des adultes",
                            },
                          ].map((school) => (
                            <li key={school.title}>
                              <NavigationMenuLink
                                render={
                                  <Link
                                    href={`/etablissements/${getSchoolSlug({ name: school.slugSource })}`}
                                  />
                                }
                                className="p-2"
                              >
                                <span className="text-xs font-semibold text-ink">
                                  {school.title}
                                </span>
                                <span className="text-[11px] text-ink-soft">
                                  {school.sub}
                                </span>
                              </NavigationMenuLink>
                            </li>
                          ))}
                        </ul>
                        <Link
                          href="/etablissements"
                          className="block border-t border-border px-2 pt-2 text-[11px] font-medium text-brand hover:underline"
                        >
                          {t.schoolsDirectory.viewAllLink} →
                        </Link>
                      </div>
                    </NavigationMenuContent>
                  </NavigationMenuItem>

                  <NavigationMenuItem>
                    <NavigationMenuLink
                      render={<Link href="/install" />}
                      className={navigationMenuTriggerStyle()}
                    >
                      {t.nav.publicMenu.app}
                    </NavigationMenuLink>
                  </NavigationMenuItem>
                </NavigationMenuList>
              </NavigationMenu>

              <div className="flex items-center gap-1.5">
                <Tooltip content={t.nav.switchLang} side="bottom">
                  <button
                    type="button"
                    onClick={toggleLocale}
                    aria-label={t.nav.switchLang}
                    className="inline-flex h-9 min-w-[40px] items-center justify-center gap-1 rounded-[var(--radius-control)] px-2 text-xs font-mono font-semibold uppercase text-ink-soft transition-[transform,background-color,color] duration-150 hover:bg-surface-muted hover:text-ink active:scale-[0.97]"
                  >
                    <Globe className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{locale === 'fr' ? 'EN' : 'FR'}</span>
                  </button>
                </Tooltip>

                <Tooltip
                  content={theme === 'dark' ? t.nav.themeLight : t.nav.themeDark}
                  side="bottom"
                >
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={
                      theme === 'dark' ? t.nav.themeLight : t.nav.themeDark
                    }
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] text-ink-soft transition-[transform,background-color,color] duration-150 hover:bg-surface-muted hover:text-ink active:scale-[0.97]"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={theme}
                        initial={{ rotate: -45, opacity: 0, scale: 0.8 }}
                        animate={{ rotate: 0, opacity: 1, scale: 1 }}
                        exit={{ rotate: 45, opacity: 0, scale: 0.8 }}
                        transition={{ duration: 0.15 }}
                        className="inline-flex"
                      >
                        {theme === 'dark' ? (
                          <Sun className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <Moon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        )}
                      </motion.span>
                    </AnimatePresence>
                  </button>
                </Tooltip>

                {!currentUser && pathname !== '/auth' && (
                  <>
                    <Link
                      href="/auth"
                      className="inline-flex h-8 shrink-0 items-center rounded-[var(--radius-control)] bg-brand px-2.5 text-xs font-medium text-brand-fg transition-[transform,background-color,color] duration-150 hover:bg-brand-hover active:scale-[0.97] sm:bg-transparent sm:text-ink-soft sm:hover:bg-surface-muted sm:hover:text-ink"
                    >
                      {t.nav.signIn}
                    </Link>
                    <Link
                      href="/auth?mode=signup"
                      className="hidden h-8 shrink-0 items-center rounded-[var(--radius-control)] bg-brand px-3 text-xs font-medium text-brand-fg transition-[transform,background-color] duration-150 hover:bg-brand-hover active:scale-[0.97] sm:inline-flex"
                    >
                      {t.nav.signUp}
                    </Link>
                  </>
                )}
              </div>
            </div>
          </header>
        )}

        <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>

        {isPublicLanding && (
          <footer className="border-t border-border bg-surface">
            <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 2xl:max-w-[1440px] 2xl:px-10">
              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
                {/* Brand & Mission */}
                <div className="space-y-4 lg:col-span-4">
                  <Link
                    href="/"
                    className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-ink"
                  >
                    <RideMateLogo className="size-7" />
                    <span className="font-display">{t.brand}</span>
                  </Link>
                  <p className="max-w-sm text-sm leading-relaxed text-ink-soft">
                    {t.nav.footer.mission}
                  </p>
                  <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-ink">
                    <span
                      className="size-1.5 rounded-full bg-success"
                      aria-hidden="true"
                    />
                    <span>{t.nav.footer.freeBadge}</span>
                  </div>
                </div>

                {/* Platform */}
                <div className="space-y-3 lg:col-span-2">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
                    {t.nav.footer.platformHeading}
                  </h2>
                  <ul className="space-y-2.5 text-sm text-ink-soft">
                    <li>
                      <Link href="/auth" className="transition-colors hover:text-ink">
                        {t.nav.signIn}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/auth?mode=signup"
                        className="transition-colors hover:text-ink"
                      >
                        {t.nav.signUp}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/auth#how-it-works"
                        className="transition-colors hover:text-ink"
                      >
                        {t.nav.footer.howLink}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/install"
                        className="transition-colors hover:text-ink"
                      >
                        {t.nav.installApp}
                      </Link>
                    </li>
                  </ul>
                </div>

                {/* CSSDA Network */}
                <div className="space-y-3 lg:col-span-3">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
                    {t.nav.footer.networkHeading}
                  </h2>
                  <ul className="space-y-2.5 text-sm text-ink-soft">
                    <li>
                      <Link
                        href="/etablissements/centre-de-formation-professionnelle-des-riverains-cfpr"
                        className="transition-colors hover:text-ink"
                      >
                        {t.nav.footer.riverains}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/etablissements/centre-de-formation-professionnelle-des-moulins-terrebonne"
                        className="transition-colors hover:text-ink"
                      >
                        {t.nav.footer.moulins}
                      </Link>
                    </li>
                    <li>
                      <Link href="/etablissements" className="transition-colors hover:text-ink">
                        {t.nav.footer.adultCentres}
                      </Link>
                    </li>
                    <li>
                      <Link href="/etablissements" className="transition-colors hover:text-ink">
                        {t.nav.footer.secondarySchools}
                      </Link>
                    </li>
                  </ul>
                </div>

                {/* Trust & Preferences */}
                <div className="space-y-3 lg:col-span-3">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-ink">
                    {t.nav.footer.trustHeading}
                  </h2>
                  <ul className="space-y-2.5 text-sm text-ink-soft">
                    <li>
                      <Link
                        href="/legal?tab=terms"
                        className="transition-colors hover:text-ink"
                      >
                        {t.legal.termsLink}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/legal?tab=privacy"
                        className="transition-colors hover:text-ink"
                      >
                        {t.legal.privacyLink}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/report"
                        className="transition-colors hover:text-ink"
                      >
                        {t.nav.report}
                      </Link>
                    </li>
                  </ul>
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={toggleLocale}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-bg px-2.5 font-mono text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
                    >
                      <Globe className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{locale === 'fr' ? 'EN' : 'FR'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-bg px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
                    >
                      {theme === 'dark' ? (
                        <Sun className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Moon className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span>{theme === 'dark' ? t.nav.themeLight : t.nav.themeDark}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-xs text-ink-soft sm:flex-row sm:items-center sm:justify-between">
                <p>{t.nav.footer.copyright}</p>
                <p className="font-mono text-[11px]">{t.nav.footer.territory}</p>
              </div>
            </div>
          </footer>
        )}
      </div>
    );
  }

  // Authenticated CSSDA Workspace — Linear/Vercel Sidebar on desktop + Uber/Waze mobile nav
  const exploreLinks = [
    { href: '/', label: t.nav.home, icon: Home },
    { href: '/trajets', label: t.nav.offers, icon: Compass },
    {
      href: '/messages',
      label: t.nav.messages,
      icon: MessageSquare,
      badge: unreadMessagesCount,
    },
    { href: '/favorites', label: t.nav.favorites, icon: Bookmark },
    { href: '/etablissements', label: t.schoolsDirectory.navLabel, icon: Building2 },
    ...(currentUser?.role === 'admin'
      ? [
          {
            href: '/admin',
            label: t.nav.admin,
            icon: ShieldCheck,
            badge: pendingApprovalsCount,
          },
        ]
      : []),
  ];

  const driveLinks = [
    {
      href: '/my-offers',
      label: t.nav.myOffers,
      icon: Car,
      badge: pendingDriverRequestsCount,
    },
    { href: '/publish', label: t.nav.postOffer, icon: PlusCircle },
    { href: '/my-offers/ledger', label: t.nav.ledger, icon: BarChart3 },
  ];

  const accountToolLinks = [
    { href: '/profile', label: t.nav.profile, icon: User },
    { href: '/profile/privacy', label: t.nav.privacy, icon: Shield },
    { href: '/profile/data', label: t.nav.dataAccess, icon: Database },
    { href: '/guide', label: t.nav.guide, icon: BookOpen },
    { href: '/install', label: t.nav.installApp, icon: Smartphone },
    { href: '/report', label: t.nav.report, icon: ShieldAlert },
  ];

  const mobileLinks =
    activeRoleView === 'driver'
      ? [
          {
            href: '/my-offers',
            label: t.nav.myOffers,
            icon: Car,
            badge: pendingDriverRequestsCount,
          },
          { href: '/publish', label: t.nav.postOfferShort, icon: PlusCircle },
          { href: '/trajets', label: t.nav.offers, icon: Compass },
          {
            href: '/messages',
            label: t.nav.messages,
            icon: MessageSquare,
            badge: unreadMessagesCount,
          },
          { href: '/profile', label: t.nav.profile, icon: User },
        ]
      : [
          { href: '/', label: t.nav.home, icon: Home },
          { href: '/trajets', label: t.nav.offers, icon: Compass },
          { href: '/favorites', label: t.nav.favorites, icon: Bookmark },
          {
            href: '/messages',
            label: t.nav.messages,
            icon: MessageSquare,
            badge: unreadMessagesCount,
          },
          { href: '/profile', label: t.nav.profile, icon: User },
        ];

  const initials = (currentUser?.firstName || 'RM').slice(0, 2).toUpperCase();

  return (
    <SidebarProvider defaultOpen={true}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-[var(--radius-control)] focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-fg"
      >
        {t.skipToMain}
      </a>

      {/* Desktop Attio-style collapsible Sidebar */}
      <Sidebar collapsible="icon" variant="sidebar" className="border-r border-border">
        {/* Top Workspace Header (Brand Dropdown + Collapse Toggle) — exact h-12 alignment with main header */}
        <SidebarHeader className="gap-0 p-0">
          <div className="flex h-12 shrink-0 items-center justify-between gap-1 border-b border-border px-2.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-control)] px-1.5 py-1 text-left transition-colors duration-150 hover:bg-surface-muted group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:p-0.5"
                  >
                    <RideMateLogo className="size-7 shrink-0" />
                    <span className="truncate font-display text-sm font-bold tracking-tight text-ink group-data-[collapsible=icon]:hidden">
                      {t.brand}
                    </span>
                    <ChevronDown
                      className="size-3.5 shrink-0 text-ink-soft group-data-[collapsible=icon]:hidden"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>
                }
              />
              <DropdownMenuContent side="bottom" align="start" className="min-w-52">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-xs font-semibold text-ink">{t.brand}</p>
                  <p className="text-[11px] text-ink-soft">{t.nav.networkBadge}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push('/profile')}>
                  <User className="size-4" strokeWidth={1.75} />
                  <span>{t.nav.profile}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push('/profile/privacy')}>
                  <Shield className="size-4" strokeWidth={1.75} />
                  <span>{t.nav.privacy}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push('/profile/data')}>
                  <Database className="size-4" strokeWidth={1.75} />
                  <span>{t.nav.dataAccess}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={toggleTheme}>
                  {theme === 'dark' ? (
                    <Sun className="size-4" strokeWidth={1.75} />
                  ) : (
                    <Moon className="size-4" strokeWidth={1.75} />
                  )}
                  <span>
                    {theme === 'dark' ? t.nav.themeLight : t.nav.themeDark}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={toggleLocale}>
                  <Globe className="size-4" strokeWidth={1.75} />
                  <span>{t.nav.switchLang}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => void signOut()}
                >
                  <LogOut className="size-4" strokeWidth={1.75} />
                  <span>{t.auth.signOut}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Tooltip content={t.nav.sidebarToggleHint} side="right">
              <SidebarTrigger
                aria-label={t.nav.sidebarToggle}
                className="size-7 shrink-0 text-ink-soft hover:bg-surface-muted hover:text-ink group-data-[collapsible=icon]:hidden"
              />
            </Tooltip>
          </div>

          <div className="flex flex-col gap-2 px-2.5 pb-1.5 pt-2.5 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-2">
            {/* Role Switcher (interactive only for 'both'; locked badge for single-role users) */}
            {canSwitchRole ? (
              <div
                role="group"
                aria-label={t.nav.roleSwitchAria}
                className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-border bg-surface-muted p-0.5 group-data-[collapsible=icon]:hidden"
              >
                <button
                  type="button"
                  aria-pressed={activeRoleView === 'passenger'}
                  onClick={() => {
                    setActiveRoleView('passenger');
                    if (
                      pathname.startsWith('/my-offers') ||
                      pathname.startsWith('/publish')
                    ) {
                      router.push('/trajets');
                    }
                  }}
                  className={cn(
                    'inline-flex h-7 items-center justify-center gap-1.5 rounded-[calc(var(--radius-control)-3px)] px-2 text-xs font-medium transition-colors duration-150',
                    activeRoleView === 'passenger'
                      ? 'border border-border/80 bg-surface text-ink shadow-2xs'
                      : 'text-ink-soft hover:text-ink'
                  )}
                >
                  <Compass className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{t.nav.roleViewPassenger}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={activeRoleView === 'driver'}
                  onClick={() => setActiveRoleView('driver')}
                  className={cn(
                    'inline-flex h-7 items-center justify-center gap-1.5 rounded-[calc(var(--radius-control)-3px)] px-2 text-xs font-medium transition-colors duration-150',
                    activeRoleView === 'driver'
                      ? 'border border-border/80 bg-surface text-ink shadow-2xs'
                      : 'text-ink-soft hover:text-ink'
                  )}
                >
                  <Car className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{t.nav.roleViewDriver}</span>
                </button>
              </div>
            ) : (
              <div className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface-muted px-2.5 text-xs font-medium text-ink group-data-[collapsible=icon]:hidden">
                {activeRoleView === 'driver' ? (
                  <>
                    <Car className="size-3.5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.nav.roleViewDriver}</span>
                  </>
                ) : (
                  <>
                    <Compass className="size-3.5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.nav.roleViewPassenger}</span>
                  </>
                )}
              </div>
            )}

            {/* Attio Search + Quick Action Row (Publish reserved strictly to Driver workspace) */}
            <div className="flex items-center gap-1.5 group-data-[collapsible=icon]:justify-center">
              <Tooltip content={t.nav.commandTrigger} side="right">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  aria-label={t.nav.commandTrigger}
                  className="flex h-8 min-w-0 flex-1 items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-2.5 text-xs text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Search className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="truncate group-data-[collapsible=icon]:hidden">
                      {t.nav.sidebarSearchPlaceholder}
                    </span>
                  </span>
                  <Kbd className="group-data-[collapsible=icon]:hidden">⌘K</Kbd>
                </button>
              </Tooltip>

              {activeRoleView === 'driver' && (
                <Tooltip content={t.nav.sidebarQuickPublish} side="right">
                  <Link
                    href="/publish"
                    aria-label={t.nav.sidebarQuickPublish}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface text-ink-soft transition-colors duration-150 hover:border-brand/50 hover:bg-surface-muted hover:text-brand group-data-[collapsible=icon]:hidden"
                  >
                    <PlusCircle className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </Tooltip>
              )}
            </div>
          </div>
        </SidebarHeader>

        <SidebarContent className="flex flex-col gap-1 py-1.5">
          {activeRoleView === 'driver' ? (
            <>
              {/* Driver Workspace first when in Driver role */}
              <NavGroup
                label={t.nav.groupDrive}
                items={driveLinks}
                isActive={isActive}
                badgedIcons={true}
              />
              <NavGroup
                label={t.nav.groupExplore}
                items={exploreLinks}
                isActive={isActive}
                hideHeader={true}
              />
            </>
          ) : (
            /* Passenger Workspace: clean discovery, simulation planner, favorites, messages (zero publish clutter) */
            <NavGroup
              label={t.nav.groupExplore}
              items={exploreLinks}
              isActive={isActive}
              hideHeader={true}
            />
          )}

          {/* Attio Quick Action Rows (+ New ride only in Driver workspace / + New message always) */}
          <div className="space-y-3 px-3 pt-2 group-data-[collapsible=icon]:hidden">
            {activeRoleView === 'driver' && (
              <div className="space-y-1.5">
                <p className="px-1 text-xs font-medium text-ink-soft">
                  {t.nav.sidebarQuickLists}
                </p>
                <Link
                  href="/publish"
                  className="flex h-8 w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-dashed border-border bg-surface/70 text-xs font-medium text-ink-soft transition-colors duration-150 hover:border-brand/50 hover:bg-surface-muted hover:text-ink"
                >
                  <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.nav.sidebarNewRide}</span>
                </Link>
              </div>
            )}

            <div className="space-y-1.5">
              <p className="px-1 text-xs font-medium text-ink-soft">
                {t.nav.sidebarQuickChats}
              </p>
              <Link
                href="/messages"
                className="flex h-8 w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-dashed border-border bg-surface/70 text-xs font-medium text-ink-soft transition-colors duration-150 hover:border-brand/50 hover:bg-surface-muted hover:text-ink"
              >
                <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.nav.sidebarNewMessage}</span>
              </Link>
            </div>
          </div>

          {/* Dedicated collapsible account, privacy, data access, mobile app & report group near bottom profile */}
          <div className="mt-auto border-t border-border/60 pt-1">
            <NavGroup
              label={t.nav.groupAccountTools}
              items={accountToolLinks}
              isActive={isActive}
              defaultOpen={false}
            />
          </div>
        </SidebarContent>

        <SidebarFooter className="gap-2 border-t border-border/70 p-2.5">
          {currentUser && (
            <SidebarMenu>
              <SidebarMenuItem>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <SidebarMenuButton size="lg" tooltip={currentUser.firstName}>
                        <Avatar size="sm">
                          {currentUser.avatarUrl && (
                            <AvatarImage
                              src={currentUser.avatarUrl}
                              alt={currentUser.firstName}
                            />
                          )}
                          <AvatarFallback className="bg-surface-muted font-mono text-xs font-semibold text-ink">
                            {initials}
                          </AvatarFallback>
                        </Avatar>
                        <div className="grid flex-1 text-left text-xs leading-tight">
                          <span className="truncate font-semibold text-ink">
                            {currentUser.firstName}
                          </span>
                          <span className="truncate text-[11px] text-ink-soft">
                            {currentUser.schoolName}
                          </span>
                        </div>
                        <ChevronsUpDown className="ml-auto size-4 text-ink-soft" />
                      </SidebarMenuButton>
                    }
                  />
                  <DropdownMenuContent side="top" align="start" className="min-w-56">
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-0.5">
                        <p className="text-sm font-medium text-ink">
                          {currentUser.firstName}
                        </p>
                        <p className="truncate font-mono text-xs text-ink-soft">
                          {currentUser.schoolEmail}
                        </p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => router.push('/profile')}>
                      <User className="size-4" strokeWidth={1.75} />
                      <span>{t.nav.profile}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push('/profile/privacy')}>
                      <Shield className="size-4" strokeWidth={1.75} />
                      <span>{t.nav.privacy}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push('/profile/data')}>
                      <Database className="size-4" strokeWidth={1.75} />
                      <span>{t.nav.dataAccess}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={toggleTheme}>
                      {theme === 'dark' ? (
                        <Sun className="size-4" strokeWidth={1.75} />
                      ) : (
                        <Moon className="size-4" strokeWidth={1.75} />
                      )}
                      <span>
                        {theme === 'dark' ? t.nav.themeLight : t.nav.themeDark}
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={toggleLocale}>
                      <Globe className="size-4" strokeWidth={1.75} />
                      <span>{t.nav.switchLang}</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => void signOut()}
                    >
                      <LogOut className="size-4" strokeWidth={1.75} />
                      <span>{t.auth.signOut}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            </SidebarMenu>
          )}
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      {/* Main Content Workspace */}
      <SidebarInset
        className={cn(
          'flex min-w-0 flex-col bg-bg',
          isMessagesRoute
            ? 'h-dvh overflow-hidden'
            : 'min-h-dvh overflow-x-clip'
        )}
      >
        {/* Single sticky header — Vercel precision */}
        <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-bg/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Tooltip content={t.nav.sidebarToggleHint} side="bottom">
              <SidebarTrigger
                aria-label={t.nav.sidebarToggle}
                className="hidden md:inline-flex"
              />
            </Tooltip>
            <Link
              href="/"
              className="flex items-center gap-2 font-display text-base font-bold text-ink md:hidden"
            >
              <RideMateLogo className="size-7" />
              <span className="truncate">{t.brand}</span>
            </Link>

            <Separator orientation="vertical" className="hidden h-4 md:block" />

            <Breadcrumb className="hidden min-w-0 md:block">
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink render={<Link href="/" />}>
                    CSSDA
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage className="truncate font-medium text-ink">
                    {currentBreadcrumb}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>

            {isNavigating && (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 text-xs text-ink-soft"
              >
                <Spinner className="size-3.5 text-brand" aria-hidden="true" />
                <span className="hidden sm:inline">{t.common.loading}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {/* Mobile 1-tap Role Switcher pill (read-only badge if single-role) */}
            {currentUser &&
              (canSwitchRole ? (
                <button
                  type="button"
                  aria-label={t.nav.roleSwitchAria}
                  onClick={() =>
                    setActiveRoleView(
                      activeRoleView === 'driver' ? 'passenger' : 'driver'
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-[11px] font-medium text-ink transition-colors duration-150 hover:bg-surface-muted md:hidden"
                >
                  {activeRoleView === 'driver' ? (
                    <>
                      <Car className="size-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.nav.roleViewDriver}</span>
                    </>
                  ) : (
                    <>
                      <Compass className="size-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.nav.roleViewPassenger}</span>
                    </>
                  )}
                </button>
              ) : (
                <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-[11px] font-medium text-ink md:hidden">
                  {activeRoleView === 'driver' ? (
                    <>
                      <Car className="size-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.nav.roleViewDriver}</span>
                    </>
                  ) : (
                    <>
                      <Compass className="size-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.nav.roleViewPassenger}</span>
                    </>
                  )}
                </span>
              ))}

            {/* Mobile quick search (desktop already has Attio sidebar Search ⌘K) */}
            <Tooltip content={t.nav.commandTrigger} side="bottom">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label={t.nav.commandTrigger}
                className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface text-ink-soft transition-[transform,background-color,color] duration-150 hover:bg-surface-muted hover:text-ink active:scale-[0.97] md:hidden"
              >
                <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </Tooltip>

            {/* Instant 1-click Language & Theme toggles on desktop */}
            <Tooltip content={t.nav.switchLang} side="bottom">
              <button
                type="button"
                onClick={toggleLocale}
                aria-label={t.nav.switchLang}
                className="hidden h-8 min-w-[44px] items-center justify-center gap-1 rounded-[var(--radius-control)] px-2 font-mono text-xs font-semibold uppercase text-ink-soft transition-[transform,background-color,color] duration-150 hover:bg-surface-muted hover:text-ink active:scale-[0.97] md:inline-flex"
              >
                <Globe className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{locale === 'fr' ? 'EN' : 'FR'}</span>
              </button>
            </Tooltip>

            <Tooltip
              content={theme === 'dark' ? t.nav.themeLight : t.nav.themeDark}
              side="bottom"
            >
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  theme === 'dark' ? t.nav.themeLight : t.nav.themeDark
                }
                className="hidden h-8 w-8 items-center justify-center rounded-[var(--radius-control)] text-ink-soft transition-[transform,background-color,color] duration-150 hover:bg-surface-muted hover:text-ink active:scale-[0.97] md:inline-flex"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={theme}
                    initial={{ rotate: -45, opacity: 0, scale: 0.8 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: 45, opacity: 0, scale: 0.8 }}
                    transition={{ duration: 0.15 }}
                    className="inline-flex"
                  >
                    {theme === 'dark' ? (
                      <Sun className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Moon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </button>
            </Tooltip>

            <Tooltip content={t.nav.menuOpen} side="bottom">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label={t.nav.menuOpen}
                aria-expanded={menuOpen}
                className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] text-ink transition-colors duration-150 hover:bg-surface-muted md:hidden"
              >
                <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        </header>

        <DemoPersonaBar />

        {/* Real / Simulated Offline Banner */}
        {isOffline && (
          <div
            role="status"
            className="border-b border-warning/30 bg-warning/10 px-4 py-2.5 text-sm text-ink sm:px-6"
          >
            <div className="flex items-start gap-2.5">
              <WifiOff
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-ink">
                  {t.demo.offlineBannerTitle}
                </p>
                <p className="text-xs text-ink-soft">
                  {t.demo.offlineBannerBody}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Member Approval Status Banner (non-admin pending / rejected) */}
        {currentUser &&
          currentUser.role !== 'admin' &&
          (currentUser.accountApprovalStatus === 'pending' ||
            currentUser.accountApprovalStatus === 'rejected') && (
            <div
              role="status"
              className={cn(
                'border-b px-4 py-2.5 text-sm text-ink sm:px-6',
                currentUser.accountApprovalStatus === 'rejected'
                  ? 'border-danger/30 bg-danger/10'
                  : 'border-warning/30 bg-warning/10'
              )}
            >
              <div className="flex items-start gap-2.5">
                {currentUser.accountApprovalStatus === 'rejected' ? (
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-danger"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <Clock
                    className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <div>
                  <p className="font-semibold text-ink">
                    {currentUser.accountApprovalStatus === 'rejected'
                      ? t.auth.rejectedBannerTitle
                      : t.auth.pendingBannerTitle}
                  </p>
                  <p className="text-xs text-ink-soft">
                    {currentUser.accountApprovalStatus === 'rejected'
                      ? t.auth.rejectedBannerBody
                      : t.auth.pendingBannerBody}
                  </p>
                </div>
              </div>
            </div>
          )}

        {/* Main Content */}
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            'min-w-0 flex-1 transition-opacity duration-150 focus:outline-none',
            isNavigating && 'opacity-75',
            isMessagesRoute
              ? cn(
                  'flex min-h-0 flex-col overflow-hidden',
                  showMobileBar &&
                    'pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0'
                )
              : showMobileBar
                ? 'pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0'
                : 'pb-4 md:pb-0'
          )}
        >
          {children}
        </main>
      </SidebarInset>

      {/* Mobile Uber/Waze Bottom Navigation Bar */}
      {showMobileBar && (
        <nav
          aria-label={t.nav.mobileNavAria}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
        >
          <ul className="grid grid-cols-5">
            {mobileLinks.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              const loadingThis = isNavigating && pendingHref === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-[transform,color] duration-150 active:scale-95',
                      active ? 'text-brand' : 'text-ink-soft hover:text-ink'
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="mobile-tab-indicator"
                        transition={{
                          type: 'spring',
                          stiffness: 520,
                          damping: 36,
                        }}
                        className="absolute inset-x-3 top-0 h-[2px] rounded-full bg-brand"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative">
                      {loadingThis ? (
                        <Spinner
                          className="h-5 w-5 text-brand"
                          aria-hidden="true"
                        />
                      ) : (
                        <Icon
                          className="h-5 w-5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="absolute -right-2 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 font-mono text-[10px] font-bold text-brand-fg">
                          {item.badge}
                        </span>
                      )}
                    </span>
                    <span className="max-w-full truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <FullScreenMenu open={menuOpen} onOpenChange={setMenuOpen} />
      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
    </SidebarProvider>
  );
}
