import type { Locale } from '@/lib/ridemate-rules';
import type { Dictionary } from './types';
import { FR_TRANSLATIONS } from './fr';
import { EN_TRANSLATIONS } from './en';

export type { Translations } from './types';

export const DICTIONARY: Dictionary = {
  fr: FR_TRANSLATIONS,
  en: EN_TRANSLATIONS,
};

export function formatRideDate(iso: string, locale: Locale): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-CA' : 'en-CA', {
    timeZone: 'America/Toronto',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

export function formatRideTime24(iso: string, locale: Locale): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);
  const hh = (parts.find((p) => p.type === 'hour')?.value ?? '00').replace('24', '00');
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return locale === 'fr' ? `${hh} h ${mm}` : `${hh}:${mm}`;
}

export function formatCadAmount(amount: number, locale: Locale): string {
  const rounded = Number.isInteger(amount) ? String(amount) : amount.toFixed(2).replace('.', locale === 'fr' ? ',' : '.');
  return locale === 'fr' ? `${rounded} $` : `$${rounded}`;
}

export function formatRelativeDayLabel(
  iso: string,
  locale: Locale,
  todayLabel: string,
  yesterdayLabel: string
): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  const target = fmt(dt);
  const now = new Date();
  if (target === fmt(now)) return todayLabel;
  const yesterday = new Date(now.getTime() - 86_400_000);
  if (target === fmt(yesterday)) return yesterdayLabel;
  return formatRideDate(iso, locale);
}
