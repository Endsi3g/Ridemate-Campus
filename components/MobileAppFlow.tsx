'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { Check, Copy, Download, Info } from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import {
  AndroidLogo,
  ChromeLogo,
  MobileQrMatrix,
  SafariLogo,
} from '@/components/BrandLogos';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const subscribeNoop = () => () => {};
const getClientOrigin = () =>
  typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://ridemate.campus';
const getServerOrigin = () => 'https://ridemate.campus';

export function MobileAppFlow() {
  const { t } = useThemeLocale();
  const { pushToast } = useToast();
  const { isIOS, isInstalled, canInstall, promptInstall } = usePWAInstall();

  const [manualTab, setManualTab] = useState<'ios' | 'android' | null>(null);
  const tab: 'ios' | 'android' = manualTab ?? (isIOS ? 'ios' : 'android');
  const shareUrl = useSyncExternalStore(
    subscribeNoop,
    getClientOrigin,
    getServerOrigin
  );
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      pushToast({ message: t.install.linkCopied, variant: 'success' });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard denial
    }
  };

  const steps = tab === 'ios' ? t.install.iosSteps : t.install.androidSteps;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:py-14">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
          {t.install.heading}
        </h1>
        <p className="max-w-[65ch] text-base text-ink-soft">
          {t.install.subheading}
        </p>
      </header>

      <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-12">
        {/* Scannable ISO-18004 QR Code Handoff */}
        <div className="flex flex-col items-center justify-center rounded-[var(--radius-container)] border border-border bg-surface p-8 text-center md:col-span-5">
          <MobileQrMatrix
            value={shareUrl}
            size={180}
            ariaLabel={t.install.qrAria(shareUrl)}
          />
          <h2 className="mt-5 font-display text-xl font-semibold text-ink">
            {t.install.qrTitle}
          </h2>
          <p className="mt-1 text-sm text-ink-soft">{t.install.qrSubtitle}</p>
          <p className="mt-2 font-mono text-xs text-ink-soft">{shareUrl}</p>
          <Button
            variant="outline"
            size="compact"
            onClick={() => void handleCopy()}
            className="mt-4"
          >
            {copied ? (
              <Check className="h-4 w-4 text-success" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            {t.install.copyLinkButton}
          </Button>
        </div>

        {/* Platform Guide (Accessible Tablist) */}
        <div className="space-y-6 md:col-span-7">
          {isInstalled ? (
            <div
              role="status"
              className="rounded-[var(--radius-container)] border border-success/40 bg-success/10 p-4 text-sm font-medium text-ink"
            >
              {t.install.alreadyInstalled}
            </div>
          ) : canInstall ? (
            <Button
              variant="primary"
              size="touch"
              onClick={() => void promptInstall()}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {t.install.installNowButton}
            </Button>
          ) : null}

          <div
            role="tablist"
            aria-label={t.install.heading}
            className="grid grid-cols-2 gap-2 rounded-[var(--radius-control)] border border-border bg-surface p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ios'}
              onClick={() => setManualTab('ios')}
              className={cn(
                'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors duration-150',
                tab === 'ios'
                  ? 'bg-brand text-brand-fg'
                  : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
              )}
            >
              <SafariLogo className="h-4 w-4" />
              <span>{t.install.tabIos}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'android'}
              onClick={() => setManualTab('android')}
              className={cn(
                'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors duration-150',
                tab === 'android'
                  ? 'bg-brand text-brand-fg'
                  : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
              )}
            >
              <AndroidLogo className="h-4 w-4" />
              <ChromeLogo className="h-4 w-4" />
              <span>{t.install.tabAndroid}</span>
            </button>
          </div>

          <ol role="tabpanel" className="space-y-4">
            {steps.map((stepText, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-muted font-mono text-xs font-semibold text-ink">
                  {idx + 1}
                </span>
                <p className="pt-0.5 text-base leading-relaxed text-ink">
                  {stepText}
                </p>
              </li>
            ))}
          </ol>

          <div className="flex items-start gap-3 rounded-[var(--radius-control)] border border-border bg-surface-muted p-4 text-sm text-ink-soft">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
            <p>{t.install.noteOfflineHonest}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
