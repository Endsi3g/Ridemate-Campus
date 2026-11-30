'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import {
  Bookmark,
  Car,
  Compass,
  Globe,
  Home,
  LogIn,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Moon,
  PlusCircle,
  Smartphone,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface FullScreenMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Accessible navigation drawer/menu powered by @base-ui/react/dialog:
 * - True focus trap & automatic focus restoration on close
 * - Escape key dismissal
 * - Restores My Rides ("Mes offres") link & displays live unread/pending counts
 * - Zero hover-only instructions on touch devices
 */
export function FullScreenMenu({ open, onOpenChange }: FullScreenMenuProps) {
  const pathname = usePathname();
  const { t, theme, toggleTheme, locale, toggleLocale } = useThemeLocale();
  const {
    currentUser,
    unreadMessagesCount,
    pendingDriverRequestsCount,
    signOut,
  } = useRideMateStore();

  const items = [
    { href: '/', label: t.nav.home, icon: Home },
    { href: '/offers', label: t.nav.offers, icon: Compass },
    { href: '/planner', label: t.nav.planner, icon: MapIcon },
    { href: '/publish', label: t.nav.postOffer, icon: PlusCircle },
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
    { href: '/profile', label: t.nav.profile, icon: User },
    { href: '/install', label: t.nav.installApp, icon: Smartphone },
  ];

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px] transition-opacity duration-200" />
        <BaseDialog.Popup className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-bg text-ink shadow-[var(--shadow-elevated)] focus:outline-none">
          <div className="flex h-16 items-center justify-between border-b border-border px-6">
            <BaseDialog.Title className="font-display text-lg font-semibold text-ink">
              {t.brand}
            </BaseDialog.Title>
            <BaseDialog.Close
              aria-label={t.nav.menuClose}
              className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink"
            >
              <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </BaseDialog.Close>
          </div>

          <nav
            aria-label={t.nav.mainNavAria}
            className="flex-1 overflow-y-auto px-4 py-6"
          >
            <ul className="space-y-1">
              {items.map((item, idx) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => onOpenChange(false)}
                      className={cn(
                        'flex min-h-[48px] items-center justify-between gap-3 rounded-[var(--radius-control)] px-4 py-2 text-base font-medium transition-colors duration-150',
                        active
                          ? 'bg-brand/10 text-brand'
                          : 'text-ink hover:bg-surface-muted'
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <span className="w-6 font-mono text-xs text-ink-soft">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <Icon
                          className="h-5 w-5 shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-brand px-2 py-0.5 font-mono text-xs font-semibold text-brand-fg">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="space-y-4 border-t border-border p-6">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={toggleTheme}
                className="flex-1"
              >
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
              <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-surface p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {currentUser.firstName}
                  </p>
                  <p className="truncate text-xs text-ink-soft">
                    {currentUser.schoolName}
                  </p>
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
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand px-4 text-sm font-medium text-brand-fg transition-colors duration-150 hover:bg-brand-hover"
              >
                <LogIn className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {t.nav.signIn}
              </Link>
            )}
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
