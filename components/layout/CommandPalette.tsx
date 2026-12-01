'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  Bookmark,
  Building2,
  Car,
  Compass,
  Globe,
  Home,
  Map as MapIcon,
  MessageSquare,
  Moon,
  PlusCircle,
  ShieldAlert,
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
  const router = useRouter();
  const { t, theme, toggleTheme, toggleLocale, locale } = useThemeLocale();
  const { schools, currentUser } = useRideMateStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!currentUser) return;
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange, currentUser]);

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
            <CommandItem onSelect={() => go('/planner')}>
              <MapIcon className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.planner}</span>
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
            </CommandItem>
            <CommandItem onSelect={() => go('/messages')}>
              <MessageSquare className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.messages}</span>
            </CommandItem>
            <CommandItem onSelect={() => go('/profile')}>
              <User className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.nav.profile}</span>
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
