'use client';

import React, { useEffect, useRef } from 'react';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import {
  BarChart3,
  BookOpen,
  Bookmark,
  Building2,
  Car,
  Compass,
  Database,
  Globe,
  Home,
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
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useAppRouter();
  const { t, theme, toggleTheme, toggleLocale, locale } = useThemeLocale();
  const { schools, currentUser } = useRideMateStore();
  const gChordTimerRef = useRef<number | null>(null);
  const waitingForGRef = useRef(false);

  useEffect(() => {
    const clearChord = () => {
      waitingForGRef.current = false;
      if (gChordTimerRef.current !== null) {
        window.clearTimeout(gChordTimerRef.current);
        gChordTimerRef.current = null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const lower = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && lower === 'k') {
        if (!currentUser) return;
        e.preventDefault();
        clearChord();
        onOpenChange(!open);
        return;
      }

      if (!currentUser || open || e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const activeEl = document.activeElement as HTMLElement | null;
      const isEditable = (el: HTMLElement | null) =>
        Boolean(
          el &&
            (el.tagName === 'INPUT' ||
              el.tagName === 'TEXTAREA' ||
              el.tagName === 'SELECT' ||
              el.isContentEditable)
        );
      if (isEditable(target) || isEditable(activeEl)) return;

      if (waitingForGRef.current) {
        clearChord();
        const routeMap: Record<string, string> = {
          h: '/',
          r: '/trajets',
          m: '/messages',
          f: '/favorites',
        };
        const dest = routeMap[lower];
        if (dest) {
          e.preventDefault();
          router.push(dest);
        }
        return;
      }

      if (lower === 'g') {
        waitingForGRef.current = true;
        if (gChordTimerRef.current !== null) {
          window.clearTimeout(gChordTimerRef.current);
        }
        gChordTimerRef.current = window.setTimeout(() => {
          waitingForGRef.current = false;
          gChordTimerRef.current = null;
        }, 700);
      } else if (lower === 'n') {
        e.preventDefault();
        router.push('/publish');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearChord();
    };
  }, [open, onOpenChange, currentUser, router]);

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.brand}
      description={t.nav.commandPlaceholder}
    >
      <Command>
        <CommandInput placeholder={t.nav.commandPlaceholder} />
        <CommandList className="max-h-80">
          <CommandEmpty>{t.nav.commandEmpty}</CommandEmpty>

          <CommandGroup heading={t.nav.commandGroupPages}>
            <CommandItem onSelect={() => go('/')}>
              <Home className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.home}</span>
              <CommandShortcut>G H</CommandShortcut>
            </CommandItem>
            <CommandItem onSelect={() => go('/trajets')}>
              <Compass className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.offers}</span>
              <CommandShortcut>G R</CommandShortcut>
            </CommandItem>
            <CommandItem onSelect={() => go('/publish')}>
              <PlusCircle className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.postOffer}</span>
              <CommandShortcut>N</CommandShortcut>
            </CommandItem>
            <CommandItem onSelect={() => go('/my-offers')}>
              <Car className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.myOffers}</span>
            </CommandItem>
            <CommandItem onSelect={() => go('/my-offers/ledger')}>
              <BarChart3 className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.ledger}</span>
            </CommandItem>
            <CommandItem onSelect={() => go('/favorites')}>
              <Bookmark className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.favorites}</span>
              <CommandShortcut>G F</CommandShortcut>
            </CommandItem>
            <CommandItem onSelect={() => go('/messages')}>
              <MessageSquare className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.messages}</span>
              <CommandShortcut>G M</CommandShortcut>
            </CommandItem>
            <CommandItem onSelect={() => go('/profile')}>
              <User className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.profile}</span>
            </CommandItem>
            <CommandItem onSelect={() => go('/profile/privacy')}>
              <Shield className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.privacy}</span>
            </CommandItem>
            <CommandItem onSelect={() => go('/profile/data')}>
              <Database className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.dataAccess}</span>
            </CommandItem>
            {currentUser?.role === 'admin' && (
              <CommandItem onSelect={() => go('/admin')}>
                <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                <span>{t.nav.admin}</span>
              </CommandItem>
            )}
            <CommandItem onSelect={() => go('/guide')}>
              <BookOpen className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.guide}</span>
            </CommandItem>
            <CommandItem onSelect={() => go('/install')}>
              <Smartphone className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.installApp}</span>
            </CommandItem>
            <CommandItem onSelect={() => go('/report')}>
              <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.report}</span>
            </CommandItem>
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup heading={t.nav.commandGroupSchools}>
            {schools.map((school) => (
              <CommandItem
                key={school.id}
                value={`${school.name} ${school.campusLocation}`}
                onSelect={() =>
                  go(`/trajets?campus=${encodeURIComponent(school.name)}`)
                }
              >
                <Building2 className="h-4 w-4 shrink-0 text-ink-soft" strokeWidth={1.75} />
                <span className="truncate">{school.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup heading={t.nav.commandGroupActions}>
            <CommandItem
              onSelect={() => {
                toggleTheme();
                onOpenChange(false);
              }}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.75} />
              )}
              <span>
                {theme === 'dark' ? t.nav.themeLight : t.nav.themeDark}
              </span>
            </CommandItem>
            <CommandItem
              onSelect={() => {
                toggleLocale();
                onOpenChange(false);
              }}
            >
              <Globe className="h-4 w-4" strokeWidth={1.75} />
              <span>
                {t.nav.switchLang} ({locale === 'fr' ? 'EN' : 'FR'})
              </span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
