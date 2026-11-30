'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Car,
  Check,
  CheckCircle2,
  Copy,
  Download,
  MapPin,
  Navigation,
  Share,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import type { Locale } from '../lib/ridemate-rules';
import { useOnlineStatus, usePWAInstall } from '../hooks/use-pwa-install';
import { EDITORIAL_EASE } from '../lib/motion-presets';
import {
  AndroidLogo,
  AppleLogo,
  ChromeLogo,
  MobileQrMatrix,
  SafariLogo,
} from './BrandLogos';

export function OfflineIndicator({ locale }: { locale: Locale }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      role="status"
      aria-live="polite"
      className="fixed bottom-[68px] md:bottom-4 left-4 right-4 md:left-auto md:right-4 z-50 md:max-w-sm bg-ink text-bg px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2.5 text-xs font-medium"
    >
      <WifiOff className="w-4 h-4 text-highlight shrink-0" />
      <span>
        {locale === 'fr'
          ? 'Mode hors ligne — consultez vos offres en cache, la reconnexion se fera automatiquement.'
          : 'Offline mode — viewing cached content; actions will sync once back online.'}
      </span>
    </motion.div>
  );
}

export function MobileAppFlow({
  locale,
  onBack,
  onOpenPlanner,
}: {
  locale: Locale;
  onBack: () => void;
  onOpenPlanner: () => void;
}) {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [platformTab, setPlatformTab] = useState<'android' | 'ios'>(
    isIOS ? 'ios' : 'android'
  );
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installNotice, setInstallNotice] = useState<string | null>(null);

  const currentUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://ridemate.campus';

  const handleNativeInstall = async () => {
    setInstalling(true);
    setInstallNotice(null);
    try {
      if (canInstall) {
        const accepted = await promptInstall();
        if (accepted) {
          setInstallNotice(
            locale === 'fr'
              ? 'Application installée sur votre appareil !'
              : 'App installed on your device!'
          );
        }
      } else {
        setInstallNotice(
          locale === 'fr'
            ? 'Dans votre navigateur mobile, ouvrez le menu (⋮ ou Partager) puis choisissez « Installer l’application » ou « Sur l’écran d’accueil ».'
            : 'In your mobile browser, open the browser menu (⋮ or Share) and tap “Install app” or “Add to Home Screen”.'
        );
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{locale === 'fr' ? 'Retour' : 'Back'}</span>
        </motion.button>

        <span className="text-xs font-mono text-brand font-semibold">
          PWA · iOS & Android
        </span>
      </div>

      {/* Main Split Editorial Layout */}
      <div className="rounded-3xl border border-border bg-surface p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center shadow-xs">
        {/* Left: Editorial Mobile Device Mockup */}
        <div className="lg:col-span-5 flex flex-col items-center space-y-5">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EDITORIAL_EASE }}
            className="w-[290px] rounded-[2.5rem] bg-ink p-3 shadow-2xl border-4 border-border"
          >
            <div className="rounded-[1.9rem] bg-bg overflow-hidden border border-border">
              <div className="h-6 bg-surface flex items-center justify-center">
                <span className="w-16 h-1.5 rounded-full bg-border" />
              </div>

              <div className="relative h-44 bg-surface-muted p-3 flex flex-col justify-between overflow-hidden">
                <svg
                  viewBox="0 0 260 150"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  <path
                    d="M30 120 C75 110, 95 62, 145 58 C185 55, 205 32, 232 28"
                    fill="none"
                    stroke="var(--primary)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                  <circle cx="30" cy="120" r="6" fill="var(--primary)" />
                  <circle cx="232" cy="28" r="6" fill="var(--accent)" />
                </svg>

                <div className="relative z-10 flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-full bg-surface/95 text-[10px] font-semibold text-ink shadow-xs">
                    RideMate Mobile
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-brand text-brand-fg text-[10px] font-mono font-bold tabular-nums">
                    36 min · 14.7 km
                  </span>
                </div>

                <div className="relative z-10 flex items-center gap-2 p-2.5 rounded-xl bg-surface/95 border border-border shadow-sm">
                  <div className="w-7 h-7 rounded-lg bg-brand/12 text-brand flex items-center justify-center shrink-0">
                    <Car className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-ink truncate">
                      Métro Longueuil → UdeM
                    </p>
                    <p className="text-[10px] text-ink-soft truncate">
                      Thomas · 3 {locale === 'fr' ? 'places' : 'seats'} ·{' '}
                      {locale === 'fr' ? 'Gratuit' : 'Free'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-surface space-y-2.5">
                <p className="font-display text-sm font-semibold text-ink">
                  {locale === 'fr'
                    ? 'Où allez-vous sur le campus ?'
                    : 'Where are you heading on campus?'}
                </p>
                <div className="p-2.5 rounded-xl bg-bg border border-border flex items-center gap-2 text-[11px] text-ink-soft">
                  <MapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                  <span className="truncate">
                    Pavillon Roger-Gaudry · UdeM
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="p-2 rounded-lg bg-brand text-brand-fg text-center text-[10px] font-semibold">
                    {locale === 'fr' ? 'Planifier A → B' : 'Plan A → B'}
                  </div>
                  <div className="p-2 rounded-lg bg-bg border border-border text-ink text-center text-[10px] font-semibold">
                    {locale === 'fr' ? 'Contacter' : 'Message'}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          <div className="grid grid-cols-3 gap-3 w-full max-w-[310px] text-center text-xs text-ink-soft">
            <div className="p-3 rounded-xl bg-bg border border-border">
              <Navigation className="w-4 h-4 text-brand mx-auto mb-1" />
              <span>{locale === 'fr' ? 'Carte live' : 'Live map'}</span>
            </div>
            <div className="p-3 rounded-xl bg-bg border border-border">
              <Bell className="w-4 h-4 text-highlight mx-auto mb-1" />
              <span>{locale === 'fr' ? 'Alertes' : 'Alerts'}</span>
            </div>
            <div className="p-3 rounded-xl bg-bg border border-border">
              <Smartphone className="w-4 h-4 text-brand mx-auto mb-1" />
              <span>{locale === 'fr' ? 'Hors ligne' : 'Offline'}</span>
            </div>
          </div>
        </div>

        {/* Right: Complete Interactive Install Experience */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink leading-tight">
              {locale === 'fr'
                ? 'Téléchargez RideMate sur votre téléphone'
                : 'Install RideMate on your phone'}
            </h1>
            <p className="text-sm sm:text-base text-ink-soft leading-relaxed max-w-[62ch]">
              {locale === 'fr'
                ? 'Installez la version mobile en plein écran sans passer par un store. Vous retrouvez la carte interactive, les offres, vos favoris et la messagerie instantanément.'
                : 'Install the full-screen mobile app right from your browser with zero app store friction. Get the interactive map, rides, favorites, and chat in one tap.'}
            </p>
          </div>

          {isInstalled && (
            <div className="p-4 rounded-2xl bg-success/10 border border-success/30 text-sm text-success flex items-center gap-2.5 font-semibold">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                {locale === 'fr'
                  ? 'RideMate Campus est déjà installé sur cet appareil.'
                  : 'RideMate Campus is already installed on this device.'}
              </span>
            </div>
          )}

          {/* Animated OS Switcher with layoutId */}
          <div className="inline-flex p-1.5 rounded-2xl bg-surface-muted border border-border gap-1">
            {(['android', 'ios'] as const).map((tab) => {
              const active = platformTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPlatformTab(tab)}
                  className={`relative min-h-[42px] px-5 py-2 text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center gap-2 transition-colors ${
                    active ? 'text-ink' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-os-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-surface shadow-xs border border-border"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-2">
                    {tab === 'android' ? (
                      <>
                        <AndroidLogo className="w-4 h-4" />
                        <ChromeLogo className="w-4 h-4" />
                        <span>Android (Chrome)</span>
                      </>
                    ) : (
                      <>
                        <AppleLogo className="w-4 h-4" />
                        <SafariLogo className="w-4 h-4" />
                        <span>iPhone (Safari)</span>
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Animated Platform Instructions */}
          <AnimatePresence mode="wait">
            {platformTab === 'android' ? (
              <motion.div
                key="android-panel"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                className="p-5 rounded-2xl bg-bg border border-border space-y-4"
              >
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={installing}
                  onClick={() => void handleNativeInstall()}
                  className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {canInstall
                      ? locale === 'fr'
                        ? 'Installer l’application maintenant (1 clic)'
                        : 'Install App Now (1-Tap)'
                      : locale === 'fr'
                        ? 'Lancer l’installation sur cet appareil'
                        : 'Start Install on This Device'}
                  </span>
                </motion.button>

                <ol className="space-y-2.5 text-sm text-ink-soft list-decimal list-inside">
                  <li>
                    {locale === 'fr'
                      ? 'Ouvrez RideMate dans Chrome sur Android.'
                      : 'Open RideMate in Chrome on Android.'}
                  </li>
                  <li>
                    {locale === 'fr'
                      ? 'Touchez le bouton ci-dessus ou le menu ⋮ → « Installer l’application ».'
                      : 'Tap the button above or the ⋮ menu → “Install app”.'}
                  </li>
                  <li>
                    {locale === 'fr'
                      ? 'L’icône RideMate apparaît sur votre écran d’accueil en plein écran.'
                      : 'The RideMate icon appears on your home screen in full-screen mode.'}
                  </li>
                </ol>
              </motion.div>
            ) : (
              <motion.div
                key="ios-panel"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                className="p-5 rounded-2xl bg-bg border border-border space-y-3"
              >
                <ol className="space-y-2.5 text-sm text-ink-soft list-decimal list-inside">
                  <li>
                    {locale === 'fr'
                      ? 'Ouvrez ce lien dans Safari sur votre iPhone.'
                      : 'Open this link in Safari on your iPhone.'}
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="inline-flex items-center gap-1 font-semibold text-ink">
                      <Share className="w-3.5 h-3.5 text-brand" />
                      {locale === 'fr' ? 'Partager' : 'Share'}
                    </span>
                    <span>
                      {locale === 'fr'
                        ? 'en bas de l’écran, puis « Sur l’écran d’accueil ».'
                        : 'at the bottom of Safari, then “Add to Home Screen”.'}
                    </span>
                  </li>
                  <li>
                    {locale === 'fr'
                      ? 'Confirmez « Ajouter » pour lancer RideMate comme une application native.'
                      : 'Tap “Add” to launch RideMate like a native app.'}
                  </li>
                </ol>
              </motion.div>
            )}
          </AnimatePresence>

          {installNotice && (
            <motion.p
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              role="status"
              className="p-3.5 rounded-xl bg-brand/8 border border-brand/25 text-xs text-ink font-medium"
            >
              {installNotice}
            </motion.p>
          )}

          {/* QR Code + One-Click Copy Link Card */}
          <div className="p-5 rounded-2xl border border-border bg-bg flex flex-col sm:flex-row items-center gap-5">
            <div className="p-2 bg-white rounded-xl border border-border shrink-0">
              <MobileQrMatrix value={currentUrl} size={104} />
            </div>
            <div className="flex-1 space-y-2.5 text-center sm:text-left">
              <p className="text-sm font-semibold text-ink">
                {locale === 'fr'
                  ? 'Ouvrir directement sur votre téléphone'
                  : 'Open directly on your phone'}
              </p>
              <p className="text-xs text-ink-soft leading-relaxed">
                {locale === 'fr'
                  ? 'Copiez le lien ci-dessous pour vous l’envoyer par texto ou courriel et l’installer en quelques secondes.'
                  : 'Copy the link below to text or email yourself and install in seconds.'}
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => void handleCopyUrl()}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-border bg-surface hover:border-brand text-xs font-semibold text-ink inline-flex items-center gap-1.5 transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-success" />
                      <span className="text-success">
                        {locale === 'fr' ? 'Lien copié !' : 'Link copied!'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-brand" />
                      <span>
                        {locale === 'fr'
                          ? 'Copier le lien mobile'
                          : 'Copy mobile link'}
                      </span>
                    </>
                  )}
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={onOpenPlanner}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-brand/10 hover:bg-brand/15 text-brand text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>
                    {locale === 'fr'
                      ? 'Essayer la carte maintenant'
                      : 'Try interactive map now'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </motion.button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
