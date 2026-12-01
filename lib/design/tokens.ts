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
    bg: '#0B0D11',
    surface: '#12151B',
    surfaceMuted: '#1A1E26',
    ink: '#ECEFF4',
    inkSoft: '#9AA4B5',
    border: '#232833',
    primary: '#6B9BFF',
    primaryHover: '#8DB1FF',
    primaryFg: '#0B0D11',
    success: '#4AC285',
    warning: '#E8A63C',
    danger: '#F06D65',
    dangerFg: '#0B0D11',
    routeRemaining: '#94A3B8',
    routeAlt: '#64748B',
    markerOutline: '#0B0D11',
    markerNeutralBg: '#ECEFF4',
    markerNeutralFg: '#0B0D11',
  },
  spacing: [4, 8, 16, 24, 32, 48, 64, 96] as const,
  radii: {
    control: '0.5rem',
    container: '0.75rem',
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
