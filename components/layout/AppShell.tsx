'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bookmark,
  Car,
  ChevronsUpDown,
  Compass,
  Globe,
  Home,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Moon,
  PlusCircle,
  Search,
  ShieldAlert,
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

const PUBLIC_ROUTES = ['/auth', '/legal'];
const FOCUSED_MOBILE_PREFIXES = ['/auth', '/legal', '/onboarding', '/report'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useAppRouter();
  const { t, theme, toggleTheme, locale, toggleLocale } = useThemeLocale();
  const { isNavigating, pendingHref } = useRouteTransition();
  const {
    sessionReady,
    currentUser,
    unreadMessagesCount,
    pendingDriverRequestsCount,
    isOffline,
    hideMobileBottomNav,
    signOut,
  } = useRideMateStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const isPublicRoute = PUBLIC_ROUTES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  const isPublicLanding = sessionReady && !currentUser && pathname === '/';
  const isMessagesRoute = pathname.startsWith('/messages');
  const isLiveDrivingRoute =
    pathname.startsWith('/my-offers/') && pathname.endsWith('/live');

  // Strict global CSSDA auth gate: every route except /, /auth and /legal requires an active CSSDA session
  useEffect(() => {
    if (sessionReady && !currentUser && !isPublicRoute && pathname !== '/') {
      const nextParam =
        pathname && pathname !== '/'
          ? `?next=${encodeURIComponent(pathname)}`
          : '';
      router.replace(`/auth${nextParam}`);
    }
  }, [sessionReady, currentUser, isPublicRoute, pathname, router]);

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
        : pathname.startsWith(href);

  // Build crisp Vercel-style breadcrumb label for active route
  const currentBreadcrumb = (() => {
    if (pathname === '/') return t.nav.home;
    if (pathname.startsWith('/trajets') || pathname.startsWith('/offers')) return t.nav.offers;
    if (pathname.startsWith('/planner')) return t.nav.planner;
    if (pathname.startsWith('/publish')) return t.nav.postOffer;
    if (pathname.startsWith('/my-offers/ledger')) return t.nav.ledger;
    if (pathname.startsWith('/my-offers')) return t.nav.myOffers;
    if (pathname.startsWith('/favorites')) return t.nav.favorites;
    if (pathname.startsWith('/messages')) return t.nav.messages;
    if (pathname.startsWith('/profile')) return t.nav.profile;
    if (pathname.startsWith('/drivers')) return t.offers.driverLabel;
    if (pathname.startsWith('/install')) return t.nav.installApp;
    if (pathname.startsWith('/report')) return t.nav.report;
    if (pathname.startsWith('/onboarding')) return t.onboarding.heading;
    if (pathname.startsWith('/legal')) return t.legal.termsLink;
    return t.brand;
  })();

  // Unauthenticated / hydrating gate screen (never flashes wrong workspace)
  if (!isPublicRoute && (!sessionReady || (!currentUser && pathname !== '/'))) {
    return (
      <div className="flex min-h-screen flex-col bg-bg text-ink">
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

  // Focused full-bleed shell for / (unauthenticated landing), /auth, /legal, and live driving cockpit
  if (isPublicRoute || isPublicLanding || isLiveDrivingRoute) {
    return (
      <div className="flex min-h-screen flex-col bg-bg text-ink">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-[var(--radius-control)] focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-fg"
        >
          {t.skipToMain}
        </a>

        <DemoPersonaBar />

        {!isLiveDrivingRoute && (
          <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur-sm">
            <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
              <Link
                href="/"
                className="flex min-h-[40px] items-center gap-2 text-sm font-semibold tracking-tight text-ink transition-colors duration-150 hover:text-brand"
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-[var(--radius-control)] bg-brand font-mono text-[11px] font-bold text-brand-fg"
                  aria-hidden="true"
                >
                  RM
                </span>
                <span>{t.brand}</span>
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
                            <span className="inline-flex size-7 items-center justify-center rounded-[var(--radius-control)] bg-brand font-mono text-[11px] font-bold text-brand-fg">
                              RM
                            </span>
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
                            render={<Link href="/#how-it-works" />}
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
                            },
                            {
                              title: 'CFP des Moulins',
                              sub: 'Terrebonne & Mascouche',
                            },
                            {
                              title: 'É.S. Félix-Leclerc',
                              sub: 'Repentigny',
                            },
                            {
                              title: 'É.S. Armand-Corbeil',
                              sub: 'Terrebonne',
                            },
                            {
                              title: 'É.S. Jean-Baptiste-Meilleur',
                              sub: 'Repentigny',
                            },
                            {
                              title: "Centre L'Avenir",
                              sub: 'Terrebonne',
                            },
                          ].map((school) => (
                            <li key={school.title}>
                              <NavigationMenuLink
                                render={<Link href="/auth" />}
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
                        <p className="border-t border-border px-2 pt-2 text-[11px] text-ink-soft">
                          {t.nav.publicMenu.schoolsFooter}
                        </p>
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
                      className="inline-flex h-8 items-center rounded-[var(--radius-control)] px-2.5 text-xs font-medium text-ink-soft transition-[transform,background-color,color] duration-150 hover:bg-surface-muted hover:text-ink active:scale-[0.97]"
                    >
                      {t.nav.signIn}
                    </Link>
                    <Link
                      href="/auth?mode=signup"
                      className="inline-flex h-8 items-center rounded-[var(--radius-control)] bg-brand px-3 text-xs font-medium text-brand-fg transition-[transform,background-color] duration-150 hover:bg-brand-hover active:scale-[0.97]"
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
          <footer className="border-t border-border bg-surface/60">
            <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex items-center gap-2 text-xs text-ink-soft">
                <span className="font-semibold text-ink">{t.brand}</span>
                <span>·</span>
                <span>{t.tagline}</span>
              </div>
              <nav
                aria-label="Footer navigation"
                className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-soft"
              >
                <Link href="/auth" className="hover:text-ink">
                  {t.nav.signIn}
                </Link>
                <Link href="/legal?tab=terms" className="hover:text-ink">
                  {t.legal.termsLink}
                </Link>
                <Link href="/legal?tab=privacy" className="hover:text-ink">
                  {t.legal.privacyLink}
                </Link>
              </nav>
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
    { href: '/planner', label: t.nav.planner, icon: MapIcon },
    { href: '/favorites', label: t.nav.favorites, icon: Bookmark },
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

  const networkLinks = [
    { href: '/install', label: t.nav.installApp, icon: Smartphone },
    { href: '/report', label: t.nav.report, icon: ShieldAlert },
  ];

  const mobileLinks = [
    { href: '/', label: t.nav.home, icon: Home },
    { href: '/trajets', label: t.nav.offers, icon: Compass },
    { href: '/publish', label: t.nav.postOffer, icon: PlusCircle },
    {
      href: '/my-offers',
      label: t.nav.myOffers,
      icon: Car,
      badge: pendingDriverRequestsCount,
    },
    {
      href: '/messages',
      label: t.nav.messages,
      icon: MessageSquare,
      badge: unreadMessagesCount,
    },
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

      {/* Desktop Linear-style collapsible Sidebar */}
      <Sidebar collapsible="icon" variant="sidebar" className="border-r border-border">
        <SidebarHeader className="h-12 shrink-0 justify-center border-b border-border px-2 py-0">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                render={<Link href="/" />}
                tooltip={t.brand}
                className="h-9 px-1.5 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-0!"
              >
                <span
                  className="flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand font-mono text-xs font-bold text-brand-fg"
                  aria-hidden="true"
                >
                  RM
                </span>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate font-display text-sm font-bold text-ink">
                    {t.brand}
                  </span>
                  <span className="truncate text-[11px] text-ink-soft">
                    {t.nav.networkBadge}
                  </span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent className="gap-0">
          <NavGroup
            label={t.nav.groupExplore}
            items={exploreLinks}
            isActive={isActive}
          />
          <NavGroup
            label={t.nav.groupDrive}
            items={driveLinks}
            isActive={isActive}
          />
          <NavGroup
            label={t.nav.groupNetwork}
            items={networkLinks}
            isActive={isActive}
            defaultOpen={false}
          />
        </SidebarContent>

        <SidebarFooter className="border-t border-border p-2">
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
            : 'min-h-screen overflow-x-clip'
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
              <span
                className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-control)] bg-brand font-mono text-xs font-bold text-brand-fg"
                aria-hidden="true"
              >
                RM
              </span>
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

          <div className="flex items-center gap-2">
            {/* Linear ⌘K Command Palette Trigger */}
            <Tooltip content={t.nav.commandTrigger} side="bottom">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label={t.nav.commandTrigger}
                className="inline-flex h-9 min-h-[36px] items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-2.5 text-xs text-ink-soft transition-[transform,background-color,color] duration-150 hover:bg-surface-muted hover:text-ink active:scale-[0.98] sm:min-w-[210px] sm:justify-between sm:px-3"
              >
                <span className="flex items-center gap-2 truncate">
                  <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="hidden truncate sm:inline">
                    {t.nav.commandTrigger}
                  </span>
                </span>
                <Kbd className="hidden sm:inline-flex">⌘K</Kbd>
              </button>
            </Tooltip>

            <Tooltip content={t.nav.postOffer} side="bottom">
              <Link
                href="/publish"
                aria-current={isActive('/publish') ? 'page' : undefined}
                className={cn(
                  'hidden h-9 min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97] lg:inline-flex',
                  isActive('/publish')
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-border bg-surface text-ink hover:bg-surface-muted'
                )}
              >
                <PlusCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.nav.postOffer}</span>
              </Link>
            </Tooltip>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={t.nav.menuOpen}
              aria-expanded={menuOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] text-ink transition-colors duration-150 hover:bg-surface-muted md:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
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
                  showMobileBar && 'pb-14 md:pb-0'
                )
              : showMobileBar
                ? 'pb-20 md:pb-0'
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
