'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bookmark,
  Car,
  Compass,
  Globe,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Moon,
  PlusCircle,
  Sun,
  User,
  WifiOff,
} from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { DemoPersonaBar } from './DemoPersonaBar';
import { FullScreenMenu } from '@/components/FullScreenMenu';
import { Tooltip } from '@/components/Tooltip';
import { cn } from '@/lib/utils';

const FOCUSED_FLOW_PREFIXES = ['/auth', '/onboarding', '/report'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t, theme, toggleTheme, locale, toggleLocale } = useThemeLocale();
  const {
    currentUser,
    unreadMessagesCount,
    pendingDriverRequestsCount,
    isOffline,
    hideMobileBottomNav,
  } = useRideMateStore();
  const [menuOpen, setMenuOpen] = useState(false);

  const isFocusedFlow =
    FOCUSED_FLOW_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    pathname.endsWith('/contact');

  const showMobileBar = !isFocusedFlow && !hideMobileBottomNav;

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  const desktopLinks = [
    { href: '/offers', label: t.nav.offers, icon: Compass },
    { href: '/planner', label: t.nav.planner, icon: MapIcon },
    {
      href: '/my-offers',
      label: t.nav.myOffers,
      icon: Car,
      badge: pendingDriverRequestsCount,
    },
    { href: '/favorites', label: t.nav.favorites, icon: Bookmark },
    {
      href: '/messages',
      label: t.nav.messages,
      icon: MessageSquare,
      badge: unreadMessagesCount,
    },
  ];

  const mobileLinks = [
    { href: '/offers', label: t.nav.offers, icon: Compass },
    { href: '/planner', label: t.nav.planner, icon: MapIcon },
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

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      {/* Skip link for keyboard & screen-reader users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-[var(--radius-control)] focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-fg"
      >
        {t.skipToMain}
      </a>

      {/* Demo persona & resilience bar (mock mode only, non-sticky) */}
      <DemoPersonaBar />

      {/* Single sticky header (never collapses/hides links on scroll) */}
      <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Brand */}
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-control)] px-1 font-display text-lg font-bold tracking-tight text-ink transition-colors duration-150 hover:text-brand"
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] bg-brand font-mono text-sm font-bold text-brand-fg"
              aria-hidden="true"
            >
              RM
            </span>
            <span>{t.brand}</span>
          </Link>

          {/* Desktop navigation (lg+) */}
          <nav
            aria-label={t.nav.mainNavAria}
            className="hidden items-center gap-1 lg:flex"
          >
            {desktopLinks.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors duration-150',
                    active
                      ? 'bg-brand/10 text-brand'
                      : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
                  )}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 font-mono text-xs font-semibold text-brand-fg">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right actions (all secondary/outline so each route holds the single primary CTA) */}
          <div className="flex items-center gap-2">
            <Link
              href="/publish"
              aria-current={isActive('/publish') ? 'page' : undefined}
              className={cn(
                'hidden min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150 sm:inline-flex',
                isActive('/publish')
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border bg-surface text-ink hover:bg-surface-muted'
              )}
            >
              <PlusCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.nav.postOffer}</span>
            </Link>

            <Tooltip content={t.nav.switchLang} side="bottom">
              <button
                type="button"
                onClick={toggleLocale}
                aria-label={t.nav.switchLang}
                className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-[var(--radius-control)] px-2 text-xs font-mono font-semibold uppercase text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink"
              >
                <Globe className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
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
                className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink"
              >
                {theme === 'dark' ? (
                  <Sun className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Moon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </Tooltip>

            {currentUser ? (
              <Link
                href="/profile"
                aria-current={isActive('/profile') ? 'page' : undefined}
                className={cn(
                  'hidden min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150 md:inline-flex',
                  isActive('/profile')
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-border bg-surface text-ink hover:bg-surface-muted'
                )}
              >
                <User className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span className="max-w-[100px] truncate">
                  {currentUser.firstName}
                </span>
              </Link>
            ) : (
              <Link
                href="/auth"
                className="hidden min-h-[40px] items-center rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted md:inline-flex"
              >
                {t.nav.signIn}
              </Link>
            )}

            <Tooltip content={t.nav.menuOpen} side="bottom">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label={t.nav.menuOpen}
                aria-expanded={menuOpen}
                className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-ink transition-colors duration-150 hover:bg-surface-muted"
              >
                <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Tablet navigation strip (768px–1023px — eliminates the old tablet nav dead zone) */}
        <nav
          aria-label={t.nav.mainNavAria}
          className="hidden border-t border-border bg-surface md:flex lg:hidden"
        >
          <div className="mx-auto flex w-full max-w-7xl items-center gap-2 overflow-x-auto px-6 py-1.5">
            {desktopLinks.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors duration-150',
                    active
                      ? 'bg-brand/10 text-brand'
                      : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
                  )}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 font-mono text-xs font-semibold text-brand-fg">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Real / Simulated Offline Banner */}
      {isOffline && (
        <div
          role="status"
          className="border-b border-warning/30 bg-warning/10 px-4 py-3 text-sm text-ink"
        >
          <div className="mx-auto flex max-w-7xl items-start gap-3 sm:px-2">
            <WifiOff
              className="mt-0.5 h-5 w-5 shrink-0 text-warning"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-ink">{t.demo.offlineBannerTitle}</p>
              <p className="text-ink-soft">{t.demo.offlineBannerBody}</p>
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

      {/* Editorial Footer */}
      <footer className="mt-16 border-t border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <p className="font-display text-base font-semibold text-ink">
              {t.brand}
            </p>
            <p className="text-sm text-ink-soft">{t.tagline}</p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-soft"
          >
            <Link href="/offers" className="hover:text-ink">
              {t.nav.offers}
            </Link>
            <Link href="/planner" className="hover:text-ink">
              {t.nav.planner}
            </Link>
            <Link href="/my-offers" className="hover:text-ink">
              {t.nav.myOffers}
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

      {/* Mobile Bottom Navigation Bar (safe-area aware, auto-hidden on focused flows or OfferDetail sticky CTA) */}
      {showMobileBar && (
        <nav
          aria-label={t.nav.mobileNavAria}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)] md:hidden"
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
                      'relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-medium transition-colors duration-150',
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
    </div>
  );
}
