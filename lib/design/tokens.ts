import type { ThemeMode } from '@/components/types';

/**
 * Section 0 — Project Design Tokens (canonical source for Canvas/MapLibre layers
 * and programmatic access; mirrors app/globals.css).
 */
export const DESIGN_TOKENS = {
  light: {
    bg: '#FAF7F2',
    surface: '#FFFFFF',
    surfaceMuted: '#F2EEE6',
    ink: '#1A1D21',
    inkSoft: '#5B6470',
    border: '#E4E0D8',
    primary: '#C2410C',
    primaryHover: '#9A3412',
    primaryFg: '#FFFFFF',
    success: '#1F7A4D',
    warning: '#B26A00',
    danger: '#B3261E',
    dangerFg: '#FFFFFF',
    routeRemaining: '#64748B',
    routeAlt: '#94A3B8',
    markerOutline: '#FFFFFF',
    markerNeutralBg: '#1A1D21',
    markerNeutralFg: '#FAF7F2',
  },
  dark: {
    bg: '#121417',
    surface: '#1B1F24',
    surfaceMuted: '#22272E',
    ink: '#F4F1EA',
    inkSoft: '#A6AFB8',
    border: '#2A3036',
    primary: '#FF7A2F',
    primaryHover: '#FF9252',
    primaryFg: '#121417',
    success: '#4AC285',
    warning: '#E8A63C',
    danger: '#F06D65',
    dangerFg: '#121417',
    routeRemaining: '#94A3B8',
    routeAlt: '#64748B',
    markerOutline: '#121417',
    markerNeutralBg: '#F4F1EA',
    markerNeutralFg: '#121417',
  },
  spacing: [4, 8, 16, 24, 32, 48, 64, 96] as const,
  radii: {
    control: '0.75rem',
    container: '1rem',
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
