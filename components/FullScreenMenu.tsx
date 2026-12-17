'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Bookmark,
  Building2,
  Car,
  Compass,
  Database,
  Globe,
  Home,
  LogIn,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Moon,
  PlusCircle,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  User,
} from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { RideMateLogo } from '@/components/BrandLogos';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { useRouteTransition } from '@/components/layout/RouteTransitionProvider';
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

export interface FullScreenMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FullScreenMenu({ open, onOpenChange }: FullScreenMenuProps) {
  const pathname = usePathname();
  const { t, theme, toggleTheme, locale, toggleLocale } = useThemeLocale();
  const { isNavigating, pendingHref } = useRouteTransition();
  const {
    currentUser,
    activeRoleView,
    setActiveRoleView,
    unreadMessagesCount,
    pendingDriverRequestsCount,
    signOut,
  } = useRideMateStore();

  const passengerItems = [
    { href: '/', label: t.nav.home, icon: Home },
    { href: '/trajets', label: t.nav.offers, icon: Compass },
    { href: '/etablissements', label: t.schoolsDirectory.navLabel, icon: Building2 },
    { href: '/favorites', label: t.nav.favorites, icon: Bookmark },
    {
      href: '/messages',
      label: t.nav.messages,
      icon: MessageSquare,
      badge: unreadMessagesCount,
    },
    { href: '/profile', label: t.nav.profile, icon: User },
    { href: '/profile/privacy', label: t.nav.privacy, icon: Shield },
    { href: '/profile/data', label: t.nav.dataAccess, icon: Database },
    ...(currentUser?.role === 'admin'
      ? [{ href: '/admin', label: t.nav.admin, icon: ShieldCheck }]
      : []),
    { href: '/report', label: t.nav.report, icon: ShieldAlert },
    { href: '/install', label: t.nav.installApp, icon: Smartphone },
  ];

  const driverItems = [
    {
      href: '/my-offers',
      label: t.nav.myOffers,
      icon: Car,
      badge: pendingDriverRequestsCount,
    },
    { href: '/publish', label: t.nav.postOffer, icon: PlusCircle },
    { href: '/my-offers/ledger', label: t.nav.ledger, icon: BarChart3 },
    { href: '/trajets', label: t.nav.offers, icon: Compass },
    { href: '/etablissements', label: t.schoolsDirectory.navLabel, icon: Building2 },
    {
      href: '/messages',
      label: t.nav.messages,
      icon: MessageSquare,
      badge: unreadMessagesCount,
    },
    { href: '/profile', label: t.nav.profile, icon: User },
    { href: '/profile/privacy', label: t.nav.privacy, icon: Shield },
    { href: '/profile/data', label: t.nav.dataAccess, icon: Database },
    ...(currentUser?.role === 'admin'
      ? [{ href: '/admin', label: t.nav.admin, icon: ShieldCheck }]
      : []),
    { href: '/report', label: t.nav.report, icon: ShieldAlert },
    { href: '/install', label: t.nav.installApp, icon: Smartphone },
  ];

  const items = activeRoleView === 'driver' ? driverItems : passengerItems;

  const isActive = (href: string) =>
    href === '/'
      ? pathname === '/'
      : href === '/my-offers'
        ? pathname === '/my-offers'
        : href === '/profile'
          ? pathname === '/profile'
          : pathname.startsWith(href);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full max-w-sm flex-col bg-bg p-0 text-ink"
      >
        <SheetHeader className="space-y-3 border-b border-border px-6 py-4">
          <SheetTitle className="flex items-center gap-2.5 font-display text-lg font-semibold text-ink">
            <RideMateLogo className="size-7" />
            <span>{t.brand}</span>
          </SheetTitle>

          {currentUser && currentUser.commuteRole === 'both' && (
            <div
              role="group"
              aria-label={t.nav.roleSwitchAria}
              className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-border bg-surface-muted p-1"
            >
              <button
                type="button"
                aria-pressed={activeRoleView === 'passenger'}
                onClick={() => setActiveRoleView('passenger')}
                className={cn(
                  'inline-flex h-8 items-center justify-center gap-1.5 rounded-[calc(var(--radius-control)-3px)] px-2 text-xs font-medium transition-colors duration-150',
                  activeRoleView === 'passenger'
                    ? 'border border-border/80 bg-surface text-ink shadow-2xs'
                    : 'text-ink-soft hover:text-ink'
                )}
              >
                <Compass className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.nav.roleViewPassenger}</span>
              </button>
              <button
                type="button"
                aria-pressed={activeRoleView === 'driver'}
                onClick={() => setActiveRoleView('driver')}
                className={cn(
                  'inline-flex h-8 items-center justify-center gap-1.5 rounded-[calc(var(--radius-control)-3px)] px-2 text-xs font-medium transition-colors duration-150',
                  activeRoleView === 'driver'
                    ? 'border border-border/80 bg-surface text-ink shadow-2xs'
                    : 'text-ink-soft hover:text-ink'
                )}
              >
                <Car className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.nav.roleViewDriver}</span>
              </button>
            </div>
          )}
        </SheetHeader>

        <nav
          aria-label={t.nav.mainNavAria}
          className="flex-1 overflow-y-auto px-3 py-4"
        >
          <ul className="space-y-1">
            {items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              const loadingThis = isNavigating && pendingHref === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onOpenChange(false)}
                    className={cn(
                      'flex min-h-[44px] items-center justify-between gap-3 rounded-[var(--radius-control)] px-3 py-2 text-sm font-medium transition-[transform,background-color,color] duration-150 active:scale-[0.98]',
                      active
                        ? 'bg-brand/10 text-brand'
                        : 'text-ink hover:bg-surface-muted'
                    )}
                  >
                    <span className="flex items-center gap-3">
                      {loadingThis ? (
                        <Spinner
                          className="h-4 w-4 shrink-0 text-brand"
                          aria-hidden="true"
                        />
                      ) : (
                        <Icon
                          className="h-4 w-4 shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 py-0.5 font-mono text-xs font-semibold text-brand-fg">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <Separator />

        <SheetFooter className="flex-col gap-3 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="flex w-full items-center gap-2">
            <Button variant="outline" onClick={toggleTheme} className="flex-1">
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {theme === 'dark' ? t.nav.themeLight : t.nav.themeDark}
              </span>
            </Button>
            <Button
              variant="outline"
              onClick={toggleLocale}
              aria-label={t.nav.switchLang}
            >
              <Globe className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="font-mono uppercase">
                {locale === 'fr' ? 'EN' : 'FR'}
              </span>
            </Button>
          </div>

          {currentUser ? (
            <div className="flex w-full items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-surface p-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar size="sm">
                  {currentUser.avatarUrl && (
                    <AvatarImage
                      src={currentUser.avatarUrl}
                      alt={currentUser.firstName}
                    />
                  )}
                  <AvatarFallback className="bg-surface-muted font-mono text-xs font-semibold text-ink">
                    {currentUser.firstName.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {currentUser.firstName}
                  </p>
                  <p className="truncate text-xs text-ink-soft">
                    {currentUser.schoolName}
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="compact"
                onClick={() => {
                  void signOut();
                  onOpenChange(false);
                }}
              >
                <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {t.auth.signOut}
              </Button>
            </div>
          ) : (
            <Link
              href="/auth"
              onClick={() => onOpenChange(false)}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand px-4 text-sm font-medium text-brand-fg transition-colors duration-150 hover:bg-brand-hover"
            >
              <LogIn className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t.nav.signIn}
            </Link>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
