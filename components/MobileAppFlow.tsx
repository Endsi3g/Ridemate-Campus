'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
import { Tooltip } from '@/components/Tooltip';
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
          <p
            title={shareUrl}
            className="mt-2.5 max-w-full truncate rounded-md bg-surface-muted px-2.5 py-1 font-mono text-[11px] text-ink-soft"
          >
            {shareUrl.replace(/^https?:\/\//, '')}
          </p>
          <Tooltip content={t.install.copyLinkButton}>
            <Button
              variant="outline"
              size="compact"
              onClick={() => void handleCopy()}
              className="mt-4"
            >
              <AnimatePresence mode="wait" initial={false}>
                {copied ? (
                  <motion.span
                    key="copied-icon"
                    initial={{ scale: 0.7 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0.7 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                    className="inline-flex"
                  >
                    <Check className="h-4 w-4 text-success" aria-hidden="true" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="copy-icon"
                    initial={{ scale: 0.85 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0.85 }}
                    transition={{ duration: 0.12 }}
                    className="inline-flex"
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  </motion.span>
                )}
              </AnimatePresence>
              {t.install.copyLinkButton}
            </Button>
          </Tooltip>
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
            className="grid grid-cols-2 gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface-muted p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ios'}
              onClick={() => setManualTab('ios')}
              className={cn(
                'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[calc(var(--radius-control)-4px)] px-3 text-sm font-medium transition-[transform,background-color,color,box-shadow] duration-150 active:scale-[0.97]',
                tab === 'ios'
                  ? 'border border-border/80 bg-surface text-ink shadow-xs'
                  : 'border border-transparent text-ink-soft hover:text-ink'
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
                'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[calc(var(--radius-control)-4px)] px-3 text-sm font-medium transition-[transform,background-color,color,box-shadow] duration-150 active:scale-[0.97]',
                tab === 'android'
                  ? 'border border-border/80 bg-surface text-ink shadow-xs'
                  : 'border border-transparent text-ink-soft hover:text-ink'
              )}
            >
              <AndroidLogo className="h-4 w-4" />
              <ChromeLogo className="h-4 w-4" />
              <span>{t.install.tabAndroid}</span>
            </button>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.ol
              key={tab}
              role="tabpanel"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-4"
            >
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
            </motion.ol>
          </AnimatePresence>

          <div className="flex items-start gap-3 rounded-[var(--radius-control)] border border-border bg-surface-muted p-4 text-sm text-ink-soft">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
            <p>{t.install.noteOfflineHonest}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
