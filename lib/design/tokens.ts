import type { ThemeMode } from '@/components/types';

/**
 * Section 0 — Project Design Tokens (canonical source for Canvas/MapLibre layers
 * and programmatic access; mirrors app/globals.css).
 */
export const DESIGN_TOKENS = {
  light: {
    bg: '#F7F8FA',
    surface: '#FFFFFF',
    surfaceMuted: '#EEF0F4',
    ink: '#0F172A',
    inkSoft: '#5B6577',
    border: '#E2E5EB',
    primary: '#2563EB',
    primaryHover: '#1D4ED8',
    primaryFg: '#FFFFFF',
    success: '#1F7A4D',
    warning: '#B26A00',
    danger: '#B3261E',
    dangerFg: '#FFFFFF',
    routeRemaining: '#64748B',
    routeAlt: '#94A3B8',
    markerOutline: '#FFFFFF',
    markerNeutralBg: '#0F172A',
    markerNeutralFg: '#F7F8FA',
  },
  dark: {
    bg: '#171717',
    surface: '#262626',
    surfaceMuted: '#1f1f1f',
    ink: '#F5F5F5',
    inkSoft: '#A3A3A3',
    border: '#404040',
    primary: '#3b82f6',
    primaryHover: '#60a5fa',
    primaryFg: '#FFFFFF',
    success: '#4AC285',
    warning: '#E8A63C',
    danger: '#ef4444',
    dangerFg: '#FFFFFF',
    routeRemaining: '#A3A3A3',
    routeAlt: '#737373',
    markerOutline: '#171717',
    markerNeutralBg: '#F5F5F5',
    markerNeutralFg: '#171717',
  },
  spacing: [4, 8, 16, 24, 32, 48, 64, 96] as const,
  radii: {
    control: '0.375rem',
    container: '0.5rem',
  },
  motionMs: {
    feedback: 160,
    layout: 240,
    max: 300,
  },
} as const;

export function getMapPalette(theme: ThemeMode) {
  return theme === 'dark' ? DESIGN_TOKENS.dark : DESIGN_TOKENS.light;
}
