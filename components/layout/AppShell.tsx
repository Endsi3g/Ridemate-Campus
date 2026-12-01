'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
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
import { FullScreenMenu } from '@/components/FullScreenMenu';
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
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

const PUBLIC_ROUTES = ['/auth', '/legal'];
const FOCUSED_MOBILE_PREFIXES = ['/auth', '/legal', '/onboarding', '/report'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, theme, toggleTheme, locale, toggleLocale } = useThemeLocale();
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
  const isLiveDrivingRoute =
    pathname.startsWith('/my-offers/') && pathname.endsWith('/live');

  // Strict global CSSDA auth gate: every route except /auth and /legal requires an active CSSDA session
  useEffect(() => {
    if (sessionReady && !currentUser && !isPublicRoute) {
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
    if (pathname.startsWith('/offers')) return t.nav.offers;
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

  // Unauthenticated gate screen (clean, never flashes private workspace)
  if (!isPublicRoute && (!sessionReady || !currentUser)) {
    return (
      <div className="flex min-h-screen flex-col bg-bg text-ink">
        <DemoPersonaBar />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
          <Spinner className="size-6 text-brand" />
          <p className="text-sm text-ink-soft">{t.common.loading}</p>
        </div>
      </div>
    );
  }

  // Focused full-bleed shell for /auth, /legal (when signed out or focused), and Waze-style live driving cockpit
  if (isPublicRoute || isLiveDrivingRoute) {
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
            <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
              <Link
                href={currentUser ? '/' : '/auth'}
                className="flex min-h-[44px] items-center gap-2.5 font-display text-base font-bold tracking-tight text-ink transition-colors duration-150 hover:text-brand"
              >
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-control)] bg-brand font-mono text-xs font-bold text-brand-fg"
                  aria-hidden="true"
                >
                  RM
                </span>
                <span>{t.brand}</span>
              </Link>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleLocale}
                  aria-label={t.nav.switchLang}
                  className="inline-flex h-10 min-w-[44px] items-center justify-center gap-1 rounded-[var(--radius-control)] px-2.5 text-xs font-mono font-semibold uppercase text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink"
                >
                  <Globe className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{locale === 'fr' ? 'EN' : 'FR'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={
                    theme === 'dark' ? t.nav.themeLight : t.nav.themeDark
                  }
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </header>
        )}

        <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
      </div>
    );
  }

  // Authenticated CSSDA Workspace — Linear/Vercel Sidebar on desktop + Uber/Waze mobile nav
  const exploreLinks = [
    { href: '/', label: t.nav.home, icon: Home },
    { href: '/offers', label: t.nav.offers, icon: Compass },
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
    {
      href: '/messages',
      label: t.nav.messages,
      icon: MessageSquare,
      badge: unreadMessagesCount,
    },
    { href: '/install', label: t.nav.installApp, icon: Smartphone },
    { href: '/report', label: t.nav.report, icon: ShieldAlert },
  ];

  const mobileLinks = [
    { href: '/', label: t.nav.home, icon: Home },
    { href: '/offers', label: t.nav.offers, icon: Compass },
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
      <Sidebar collapsible="icon" variant="inset" className="border-r border-border">
        <SidebarHeader className="px-3 py-3">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                render={<Link href="/" />}
                tooltip={t.brand}
              >
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand font-mono text-xs font-bold text-brand-fg"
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

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>{t.nav.groupExplore}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {exploreLinks.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        render={<Link href={item.href} />}
                        isActive={active}
                        tooltip={item.label}
                        className={cn(
                          active && 'bg-brand/10 font-medium text-brand hover:bg-brand/15 hover:text-brand'
                        )}
                      >
                        <Icon className="size-4" strokeWidth={1.75} />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>{t.nav.groupDrive}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {driveLinks.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        render={<Link href={item.href} />}
                        isActive={active}
                        tooltip={item.label}
                        className={cn(
                          active && 'bg-brand/10 font-medium text-brand hover:bg-brand/15 hover:text-brand'
                        )}
                      >
                        <Icon className="size-4" strokeWidth={1.75} />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                      {item.badge !== undefined && item.badge > 0 && (
                        <SidebarMenuBadge className="rounded-full bg-brand px-1.5 font-mono text-[11px] font-semibold text-brand-fg">
                          {item.badge}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>{t.nav.groupNetwork}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {networkLinks.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        render={<Link href={item.href} />}
                        isActive={active}
                        tooltip={item.label}
                        className={cn(
                          active && 'bg-brand/10 font-medium text-brand hover:bg-brand/15 hover:text-brand'
                        )}
                      >
                        <Icon className="size-4" strokeWidth={1.75} />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                      {item.badge !== undefined && item.badge > 0 && (
                        <SidebarMenuBadge className="rounded-full bg-brand px-1.5 font-mono text-[11px] font-semibold text-brand-fg">
                          {item.badge}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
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
      <SidebarInset className="flex min-h-screen flex-col bg-bg">
        <DemoPersonaBar />

        {/* Single sticky header — Vercel precision */}
        <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-bg/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger
              aria-label={t.nav.sidebarToggle}
              className="hidden md:inline-flex"
            />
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
          </div>

          <div className="flex items-center gap-2">
            {/* Linear ⌘K Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label={t.nav.commandTrigger}
              className="inline-flex h-9 min-h-[36px] items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-2.5 text-xs text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink sm:min-w-[210px] sm:justify-between sm:px-3"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden truncate sm:inline">
                  {t.nav.commandTrigger}
                </span>
              </span>
              <Kbd className="hidden sm:inline-flex">⌘K</Kbd>
            </button>

            <Link
              href="/publish"
              aria-current={isActive('/publish') ? 'page' : undefined}
              className={cn(
                'hidden h-9 min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-colors duration-150 lg:inline-flex',
                isActive('/publish')
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border bg-surface text-ink hover:bg-surface-muted'
              )}
            >
              <PlusCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.nav.postOffer}</span>
            </Link>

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
            'flex-1 focus:outline-none',
            showMobileBar ? 'pb-24 md:pb-0' : 'pb-8 md:pb-0'
          )}
        >
          {children}
        </main>

        {/* Compact Vercel-style Footer */}
        <footer className="mt-12 border-t border-border bg-surface/60">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 sm:px-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2 text-xs text-ink-soft">
              <span className="font-display font-semibold text-ink">
                {t.brand}
              </span>
              <span>·</span>
              <span>{t.tagline}</span>
            </div>

            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-soft"
            >
              <Link href="/offers" className="hover:text-ink">
                {t.nav.offers}
              </Link>
              <Link href="/my-offers/ledger" className="hover:text-ink">
                {t.nav.ledger}
              </Link>
              <Link href="/install" className="hover:text-ink">
                {t.nav.installApp}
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
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors duration-150',
                      active ? 'text-brand' : 'text-ink-soft hover:text-ink'
                    )}
                  >
                    <span className="relative">
                      <Icon
                        className="h-5 w-5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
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
