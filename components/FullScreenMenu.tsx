'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Car,
  CheckCircle2,
  Compass,
  Globe,
  Home,
  LogIn,
  LogOut,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Moon,
  PlusCircle,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { localizeSchoolName, type Locale } from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';
import { EDITORIAL_EASE, EDITORIAL_SPRING } from '../lib/motion-presets';
import type { AppView, ThemeMode, UserProfile } from './types';

type MenuEntryId =
  | 'welcome'
  | 'offers'
  | 'planner'
  | 'publish'
  | 'favorites'
  | 'messages'
  | 'profile'
  | 'mobile-app'
  | 'auth-signup';

interface MenuEntry {
  id: MenuEntryId;
  index: string;
  label: string;
  subtitle: string;
  previewHeadline: string;
  previewBody: string;
  highlights: string[];
  ctaLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

export function FullScreenMenu({
  open,
  view,
  currentUser,
  favoriteCount,
  offerCount,
  locale,
  theme,
  t,
  onClose,
  onNavigate,
  onOpenAuth,
  onToggleLocale,
  onToggleTheme,
  onSignOut,
}: {
  open: boolean;
  view: AppView;
  currentUser: UserProfile | null;
  favoriteCount: number;
  offerCount: number;
  locale: Locale;
  theme: ThemeMode;
  t: Translations;
  onClose: () => void;
  onNavigate: (target: AppView) => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onToggleLocale: () => void;
  onToggleTheme: () => void;
  onSignOut: () => Promise<void>;
}) {
  const prefersReduced = useReducedMotion();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const initialHovered: MenuEntryId =
    view === 'offer-detail'
      ? 'offers'
      : view === 'auth' || view === 'onboarding'
        ? 'auth-signup'
        : view === 'welcome' ||
            view === 'offers' ||
            view === 'planner' ||
            view === 'publish' ||
            view === 'favorites' ||
            view === 'messages' ||
            view === 'profile' ||
            view === 'mobile-app'
          ? view
          : 'offers';

  const [hoveredId, setHoveredId] = useState<MenuEntryId>(initialHovered);

  // Sync hovered preview when opening menu
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => setHoveredId(initialHovered));
  }, [open, initialHovered]);

  // Lock background scroll and bind Escape key
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 80);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const entries: MenuEntry[] = [
    {
      id: 'welcome',
      index: '01',
      label: locale === 'fr' ? 'Accueil' : 'Home',
      subtitle:
        locale === 'fr'
          ? 'Présentation, carte en direct et aperçu campus'
          : 'Overview, live map preview & campus network',
      previewHeadline:
        locale === 'fr'
          ? 'Le covoiturage étudiant gratuit du Grand Montréal'
          : 'Free student carpooling across Greater Montreal',
      previewBody:
        locale === 'fr'
          ? 'Découvrez comment RideMate relie les universités, cégeps et centres de formation sans frais ni commission, avec itinéraires OpenStreetMap en direct.'
          : 'See how RideMate connects universities, colleges, and training centers with zero fees and real OpenStreetMap routing.',
      highlights:
        locale === 'fr'
          ? [
              'Carte interactive embarquée avec temps calibrés (~36 min)',
              'Connexion Google, Apple ou courriel d’établissement',
              'Séquence de bienvenue étudiante en 4 étapes',
            ]
          : [
              'Embedded live street map with calibrated ETAs (~36 min)',
              'Google, Apple, or any student email sign-in',
              '4-part student welcome & commute guide',
            ],
      ctaLabel: locale === 'fr' ? 'Aller à l’accueil' : 'Go to Home',
      icon: Home,
    },
    {
      id: 'offers',
      index: '02',
      label: t.nav.offers,
      subtitle:
        locale === 'fr'
          ? `${offerCount} trajets disponibles sur votre campus`
          : `${offerCount} active rides around your campus`,
      previewHeadline:
        locale === 'fr'
          ? 'Explorez les trajets étudiants en pleine largeur'
          : 'Browse active student carpool offers',
      previewBody:
        locale === 'fr'
          ? 'Filtrez par point de départ, campus ou date, survolez une offre pour tracer son vrai chemin routier et accédez aux fiches conducteurs complètes.'
          : 'Filter by departure hub, campus, or date, hover any listing to trace its real street route, and open detailed driver profiles.',
      highlights:
        locale === 'fr'
          ? [
              'Fiches d’offres pleine largeur avec suivi temps réel',
              'Profils conducteurs vérifiés et avis étoilés',
              'Sauvegarde rapide en favoris en un clic',
            ]
          : [
              'Full-width offer pages with live route tracking',
              'Verified driver profiles and star ratings',
              'One-click bookmarking into favorites',
            ],
      ctaLabel: locale === 'fr' ? 'Explorer les offres' : 'Browse rides',
      icon: Compass,
      badge: String(offerCount),
    },
    {
      id: 'planner',
      index: '03',
      label: locale === 'fr' ? 'Carte interactive' : 'Interactive Map',
      subtitle:
        locale === 'fr'
          ? 'Itinéraires A → B réels, alternatives et suivi live'
          : 'Real A → B routes, alternatives & live tracking',
      previewHeadline:
        locale === 'fr'
          ? 'Planifiez et suivez votre corridor A → B en direct'
          : 'Plan and track your A → B campus route live',
      previewBody:
        locale === 'fr'
          ? 'Comparez plusieurs trajets OpenStreetMap réels avec temps calibrés Montréal, choisissez un point de rencontre sécurisé et repérez les conducteurs compatibles.'
          : 'Compare real OpenStreetMap alternatives with realistic Montreal ETAs, pick safe public meeting hubs, and spot matching student drivers.',
      highlights:
        locale === 'fr'
          ? [
              'Carte panoramique grand format + mode focus',
              'Simulation temps réel 1× / 2× avec ETA dynamique',
              'Publication pré-remplie en un clic depuis la carte',
            ]
          : [
              'Panoramic full-size map with focus mode',
              '1× / 2× real-time trip tracking with live ETA',
              'One-click handoff to publish the exact route',
            ],
      ctaLabel: locale === 'fr' ? 'Ouvrir la carte' : 'Open interactive map',
      icon: MapIcon,
    },
    {
      id: 'publish',
      index: '04',
      label: t.nav.postOffer,
      subtitle:
        locale === 'fr'
          ? 'Assistant guidé en 4 étapes + aperçu complet'
          : '4-step guided wizard with live listing preview',
      previewHeadline:
        locale === 'fr'
          ? 'Publiez vos places libres en moins de 60 secondes'
          : 'Post empty seats in under 60 seconds',
      previewBody:
        locale === 'fr'
          ? 'Un parcours guidé étape par étape : itinéraire A → B avec durée estimée, horaire et places, véhicule et confort à bord, puis aperçu final avant publication.'
          : 'A focused 4-step editorial wizard: A → B route with ETA, schedule & seats, vehicle & comfort checklist, and full preview before publishing.',
      highlights:
        locale === 'fr'
          ? [
              'Autocomplétion des points de rencontre montréalais',
              'Préférences cliquables et photo du véhicule optionnelle',
              'Écran de confirmation avec partage immédiat',
            ]
          : [
              'Montreal campus & metro autocomplete hubs',
              'Clickable ride preferences & optional vehicle photo',
              'Dedicated confirmation screen with instant view link',
            ],
      ctaLabel: locale === 'fr' ? 'Lancer la publication' : 'Start publishing',
      icon: PlusCircle,
    },
    {
      id: 'favorites',
      index: '05',
      label: t.nav.favorites,
      subtitle:
        locale === 'fr'
          ? 'Vos corridors et trajets mis de côté'
          : 'Your saved campus rides & corridors',
      previewHeadline:
        locale === 'fr'
          ? 'Retrouvez instantanément vos trajets favoris'
          : 'Instant access to your bookmarked rides',
      previewBody:
        locale === 'fr'
          ? 'Gardez sous la main les trajets qui correspondent à votre horaire de cours et accédez en un clic à la demande de place.'
          : 'Keep rides that match your class schedule in one organized list and jump straight into seat requests.',
      highlights:
        locale === 'fr'
          ? [
              'Tri automatique des places encore ouvertes en premier',
              'Synchronisé avec votre session étudiante',
              'Accès direct au contact conducteur',
            ]
          : [
              'Open upcoming rides automatically sorted first',
              'Synced across your student session',
              'Direct jump to seat request & driver chat',
            ],
      ctaLabel: locale === 'fr' ? 'Voir mes favoris' : 'View favorites',
      icon: Bookmark,
      badge: favoriteCount > 0 ? String(favoriteCount) : undefined,
    },
    {
      id: 'messages',
      index: '06',
      label: t.nav.messages,
      subtitle:
        locale === 'fr'
          ? 'Discussions privées et ETA du trajet associé'
          : 'Private chats with live linked-ride ETA',
      previewHeadline:
        locale === 'fr'
          ? 'Coordonnez votre point de rencontre sans exposer vos données'
          : 'Coordinate pickups without sharing private contacts',
      previewBody:
        locale === 'fr'
          ? 'Échangez directement avec vos covoitureurs, visualisez le temps de trajet estimé dans l’en-tête et gardez un contrôle complet sur le blocage ou signalement.'
          : 'Message classmates directly with linked route ETAs in the header, plus instant reporting and user blocking controls.',
      highlights:
        locale === 'fr'
          ? [
              'Courriel et téléphone jamais exposés publiquement',
              'Durée estimée calibrée affichée sur chaque trajet lié',
              'Flux complet de réservation et confirmation inclus',
            ]
          : [
              'Email and phone never exposed publicly',
              'Calibrated route ETA shown on each linked ride',
              'Full seat request & confirmation flow included',
            ],
      ctaLabel: locale === 'fr' ? 'Ouvrir la messagerie' : 'Open messages',
      icon: MessageSquare,
    },
    {
      id: 'profile',
      index: '07',
      label: t.nav.profile,
      subtitle:
        locale === 'fr'
          ? 'Établissement, véhicule, langue et Loi 25'
          : 'Campus, vehicle, language & Law 25 privacy',
      previewHeadline:
        locale === 'fr'
          ? 'Gérez votre identité étudiante et vos données'
          : 'Manage your student profile & privacy settings',
      previewBody:
        locale === 'fr'
          ? 'Mettez à jour votre prénom, votre université ou centre de formation, consultez vos utilisateurs bloqués ou supprimez votre compte conformément à la Loi 25.'
          : 'Update your first name, campus or training center, manage blocked users, or delete your account under Quebec Law 25.',
      highlights:
        locale === 'fr'
          ? [
              'Conformité Loi 25 et suppression de compte en un geste',
              'Changement d’établissement à tout moment',
              'Historique de modération et sécurité transparent',
            ]
          : [
              'Quebec Law 25 compliance & instant account deletion',
              'Switch campus or training center anytime',
              'Transparent safety & moderation controls',
            ],
      ctaLabel: locale === 'fr' ? 'Accéder au profil' : 'Open profile',
      icon: User,
    },
    {
      id: 'mobile-app',
      index: '08',
      label: locale === 'fr' ? 'Application mobile' : 'Mobile App',
      subtitle:
        locale === 'fr'
          ? 'Installer RideMate sur iOS & Android (PWA)'
          : 'Install RideMate on iOS & Android (PWA)',
      previewHeadline:
        locale === 'fr'
          ? 'Emportez la carte et vos trajets dans votre poche'
          : 'Take the campus map and rides everywhere',
      previewBody:
        locale === 'fr'
          ? 'Parcours complet d’installation pour iPhone et Android avec code QR, lien copiable en un clic, accès hors ligne et mode plein écran natif.'
          : 'Full-screen iOS & Android install guide with scannable QR code, one-tap link copy, offline cache, and native home-screen launch.',
      highlights:
        locale === 'fr'
          ? [
              'Installation native sans passer par un store payant',
              'Guide interactif iOS (Safari) et Android (Chrome)',
              'Même carte interactive et notifications rapides',
            ]
          : [
              'Native home-screen install with zero app-store friction',
              'Interactive iOS Safari & Android Chrome guides',
              'Full interactive map and fast commute access',
            ],
      ctaLabel:
        locale === 'fr' ? 'Installer l’app mobile' : 'Install mobile app',
      icon: Smartphone,
    },
  ];

  if (!currentUser) {
    entries.push({
      id: 'auth-signup',
      index: '09',
      label: locale === 'fr' ? 'S’inscrire / Connexion' : 'Sign up / Sign in',
      subtitle:
        locale === 'fr'
          ? 'Page dédiée puis onboarding adaptatif complet'
          : 'Dedicated page leading to adaptive onboarding',
      previewHeadline:
        locale === 'fr'
          ? 'Créez votre compte et personnalisez votre campus'
          : 'Create your student account with guided onboarding',
      previewBody:
        locale === 'fr'
          ? 'Connectez-vous avec Google, Apple ou votre courriel, puis laissez-vous guider étape par étape selon votre rôle (passager ou conducteur).'
          : 'Join with Google, Apple, or any email address, then glide through adaptive onboarding tailored to your passenger or driver role.',
      highlights:
        locale === 'fr'
          ? [
              'Ajout vérifié sur Google de votre école ou CFP',
              'Étape véhicule ajoutée automatiquement si conducteur',
              'Compte pilote disponible pour tout tester immédiatement',
            ]
          : [
              'Google-verified registration for custom schools & centers',
              'Vehicle step automatically adapts for drivers',
              'Instant Pilot Account available to explore right away',
            ],
      ctaLabel:
        locale === 'fr' ? 'Commencer l’inscription' : 'Start sign-up flow',
      icon: UserPlus,
    });
  }

  const activeEntry =
    entries.find((e) => e.id === hoveredId) ?? entries[0];

  const handleSelectEntry = (id: MenuEntryId) => {
    onClose();
    if (id === 'auth-signup') {
      onOpenAuth('signup');
      return;
    }
    onNavigate(id);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="fullscreen-menu-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={
            locale === 'fr'
              ? 'Menu de navigation plein écran'
              : 'Full-screen navigation menu'
          }
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.08 : 0.28, ease: EDITORIAL_EASE }}
          className="fixed inset-0 z-50 bg-bg/98 backdrop-blur-xl flex flex-col overflow-y-auto"
        >
          {/* Top Bar inside Full-Screen Menu */}
          <div className="w-full max-w-7xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between gap-4 border-b border-border">
            <button
              type="button"
              onClick={() => handleSelectEntry('welcome')}
              className="font-display text-xl sm:text-2xl font-bold tracking-tight text-ink hover:text-brand transition-colors"
            >
              {t.brand}
            </button>

            <div className="flex items-center gap-2.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onToggleTheme}
                aria-label={
                  theme === 'dark'
                    ? locale === 'fr'
                      ? 'Passer au thème clair'
                      : 'Switch to light theme'
                    : locale === 'fr'
                      ? 'Passer au thème sombre'
                      : 'Switch to dark theme'
                }
                className="min-h-[42px] px-3.5 py-2 rounded-full border border-border bg-surface text-ink hover:border-brand text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-highlight" />
                ) : (
                  <Moon className="w-4 h-4 text-brand" />
                )}
                <span className="hidden sm:inline">
                  {theme === 'dark'
                    ? locale === 'fr'
                      ? 'Clair'
                      : 'Light'
                    : locale === 'fr'
                      ? 'Sombre'
                      : 'Dark'}
                </span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onToggleLocale}
                aria-label={
                  locale === 'fr'
                    ? 'Changer la langue en anglais'
                    : 'Switch language to French'
                }
                className="min-h-[42px] px-3.5 py-2 rounded-full border border-border bg-surface text-ink hover:border-brand text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Globe className="w-4 h-4 text-brand" />
                <span>{locale.toUpperCase()}</span>
              </motion.button>

              <motion.button
                ref={closeButtonRef}
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={onClose}
                aria-label={t.common.close}
                className="min-h-[44px] min-w-[44px] rounded-full border border-border bg-surface hover:border-brand hover:text-brand text-ink flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>
          </div>

          {/* Main 2-Column Full-Screen Body: Editorial Fraunces List (Left) + Live Hover Preview (Right) */}
          <div className="flex-1 w-full max-w-7xl mx-auto px-5 sm:px-8 py-6 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left Column: Staggered Editorial Navigation */}
            <nav
              aria-label={
                locale === 'fr'
                  ? 'Navigation plein écran'
                  : 'Full-screen navigation'
              }
              className="lg:col-span-6 space-y-1.5"
            >
              <p className="text-xs font-medium text-ink-soft mb-4">
                {locale === 'fr'
                  ? 'Survolez une section pour découvrir son aperçu en direct'
                  : 'Hover any section to preview what it does'}
              </p>

              {entries.map((entry, idx) => {
                const isHovered = activeEntry.id === entry.id;
                const isCurrent =
                  view === entry.id ||
                  (entry.id === 'offers' && view === 'offer-detail') ||
                  (entry.id === 'auth-signup' &&
                    (view === 'auth' || view === 'onboarding'));

                return (
                  <motion.button
                    key={entry.id}
                    type="button"
                    initial={prefersReduced ? { opacity: 1 } : { opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      delay: prefersReduced ? 0 : idx * 0.03,
                      duration: 0.28,
                      ease: EDITORIAL_EASE,
                    }}
                    whileHover={prefersReduced ? undefined : { x: 6 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.99 }}
                    onMouseEnter={() => setHoveredId(entry.id)}
                    onFocus={() => setHoveredId(entry.id)}
                    onClick={() => handleSelectEntry(entry.id)}
                    data-testid={`fs-menu-item-${entry.id}`}
                    className={`group w-full text-left px-4 py-3.5 rounded-2xl flex items-center justify-between gap-4 transition-colors ${
                      isHovered
                        ? 'bg-surface border border-border shadow-xs'
                        : 'border border-transparent hover:bg-surface/60'
                    }`}
                  >
                    <div className="flex items-baseline gap-4 min-w-0">
                      <span
                        className={`font-mono text-xs tabular-nums transition-colors ${
                          isHovered || isCurrent
                            ? 'text-highlight font-semibold'
                            : 'text-ink-soft'
                        }`}
                      >
                        {entry.index}.
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`font-display text-2xl sm:text-[28px] font-semibold leading-tight transition-colors ${
                              isCurrent
                                ? 'text-brand'
                                : isHovered
                                  ? 'text-ink'
                                  : 'text-ink/85'
                            }`}
                          >
                            {entry.label}
                          </span>
                          {entry.badge && (
                            <span className="font-mono text-xs font-semibold text-highlight tabular-nums">
                              ({entry.badge})
                            </span>
                          )}
                          {isCurrent && (
                            <span className="text-[11px] font-semibold text-brand">
                              · {locale === 'fr' ? 'Actuel' : 'Current'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-ink-soft truncate mt-0.5">
                          {entry.subtitle}
                        </p>
                      </div>
                    </div>

                    <ArrowUpRight
                      className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                        isHovered
                          ? 'text-brand translate-x-0.5 -translate-y-0.5 opacity-100'
                          : 'text-ink-soft/40 opacity-50'
                      }`}
                    />
                  </motion.button>
                );
              })}
            </nav>

            {/* Right Column: Live Interactive Hover Preview Stage */}
            <div className="lg:col-span-6 lg:sticky lg:top-8">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeEntry.id}
                  initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.985 }}
                  transition={EDITORIAL_SPRING}
                  data-testid="fs-menu-preview-panel"
                  className="rounded-3xl border border-border bg-surface p-6 sm:p-8 shadow-lg space-y-6"
                >
                  {/* Visual Mini-Preview Stage tailored to the hovered page */}
                  <PageMiniMockup entryId={activeEntry.id} locale={locale} />

                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-brand">
                      <activeEntry.icon className="w-4 h-4 shrink-0" />
                      <span>
                        {activeEntry.index} · {activeEntry.label}
                      </span>
                    </div>

                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink leading-tight">
                      {activeEntry.previewHeadline}
                    </h2>

                    <p className="text-sm sm:text-[15px] text-ink-soft leading-relaxed max-w-[62ch]">
                      {activeEntry.previewBody}
                    </p>
                  </div>

                  {/* Concrete capabilities list */}
                  <ul className="space-y-2.5 pt-2 border-t border-border">
                    {activeEntry.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-sm text-ink"
                      >
                        <CheckCircle2 className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Direct Action Button */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.015 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleSelectEntry(activeEntry.id)}
                      className="min-h-[46px] px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                      <span>{activeEntry.ctaLabel}</span>
                      <ArrowRight className="w-4 h-4" />
                    </motion.button>

                    {!currentUser && activeEntry.id !== 'auth-signup' && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAuth('signin');
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-ink-soft hover:text-ink inline-flex items-center gap-1.5 transition-colors"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>{t.nav.signIn}</span>
                      </button>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Bottom User / Session Strip */}
          <div className="w-full max-w-7xl mx-auto px-5 sm:px-8 py-5 border-t border-border flex flex-wrap items-center justify-between gap-4">
            {currentUser ? (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-brand text-brand-fg font-semibold text-sm flex items-center justify-center">
                  {currentUser.firstName.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-semibold text-ink flex items-center gap-1.5">
                    <span>{currentUser.firstName}</span>
                    {currentUser.emailVerified && (
                      <ShieldCheck className="w-4 h-4 text-success" />
                    )}
                  </p>
                  <p className="text-xs text-ink-soft">
                    {localizeSchoolName(currentUser.schoolName ?? 'Campus', locale)} · {currentUser.schoolEmail}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-ink-soft">
                  {locale === 'fr'
                    ? 'Prêt à rejoindre le réseau de votre campus ?'
                    : 'Ready to join your campus carpool network?'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth('signin');
                  }}
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  {t.nav.signIn}
                </button>
              </div>
            )}

            {currentUser && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={async () => {
                  onClose();
                  await onSignOut();
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-danger/30 text-danger hover:bg-danger/10 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.auth.signOut}</span>
              </motion.button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Tailored visual mini-preview illustration rendered inside the hover preview card */
function PageMiniMockup({
  entryId,
  locale,
}: {
  entryId: MenuEntryId;
  locale: Locale;
}) {
  if (entryId === 'planner' || entryId === 'welcome') {
    return (
      <div className="rounded-2xl border border-border bg-bg p-4 space-y-3 overflow-hidden">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-ink inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-brand" />
            <span>Métro Longueuil → UdeM Roger-Gaudry</span>
          </span>
          <span className="font-mono text-xs font-semibold text-brand tabular-nums">
            36 min · 14.7 km
          </span>
        </div>
        <div className="relative h-28 rounded-xl bg-surface-muted border border-border overflow-hidden flex items-center justify-between px-5">
          {/* Stylized SVG road curve */}
          <svg
            viewBox="0 0 360 90"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <path
              d="M 28 65 C 95 62, 130 22, 195 32 C 250 40, 290 25, 332 28"
              fill="none"
              stroke="var(--border)"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <motion.path
              d="M 28 65 C 95 62, 130 22, 195 32 C 250 40, 290 25, 332 28"
              fill="none"
              stroke="var(--primary)"
              strokeWidth="4"
              strokeLinecap="round"
              initial={{ pathLength: 0.15 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9, ease: EDITORIAL_EASE }}
            />
          </svg>
          <div className="relative z-10 w-7 h-7 rounded-full bg-brand text-brand-fg text-xs font-bold flex items-center justify-center shadow-sm">
            A
          </div>
          <div className="relative z-10 px-3 py-1 rounded-full bg-surface border border-border text-[11px] font-mono font-semibold text-ink shadow-xs">
            {locale === 'fr' ? 'Suivi live OSM' : 'OSM Live Track'}
          </div>
          <div className="relative z-10 w-7 h-7 rounded-full bg-highlight text-highlight-fg text-xs font-bold flex items-center justify-center shadow-sm">
            B
          </div>
        </div>
      </div>
    );
  }

  if (entryId === 'offers' || entryId === 'favorites') {
    return (
      <div className="rounded-2xl border border-border bg-bg p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-mono text-ink-soft tabular-nums">
          <span className="text-brand font-semibold">
            {locale === 'fr' ? 'Demain · 07:45' : 'Tomorrow · 07:45'}
          </span>
          <span>3 {locale === 'fr' ? 'places' : 'seats'} · 36 min</span>
        </div>
        <p className="font-display text-lg font-semibold text-ink">
          Métro Longueuil → Pavillon Roger-Gaudry
        </p>
        <div className="flex items-center justify-between pt-1 text-xs text-ink-soft">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <Car className="w-3.5 h-3.5 text-brand" />
            Thomas · ★ 4.9 · Mazda 3
          </span>
          <span className="font-semibold text-brand">
            {locale === 'fr' ? 'Voir la fiche →' : 'Open details →'}
          </span>
        </div>
      </div>
    );
  }

  if (entryId === 'publish') {
    const steps =
      locale === 'fr'
        ? ['Itinéraire', 'Horaire', 'Véhicule', 'Aperçu']
        : ['Route', 'Schedule', 'Vehicle', 'Preview'];
    return (
      <div className="rounded-2xl border border-border bg-bg p-4 space-y-3">
        <div className="grid grid-cols-4 gap-2">
          {steps.map((s, idx) => (
            <div key={s} className="space-y-1.5">
              <div
                className={`h-1.5 rounded-full ${
                  idx <= 1 ? 'bg-brand' : 'bg-border'
                }`}
              />
              <p className="text-[11px] font-medium text-ink-soft truncate">
                {idx + 1}. {s}
              </p>
            </div>
          ))}
        </div>
        <div className="p-3 rounded-xl bg-surface border border-border flex items-center justify-between text-xs">
          <span className="font-medium text-ink">
            {locale === 'fr'
              ? 'Aperçu en direct avant mise en ligne'
              : 'Live listing preview before posting'}
          </span>
          <Sparkles className="w-4 h-4 text-highlight shrink-0" />
        </div>
      </div>
    );
  }

  if (entryId === 'messages') {
    return (
      <div className="rounded-2xl border border-border bg-bg p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-ink-soft">
          <span className="font-semibold text-ink">Camille · UQAM</span>
          <span className="font-mono tabular-nums text-brand">~28 min</span>
        </div>
        <div className="p-2.5 rounded-xl bg-surface border border-border text-xs text-ink max-w-[85%]">
          {locale === 'fr'
            ? 'Salut ! Je peux te prendre devant le métro Berri-UQAM à 8h05.'
            : 'Hi! I can pick you up outside Berri-UQAM metro at 8:05.'}
        </div>
        <div className="p-2.5 rounded-xl bg-brand text-brand-fg text-xs max-w-[78%] ml-auto">
          {locale === 'fr'
            ? 'Parfait, merci beaucoup ! J’y serai.'
            : 'Awesome, thank you! I will be there.'}
        </div>
      </div>
    );
  }

  if (entryId === 'mobile-app') {
    return (
      <div className="rounded-2xl border border-border bg-bg p-4 flex items-center justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-brand">iOS & Android PWA</p>
          <p className="font-display text-base font-semibold text-ink">
            {locale === 'fr'
              ? 'Installable en 10 secondes'
              : 'Installable in 10 seconds'}
          </p>
          <p className="text-xs text-ink-soft">
            {locale === 'fr'
              ? 'Accès hors ligne + plein écran'
              : 'Offline cache + full-screen mode'}
          </p>
        </div>
        <div className="w-16 h-24 rounded-2xl border-2 border-ink/20 bg-surface p-2 flex flex-col justify-between shrink-0 shadow-xs">
          <div className="h-1.5 w-6 mx-auto rounded-full bg-border" />
          <div className="space-y-1">
            <div className="h-2 w-full rounded bg-brand/25" />
            <div className="h-2 w-3/4 rounded bg-highlight/40" />
          </div>
          <div className="h-4 rounded-md bg-brand" />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-bg p-4 flex items-center justify-between gap-4">
      <div className="space-y-1">
        <p className="text-xs font-semibold text-brand">
          {locale === 'fr' ? 'Parcours guidé étudiant' : 'Guided Student Flow'}
        </p>
        <p className="font-display text-base font-semibold text-ink">
          {locale === 'fr'
            ? 'Google · Apple · Courriel scolaire ou personnel'
            : 'Google · Apple · School or personal email'}
        </p>
        <p className="text-xs text-ink-soft">
          {locale === 'fr'
            ? 'Adaptatif selon votre rôle conducteur ou passager'
            : 'Adapts automatically to your driver or passenger role'}
        </p>
      </div>
      <ShieldCheck className="w-9 h-9 text-brand shrink-0" />
    </div>
  );
}
