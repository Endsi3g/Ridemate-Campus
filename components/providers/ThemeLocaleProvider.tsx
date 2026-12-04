'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ThemeMode } from '@/components/types';
import type { Locale } from '@/lib/ridemate-rules';
import { DICTIONARY, type Translations } from '@/lib/i18n';

const THEME_STORAGE_KEY = 'ridemate_theme_v2';
const LOCALE_STORAGE_KEY = 'ridemate_locale';

interface ThemeLocaleContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: Translations;
}

const ThemeLocaleContext = createContext<ThemeLocaleContextValue | null>(null);

export function ThemeLocaleProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // Always initialize identically on server & initial hydration to avoid mismatch;
  // zero-FOUC inline script in app/layout.tsx already sets .dark on <html> before paint.
  const [theme, setThemeState] = useState<ThemeMode>('light');
  const [locale, setLocaleState] = useState<Locale>('fr');
  const [hydrated, setHydrated] = useState(false);

  // Sync from actual DOM / localStorage once on client mount (never overwrites stored theme!)
  useEffect(() => {
    const domDark = document.documentElement.classList.contains('dark');
    let storedTheme: ThemeMode | null = null;
    let storedLocale: Locale | null = null;
    try {
      const tVal = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (tVal === 'dark' || tVal === 'light') storedTheme = tVal;
      const lVal = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (lVal === 'fr' || lVal === 'en') storedLocale = lVal;
    } catch {
      // Ignore storage access errors
    }

    const resolvedTheme: ThemeMode = storedTheme === 'dark' ? 'dark' : 'light';
    const resolvedLocale: Locale = storedLocale ?? 'fr';
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setThemeState(resolvedTheme);
    setLocaleState(resolvedLocale);
    setHydrated(true);
  }, []);

  // Persist ONLY after initial hydration has read existing preferences
  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage quota errors
    }
  }, [locale, hydrated]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => (prev === 'fr' ? 'en' : 'fr'));
  }, []);

  const t = useMemo(() => DICTIONARY[locale], [locale]);

  const value = useMemo<ThemeLocaleContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      locale,
      setLocale,
      toggleLocale,
      t,
    }),
    [theme, setTheme, toggleTheme, locale, setLocale, toggleLocale, t]
  );

  return (
    <ThemeLocaleContext.Provider value={value}>
      {children}
    </ThemeLocaleContext.Provider>
  );
}

export function useThemeLocale(): ThemeLocaleContextValue {
  const ctx = useContext(ThemeLocaleContext);
  if (!ctx) {
    throw new Error('useThemeLocale must be used inside ThemeLocaleProvider');
  }
  return ctx;
}
