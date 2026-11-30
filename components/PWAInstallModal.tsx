'use client';

import React, { useState } from 'react';
import {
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
  X,
} from 'lucide-react';
import type { Locale } from '../lib/ridemate-rules';
import { useOnlineStatus, usePWAInstall } from '../hooks/use-pwa-install';
import { AppleLogo, GoogleLogo, MobileQrMatrix } from './BrandLogos';

export function OfflineIndicator({ locale }: { locale: Locale }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[68px] md:bottom-4 left-4 right-4 md:left-auto md:right-4 z-50 md:max-w-sm bg-stone-900 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2.5 text-xs font-medium"
    >
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
      <span>
        {locale === 'fr'
          ? 'Mode hors ligne — consultez vos offres en cache, la reconnexion se fera automatiquement.'
          : 'Offline mode — viewing cached content; actions will sync once back online.'}
      </span>
    </div>
  );
}

export function PWAInstallModal({
  open,
  locale,
  onClose,
  onOpenPlanner,
}: {
  open: boolean;
  locale: Locale;
  onClose: () => void;
  onOpenPlanner?: () => void;
}) {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [platformTab, setPlatformTab] = useState<'android' | 'ios'>(
    isIOS ? 'ios' : 'android'
  );
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installNotice, setInstallNotice] = useState<string | null>(null);

  if (!open) return null;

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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-modal-title"
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-stone-200 rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-4 bg-[#FAFAF9]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#C2410C] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="pwa-modal-title"
                className="text-base sm:text-lg font-bold text-stone-900"
              >
                {locale === 'fr'
                  ? 'Télécharger l’application mobile RideMate Campus'
                  : 'Download the RideMate Campus Mobile App'}
              </h2>
              <p className="text-xs text-stone-600">
                {locale === 'fr'
                  ? 'Expérience fluide plein écran façon Uber · iOS & Android · 0 Mo sur l’App Store'
                  : 'Full-screen Uber-like mobile experience · iOS & Android · Instant install'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={locale === 'fr' ? 'Fermer' : 'Close'}
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Left Install Flow + Right Uber-Like Mobile Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Actions, OS Guides, QR Code */}
          <div className="lg:col-span-7 p-6 sm:p-7 space-y-6">
            {isInstalled ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-sm text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <div>
                  <p className="font-semibold">
                    {locale === 'fr'
                      ? 'RideMate Campus est déjà installé !'
                      : 'RideMate Campus is already installed!'}
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    {locale === 'fr'
                      ? 'Lancez l’application directement depuis votre écran d’accueil.'
                      : 'Launch the app directly from your home screen anytime.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => void handleNativeInstall()}
                  disabled={installing}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2.5 shadow-xs"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {canInstall
                      ? locale === 'fr'
                        ? 'Installer maintenant en 1 clic'
                        : 'Install Now in 1 Click'
                      : locale === 'fr'
                        ? 'Installer sur mon téléphone ou ordinateur'
                        : 'Install on Phone or Desktop'}
                  </span>
                </button>
                {installNotice && (
                  <p
                    role="status"
                    className="text-xs text-stone-700 bg-stone-100 border border-stone-200 rounded-lg px-3.5 py-2.5 leading-relaxed"
                  >
                    {installNotice}
                  </p>
                )}
              </div>
            )}

            {/* Platform Tabs: Android / Chrome vs iOS Safari */}
            <div className="space-y-3">
              <div
                role="tablist"
                aria-label={locale === 'fr' ? 'Choisir votre appareil' : 'Choose your device'}
                className="grid grid-cols-2 p-1 bg-stone-100 rounded-xl border border-stone-200"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={platformTab === 'android'}
                  onClick={() => setPlatformTab('android')}
                  className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors ${
                    platformTab === 'android'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <GoogleLogo className="w-3.5 h-3.5" />
                  <span>Android / Chrome</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={platformTab === 'ios'}
                  onClick={() => setPlatformTab('ios')}
                  className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors ${
                    platformTab === 'ios'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <AppleLogo className="w-3.5 h-3.5" />
                  <span>iPhone / Safari (iOS)</span>
                </button>
              </div>

              {platformTab === 'android' ? (
                <ol className="space-y-2.5 text-xs text-stone-700 bg-stone-50 border border-stone-200 rounded-xl p-4">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-stone-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      {locale === 'fr'
                        ? 'Ouvrez RideMate Campus dans Chrome sur Android (ou scannez le code QR ci-dessous).'
                        : 'Open RideMate Campus in Chrome on Android (or scan the QR code below).'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-stone-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      {locale === 'fr'
                        ? 'Appuyez sur « Installer maintenant » ou sur le menu ⋮ en haut à droite → « Installer l’application ».'
                        : 'Tap “Install Now” or the ⋮ menu in the top-right corner → “Install app”.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-stone-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>
                      {locale === 'fr'
                        ? 'L’icône RideMate apparaît sur votre écran d’accueil et s’ouvre en plein écran comme une app native.'
                        : 'The RideMate icon appears on your home screen and launches full-screen like a native app.'}
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 text-xs text-stone-700 bg-stone-50 border border-stone-200 rounded-xl p-4">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-stone-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      {locale === 'fr'
                        ? 'Ouvrez ce lien dans Safari sur votre iPhone ou iPad.'
                        : 'Open this link in Safari on your iPhone or iPad.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-stone-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span className="inline-flex items-center gap-1 flex-wrap">
                      {locale === 'fr'
                        ? 'Touchez le bouton Partager'
                        : 'Tap the Share icon'}
                      <Share className="w-3.5 h-3.5 text-[#C2410C] inline" />
                      {locale === 'fr'
                        ? 'en bas de l’écran, puis « Sur l’écran d’accueil ».'
                        : 'at the bottom of Safari, then select “Add to Home Screen”.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-stone-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>
                      {locale === 'fr'
                        ? 'Touchez « Ajouter » : vous profitez de la carte interactive, des favoris et de la messagerie en un geste.'
                        : 'Tap “Add”: enjoy the interactive map, saved rides, and campus messaging in one tap.'}
                    </span>
                  </li>
                </ol>
              )}
            </div>

            {/* Desktop -> Phone QR Code Handoff */}
            <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl border border-stone-200 bg-white">
              <MobileQrMatrix value={currentUrl} size={112} />
              <div className="space-y-2 text-center sm:text-left flex-1 min-w-0">
                <p className="text-sm font-semibold text-stone-900">
                  {locale === 'fr'
                    ? 'Scanner avec votre téléphone'
                    : 'Scan with your phone'}
                </p>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {locale === 'fr'
                    ? 'Ouvrez l’appareil photo de votre cellulaire ou copiez le lien pour installer RideMate Campus instantanément.'
                    : 'Point your phone camera or copy the link to open and install RideMate Campus immediately.'}
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{locale === 'fr' ? 'Lien copié !' : 'Link copied!'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>
                        {locale === 'fr' ? 'Copier le lien mobile' : 'Copy mobile link'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Uber-like Mobile App Preview */}
          <div className="lg:col-span-5 bg-stone-900 text-white p-6 flex flex-col items-center justify-between gap-5">
            <div className="w-full max-w-[260px] rounded-[28px] border-4 border-stone-700 bg-[#FAFAF9] text-stone-900 overflow-hidden shadow-2xl">
              {/* Top Mini Map Area */}
              <div className="relative h-44 bg-stone-200 overflow-hidden p-3 flex flex-col justify-between">
                {/* Stylized Montreal river/corridor map art */}
                <svg
                  viewBox="0 0 260 176"
                  className="absolute inset-0 w-full h-full"
                  aria-hidden="true"
                >
                  <rect width="260" height="176" fill="#EDEBE6" />
                  <path
                    d="M0 135 Q 80 120 155 142 T 260 128 L 260 176 L 0 176 Z"
                    fill="#D6E6F2"
                  />
                  <path
                    d="M20 35 L 240 65 M 60 0 L 95 176 M 175 0 L 145 176"
                    stroke="#FFFFFF"
                    strokeWidth="4"
                    opacity="0.85"
                  />
                  <path
                    d="M48 118 Q 125 65 205 56"
                    fill="none"
                    stroke="#C2410C"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <circle cx="48" cy="118" r="6" fill="#C2410C" />
                  <circle cx="205" cy="56" r="6" fill="#1C1917" />
                </svg>
                <div className="relative z-10 flex items-center justify-between text-[10px] font-semibold">
                  <span className="px-2 py-0.5 rounded-full bg-white/95 text-stone-900 shadow-xs">
                    RideMate Campus
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-stone-900 text-white font-mono">
                    36 min · 14.7 km
                  </span>
                </div>
                <div className="relative z-10 bg-white/95 rounded-lg p-2 shadow-xs border border-stone-200/80 text-[11px]">
                  <div className="flex items-center gap-1.5 font-semibold text-stone-900 truncate">
                    <MapPin className="w-3 h-3 text-[#C2410C] shrink-0" />
                    <span className="truncate">Métro Longueuil → UdeM</span>
                  </div>
                </div>
              </div>

              {/* Bottom Uber-style Ride Card Sheet */}
              <div className="p-3.5 space-y-2.5 bg-white">
                <div className="w-8 h-1 rounded-full bg-stone-300 mx-auto" />
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-900">
                    {locale === 'fr' ? '3 trajets prêts' : '3 rides ready'}
                  </span>
                  <span className="font-mono text-[11px] text-[#C2410C] font-semibold">
                    07 h 45
                  </span>
                </div>
                <div className="p-2.5 rounded-xl border border-stone-200 bg-stone-50 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-900 truncate">
                      Camille · UdeM
                    </p>
                    <p className="text-[11px] text-stone-600 flex items-center gap-1 truncate">
                      <Car className="w-3 h-3 text-[#C2410C] shrink-0" />
                      <span>Honda Civic 2022</span>
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-white bg-[#C2410C] px-2.5 py-1 rounded-md shrink-0">
                    {locale === 'fr' ? 'Contacter' : 'Contact'}
                  </span>
                </div>
              </div>
            </div>

            <div className="w-full space-y-2 text-xs text-stone-300">
              <div className="flex items-center gap-2">
                <Navigation className="w-3.5 h-3.5 text-[#FB923C] shrink-0" />
                <span>
                  {locale === 'fr'
                    ? 'Planification d’itinéraire et carte interactive intégrée'
                    : 'Built-in interactive map & route planner'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Bell className="w-3.5 h-3.5 text-[#FB923C] shrink-0" />
                <span>
                  {locale === 'fr'
                    ? 'Accès instantané aux messages et trajets favoris'
                    : 'One-tap access to messages and saved rides'}
                </span>
              </div>
              {onOpenPlanner && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPlanner();
                  }}
                  className="mt-2 w-full min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
                >
                  {locale === 'fr'
                    ? 'Essayer le planificateur sur la carte →'
                    : 'Try the Interactive Map Planner →'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
