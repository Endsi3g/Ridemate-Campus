'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  Building2,
  Car,
  CheckCircle2,
  Compass,
  Download,
  Mail,
  Map as MapIcon,
  MapPin,
  Maximize2,
  MessageSquare,
  Navigation,
  Route,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import heroCampusImg from '../src/assets/images/campus_commute_hero_1795798770378.jpg';
import { localizeSchoolName, type Locale } from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';
import { fetchRealRoadRoute } from '../lib/route-client';
import { EDITORIAL_EASE } from '../lib/motion-presets';
import type {
  DriverReview,
  PlannedRouteSummary,
  PublicAuthor,
  RideOffer,
  SchoolItem,
  ThemeMode,
} from './types';
import {
  AppleLogo,
  ChromeLogo,
  GoogleLogo,
  GoogleMapsLogo,
  OpenStreetMapLogo,
  SafariLogo,
} from './BrandLogos';
import { TripPlannerMap } from './MapsWorkspace';
import { Tooltip } from './Tooltip';

const QUICK_CORRIDORS = [
  {
    labelFr: 'Longueuil → UdeM',
    labelEn: 'Longueuil → UdeM',
    origin: 'Métro Longueuil–Université-de-Sherbrooke',
    dest: 'Pavillon Roger-Gaudry — Université de Montréal',
    oLat: 45.5252,
    oLng: -73.5219,
    dLat: 45.5017,
    dLng: -73.6157,
  },
  {
    labelFr: 'Laval → Polytechnique',
    labelEn: 'Laval → Polytechnique',
    origin: 'Station Montmorency — Laval',
    dest: 'Pavillon Principal — Polytechnique Montréal',
    oLat: 45.5586,
    oLng: -73.7219,
    dLat: 45.5048,
    dLng: -73.6132,
  },
  {
    labelFr: 'Brossard → HEC',
    labelEn: 'Brossard → HEC',
    origin: 'Station REM Brossard — Quartier DIX30',
    dest: 'Édifice Côte-Sainte-Catherine — HEC Montréal',
    oLat: 45.4426,
    oLng: -73.4404,
    dLat: 45.5032,
    dLng: -73.6203,
  },
];

export function AuthPanel({
  locale,
  theme = 'light',
  t,
  schools,
  offers = [],
  customReviews = [],
  authLoading,
  authError,
  onOpenAuthModal,
  onPilotSignIn,
  onBrowseGuest,
  onOpenPlanner,
  onSelectOffer,
  onViewDriver,
  onOpenPwaModal,
}: {
  locale: Locale;
  theme?: ThemeMode;
  t: Translations;
  schools: SchoolItem[];
  offers?: RideOffer[];
  customReviews?: DriverReview[];
  authLoading: boolean;
  authError: string | null;
  onOpenAuthModal: (mode: 'signin' | 'signup') => void;
  onPilotSignIn: () => Promise<void>;
  onBrowseGuest: () => void;
  onOpenPlanner: (origin?: string, destination?: string) => void;
  onSelectOffer?: (offer: RideOffer) => void;
  onViewDriver?: (author: PublicAuthor) => void;
  onOpenPwaModal: () => void;
}) {
  // Embedded Interactive Map Planner State
  const [quickOrigin, setQuickOrigin] = useState(
    'Métro Longueuil–Université-de-Sherbrooke'
  );
  const [quickDest, setQuickDest] = useState(
    'Pavillon Roger-Gaudry — Université de Montréal'
  );
  const [embeddedRoute, setEmbeddedRoute] =
    useState<PlannedRouteSummary | null>(null);
  const [embeddedLoading, setEmbeddedLoading] = useState(false);

  const runEmbeddedPlan = async (params?: {
    originLabel: string;
    destinationLabel: string;
    originLat?: number | null;
    originLng?: number | null;
    destinationLat?: number | null;
    destinationLng?: number | null;
  }) => {
    const oLabel = (params?.originLabel ?? quickOrigin).trim();
    const dLabel = (params?.destinationLabel ?? quickDest).trim();
    if (!oLabel || !dLabel) return;
    setEmbeddedLoading(true);
    try {
      const route = await fetchRealRoadRoute({
        originLabel: oLabel,
        destinationLabel: dLabel,
        originLat: params?.originLat ?? null,
        originLng: params?.originLng ?? null,
        destinationLat: params?.destinationLat ?? null,
        destinationLng: params?.destinationLng ?? null,
      });
      if (route) setEmbeddedRoute(route);
    } finally {
      setEmbeddedLoading(false);
    }
  };

  // Load initial real OpenStreetMap street route directly on landing page mount
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void runEmbeddedPlan({
        originLabel: 'Métro Longueuil–Université-de-Sherbrooke',
        destinationLabel: 'Pavillon Roger-Gaudry — Université de Montréal',
        originLat: 45.5252,
        originLng: -73.5219,
        destinationLat: 45.5017,
        destinationLng: -73.6157,
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Student Campus Alerts Signup
  const [leadEmail, setLeadEmail] = useState('');
  const [leadName, setLeadName] = useState('');
  const [leadSchool, setLeadSchool] = useState(
    schools[0]?.name ?? 'Université de Montréal'
  );
  const [leadRole, setLeadRole] = useState<'driver' | 'passenger' | 'both'>(
    'both'
  );
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadConfirmed, setLeadConfirmed] = useState(false);

  const handleAlertsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);
    setLeadSubmitting(true);
    try {
      const res = await fetch('/api/nurturing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: leadEmail,
          firstName: leadName,
          schoolName: leadSchool,
          commuteRole: leadRole,
          locale,
        }),
      });
      if (!res.ok) {
        setLeadError(
          locale === 'fr'
            ? 'Veuillez entrer une adresse courriel valide.'
            : 'Please enter a valid email address.'
        );
        return;
      }
      setLeadConfirmed(true);
      setLeadEmail('');
    } catch {
      setLeadError(t.common.errorGeneric);
    } finally {
      setLeadSubmitting(false);
    }
  };

  return (
    <div className="space-y-16 sm:space-y-24 pb-16">
      {/* SECTION 1: Editorial Hero with Campus Photography */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-14 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Hero Copy & Focused Actions */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EDITORIAL_EASE }}
            className="lg:col-span-6 flex flex-col justify-center space-y-6"
          >
            <p className="text-xs font-semibold tracking-wider uppercase text-brand">
              {t.hero.kicker} ·{' '}
              <span className="text-ink-soft">
                {locale === 'fr'
                  ? 'Universités, Cégeps & Centres de formation'
                  : 'Universities, Colleges & Training Centers'}
              </span>
            </p>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold text-ink tracking-tight leading-[1.06]">
              {t.hero.title}
            </h1>

            <p className="text-base sm:text-[17px] text-ink-soft leading-relaxed max-w-xl">
              {locale === 'fr'
                ? 'Trouvez ou proposez un trajet entre étudiants de Montréal et du Québec en quelques secondes. Connexion simple avec Google, Apple ou votre courriel — 100 % gratuit, sans commission.'
                : 'Find or share rides with students across Montreal and Quebec in seconds. Sign in effortlessly with Google, Apple, or any email — 100% free with zero booking fees.'}
            </p>

            {/* Primary CTA + Quiet Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Tooltip
                content={
                  locale === 'fr'
                    ? 'Créer votre compte étudiant et suivre le parcours guidé complet'
                    : 'Create your student account and start the adaptive onboarding flow'
                }
                align="start"
              >
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onOpenAuthModal('signup')}
                  className="min-h-[48px] px-6 py-3 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shadow-xs"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {locale === 'fr'
                      ? 'S’inscrire gratuitement'
                      : 'Sign up free'}
                  </span>
                </motion.button>
              </Tooltip>

              <Tooltip
                content={
                  locale === 'fr'
                    ? 'Accès instantané avec le compte étudiant de démonstration (Alex · UdeM)'
                    : 'Instant access with the demo student account (Alex · UdeM)'
                }
              >
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={authLoading}
                  onClick={() => void onPilotSignIn()}
                  className="min-h-[48px] px-5 py-3 text-sm font-semibold text-ink bg-surface border border-border hover:border-brand hover:text-brand rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4 text-brand" />
                  <span>
                    {authLoading ? t.common.loading : t.hero.pilotCta}
                  </span>
                </motion.button>
              </Tooltip>
            </div>

            <div>
              <motion.button
                type="button"
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.98 }}
                onClick={onBrowseGuest}
                className="min-h-[40px] text-sm font-semibold text-ink-soft hover:text-brand inline-flex items-center gap-1.5 transition-colors"
              >
                <Compass className="w-4 h-4 text-brand" />
                <span>{t.hero.browseGuestCta}</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>

            {authError && (
              <p
                role="alert"
                className="text-xs font-medium text-danger bg-danger/10 border border-danger/30 rounded-lg px-3.5 py-2.5"
              >
                {authError}
              </p>
            )}

            {/* Official Verified Brand Marks */}
            <div className="pt-4 border-t border-border flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ink-soft">
              <span className="inline-flex items-center gap-2 font-medium text-ink">
                <GoogleLogo className="w-4 h-4 shrink-0" />
                <span>Google</span>
              </span>
              <span className="inline-flex items-center gap-2 font-medium text-ink">
                <AppleLogo className="w-4 h-4 shrink-0" />
                <span>Apple</span>
              </span>
              <span className="inline-flex items-center gap-2 font-medium text-ink">
                <GoogleMapsLogo className="w-4 h-4 shrink-0" />
                <span>Google Maps</span>
              </span>
              <span className="inline-flex items-center gap-2 font-medium text-ink">
                <OpenStreetMapLogo className="w-4 h-4 shrink-0" />
                <span>OpenStreetMap</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-success">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {locale === 'fr' ? 'Loi 25 Québec' : 'Quebec Law 25'}
                </span>
              </span>
            </div>
          </motion.div>

          {/* Right Hero: High-Fidelity Campus Commute Photograph */}
          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
            className="lg:col-span-6"
          >
            <div className="relative h-full min-h-[320px] sm:min-h-[400px] rounded-2xl overflow-hidden border border-border bg-surface-muted shadow-xs">
              <Image
                src={heroCampusImg}
                alt={
                  locale === 'fr'
                    ? 'Deux étudiants arrivant ensemble sur un campus universitaire québécois en covoiturage'
                    : 'Two students arriving together at a Quebec university campus drop-off carpool zone'
                }
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                referrerPolicy="no-referrer"
                className="object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#121417]/90 via-[#121417]/50 to-transparent p-5 sm:p-6">
                <p className="font-display text-base font-semibold text-[#FAF7F2]">
                  {locale === 'fr'
                    ? 'Zone dépose-minute campus · Grand Montréal & Québec'
                    : 'Campus Carpool Drop-Off · Greater Montreal & Quebec'}
                </p>
                <p className="text-xs text-[#E4E0D8] mt-1">
                  {locale === 'fr'
                    ? 'Partage de frais transparent entre étudiants · 0 $ de frais de service'
                    : 'Transparent student fuel sharing · $0 platform booking fees'}
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Directly Embedded Live Interactive Map Planner right on the Landing Page */}
        <div className="bg-surface border border-border rounded-2xl p-5 sm:p-7 space-y-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <GoogleMapsLogo className="w-4 h-5 shrink-0" />
              <div>
                <h2 className="font-display text-lg sm:text-xl font-semibold text-ink">
                  {locale === 'fr'
                    ? 'Planifier maintenant sur la carte interactive'
                    : 'Plan your trip now on the interactive map'}
                </h2>
                <p className="text-xs text-ink-soft">
                  {locale === 'fr'
                    ? 'Itinéraires réels OpenStreetMap, suivi en temps réel et conducteurs disponibles sur votre corridor'
                    : 'Real OpenStreetMap street routing, live tracking, and matching student drivers along your corridor'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenAuthModal('signup')}
                className="text-xs font-semibold text-brand hover:underline whitespace-nowrap"
              >
                {locale === 'fr'
                  ? 'École manquante ? Vérifier sur Google →'
                  : 'School missing? Verify via Google →'}
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => onOpenPlanner(quickOrigin, quickDest)}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-ink bg-surface-muted hover:border-brand border border-border rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Maximize2 className="w-3.5 h-3.5 text-brand" />
                <span>
                  {locale === 'fr'
                    ? 'Ouvrir en plein écran'
                    : 'Full-screen planner'}
                </span>
              </motion.button>
            </div>
          </div>

          {/* Corridor Inputs + Quick Campus Corridor Buttons */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runEmbeddedPlan();
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label
                  htmlFor="hero-quick-origin"
                  className="block text-xs font-medium text-ink-soft mb-1.5"
                >
                  {locale === 'fr'
                    ? 'Point de départ (A)'
                    : 'Departure point (A)'}
                </label>
                <input
                  id="hero-quick-origin"
                  type="text"
                  value={quickOrigin}
                  onChange={(e) => setQuickOrigin(e.target.value)}
                  placeholder="Métro Longueuil, Laval, Brossard…"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink placeholder:text-ink-soft/70 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition-colors"
                />
              </div>

              <div className="md:col-span-5">
                <label
                  htmlFor="hero-quick-dest"
                  className="block text-xs font-medium text-ink-soft mb-1.5"
                >
                  {locale === 'fr'
                    ? 'Campus de destination (B)'
                    : 'Destination campus (B)'}
                </label>
                <input
                  id="hero-quick-dest"
                  type="text"
                  value={quickDest}
                  onChange={(e) => setQuickDest(e.target.value)}
                  placeholder="UdeM, Polytechnique, HEC, Cégep…"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink placeholder:text-ink-soft/70 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition-colors"
                />
              </div>

              <div className="md:col-span-3">
                <Tooltip
                  className="w-full flex"
                  content={
                    locale === 'fr'
                      ? 'Calcule le vrai tracé routier OpenStreetMap directement sur la carte ci-dessous'
                      : 'Calculates the real OpenStreetMap street route directly on the live map below'
                  }
                >
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.98 }}
                    disabled={embeddedLoading}
                    className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Route className="w-4 h-4 shrink-0" />
                    <span>
                      {embeddedLoading
                        ? locale === 'fr'
                          ? 'Calcul…'
                          : 'Routing…'
                        : locale === 'fr'
                          ? 'Tracer l’itinéraire'
                          : 'Plot road route'}
                    </span>
                  </motion.button>
                </Tooltip>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-soft">
                {locale === 'fr'
                  ? 'Corridors populaires :'
                  : 'Popular corridors:'}
              </span>
              {QUICK_CORRIDORS.map((c) => (
                <motion.button
                  key={c.origin}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    setQuickOrigin(c.origin);
                    setQuickDest(c.dest);
                    void runEmbeddedPlan({
                      originLabel: c.origin,
                      destinationLabel: c.dest,
                      originLat: c.oLat,
                      originLng: c.oLng,
                      destinationLat: c.dLat,
                      destinationLng: c.dLng,
                    });
                  }}
                  className="text-xs font-medium px-3 py-1.5 rounded-lg border border-border bg-surface-muted/70 hover:border-brand hover:text-brand text-ink transition-colors"
                >
                  {locale === 'fr' ? c.labelFr : c.labelEn}
                </motion.button>
              ))}
            </div>
          </form>

          {/* Directly Embedded Live Interactive OpenStreetMap / mapcn Map */}
          <TripPlannerMap
            route={embeddedRoute}
            matchingOffers={offers}
            locale={locale}
            theme={theme}
            loading={embeddedLoading}
            heightClass="h-[400px] sm:h-[460px]"
            customReviews={customReviews}
            onSelectOffer={(offer) => {
              if (onSelectOffer) onSelectOffer(offer);
              else onBrowseGuest();
            }}
            onViewDriver={onViewDriver}
          />
        </div>
      </section>

      {/* SECTION 2: How It Works (3 Numbered Editorial Steps) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="border-t border-border pt-12 space-y-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">
              {locale === 'fr' ? 'Simple de A à B' : 'Simple from A to B'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight mt-1.5">
              {locale === 'fr'
                ? 'Comment fonctionne RideMate Campus'
                : 'How RideMate Campus works'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                num: '01',
                icon: Building2,
                title:
                  locale === 'fr'
                    ? 'Choisissez ou ajoutez votre école'
                    : 'Pick or register your school',
                body:
                  locale === 'fr'
                    ? 'Connectez-vous via Google, Apple ou courriel. Si votre cégep ou centre de formation n’est pas encore listé, vérifiez-le en direct sur Google pour toute votre cohorte.'
                    : 'Sign in via Google, Apple, or any email. If your college or training center isn’t listed yet, verify it live on Google so classmates find it automatically.',
              },
              {
                num: '02',
                icon: Car,
                title:
                  locale === 'fr'
                    ? 'Visualisez l’itinéraire et le véhicule'
                    : 'Preview the route & vehicle upfront',
                body:
                  locale === 'fr'
                    ? 'Comparez les itinéraires réels sur la carte interactive, vérifiez le modèle de voiture et cliquez directement sur l’offre qui convient à votre horaire.'
                    : 'Compare real road routes on the interactive map, inspect the vehicle model, and click any ride card to view full details.',
              },
              {
                num: '03',
                icon: MessageSquare,
                title:
                  locale === 'fr'
                    ? 'Entendez-vous directement par message'
                    : 'Coordinate directly in-app',
                body:
                  locale === 'fr'
                    ? 'Un flux de réservation guidé lance la conversation sans exposer votre numéro ni votre courriel. Partage de frais transparent, sans commission.'
                    : 'A guided booking flow starts the chat without exposing your email or phone number. Transparent cost sharing with zero platform fees.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.num}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.2 }}
                  className="bg-surface border border-border rounded-2xl p-6 space-y-3 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-highlight">
                      {item.num}
                    </span>
                    <Icon className="w-5 h-5 text-brand" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="text-sm text-ink-soft leading-relaxed">
                    {item.body}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 3: Contextual Student Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand">
            {locale === 'fr' ? 'Communauté pilote' : 'Pilot community'}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight mt-1.5">
            {locale === 'fr'
              ? 'Adopté par les étudiants du Grand Montréal'
              : 'Adopted by students across Greater Montreal'}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              quote:
                locale === 'fr'
                  ? '« Je pars de Longueuil à 7 h 45 vers l’UdeM. En 10 minutes, deux étudiants de ma faculté m’ont écrit — on partage l’essence sans aucun frais de plateforme. »'
                  : '“I drive from Longueuil at 7:45 AM to UdeM. Within 10 minutes two classmates messaged me — we split gas with zero platform fees.”',
              name: 'Camille B.',
              meta: 'Université de Montréal · Honda Civic 2022',
            },
            {
              quote:
                locale === 'fr'
                  ? '« Mon centre de formation n’était pas dans la liste au début : je l’ai confirmé sur Google en un clic et quatre élèves de ma classe s’y sont inscrits la même semaine. »'
                  : '“My trade school wasn’t listed at first: I verified it on Google in one click and four classmates joined the exact same week.”',
              name: 'Malik T.',
              meta: 'Polytechnique / CFP Montréal · Mazda 3',
            },
            {
              quote:
                locale === 'fr'
                  ? '« Voir la vraie carte, le modèle d’auto et pouvoir installer l’app sur mon iPhone rend les matins d’hiver tellement plus simples. »'
                  : '“Seeing the live map, vehicle model, and installing the app straight onto my iPhone makes winter morning commutes effortless.”',
              name: 'Sofia R.',
              meta: 'HEC Montréal · Passagère régulière',
            },
          ].map((item) => (
            <motion.blockquote
              key={item.name}
              whileHover={{ y: -2 }}
              transition={{ duration: 0.2 }}
              className="bg-surface border border-border rounded-2xl p-6 flex flex-col justify-between gap-4 shadow-xs"
            >
              <p className="text-sm text-ink leading-relaxed">{item.quote}</p>
              <footer className="border-t border-border pt-3">
                <p className="text-sm font-semibold text-ink">{item.name}</p>
                <p className="text-xs text-ink-soft">{item.meta}</p>
              </footer>
            </motion.blockquote>
          ))}
        </div>
      </section>

      {/* SECTION 4: Editorial Mobile App Download Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="bg-[#121417] text-[#F4F1EA] rounded-3xl overflow-hidden border border-[#2A3036]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 p-7 sm:p-10 lg:p-12 items-center">
            {/* Left Copy + Download Controls */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F0A062]">
                <Smartphone className="w-4 h-4" />
                <span>
                  {locale === 'fr'
                    ? 'Application mobile RideMate Campus'
                    : 'RideMate Campus Mobile App'}
                </span>
              </div>

              <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight leading-[1.12] text-[#F4F1EA]">
                {locale === 'fr'
                  ? 'Votre covoiturage campus, aussi fluide que sur mobile natif.'
                  : 'Your campus carpool, as seamless as a native mobile app.'}
              </h2>

              <p className="text-sm sm:text-base text-[#A6AFB8] leading-relaxed max-w-xl">
                {locale === 'fr'
                  ? 'Installez RideMate sur votre écran d’accueil iOS ou Android en un geste. Consultez la carte en plein écran, suivez vos trajets favoris et discutez avec votre conducteur sans passer par le navigateur.'
                  : 'Install RideMate straight onto your iOS or Android home screen in one tap. Open the full-screen map, check bookmarked rides, and message your driver without browser chrome.'}
              </p>

              {/* 3 Concise Mobile Highlights */}
              <ul className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 text-xs text-[#A6AFB8]">
                <li className="flex items-start gap-2.5">
                  <Navigation className="w-4 h-4 text-[#FF7A2F] shrink-0 mt-0.5" />
                  <span>
                    {locale === 'fr'
                      ? 'Carte routière plein écran avec itinéraires A → B'
                      : 'Full-screen live street map with A → B routes'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <MessageSquare className="w-4 h-4 text-[#FF7A2F] shrink-0 mt-0.5" />
                  <span>
                    {locale === 'fr'
                      ? 'Messagerie privée instantanée entre étudiants'
                      : 'Instant private messaging between classmates'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Download className="w-4 h-4 text-[#FF7A2F] shrink-0 mt-0.5" />
                  <span>
                    {locale === 'fr'
                      ? 'Installation directe par code QR · 0 Mo superflu'
                      : 'Direct QR code install · Lightweight & offline-ready'}
                  </span>
                </li>
              </ul>

              {/* Platform Badges + Primary Action */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={onOpenPwaModal}
                  className="min-h-[48px] px-6 py-3 text-sm font-semibold text-[#121417] bg-[#FF7A2F] hover:bg-[#FF9252] rounded-xl inline-flex items-center gap-2.5 transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {locale === 'fr'
                      ? 'Télécharger l’application mobile'
                      : 'Download Mobile App'}
                  </span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onOpenPlanner()}
                  className="min-h-[48px] px-5 py-3 text-sm font-semibold text-[#F4F1EA] bg-white/8 hover:bg-white/14 border border-[#2A3036] rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <MapIcon className="w-4 h-4 text-[#FFA35C]" />
                  <span>
                    {locale === 'fr'
                      ? 'Tester la carte maintenant'
                      : 'Try the live map'}
                  </span>
                </motion.button>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#A6AFB8] pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <AppleLogo className="w-3.5 h-3.5 text-[#F4F1EA]" />
                  <SafariLogo className="w-3.5 h-3.5" />
                  <span>iOS Safari</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <ChromeLogo className="w-3.5 h-3.5" />
                  <span>Android Chrome</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {locale === 'fr'
                    ? 'Gratuit · Code QR inclus'
                    : 'Free · Instant QR handoff'}
                </span>
              </div>
            </div>

            {/* Right Column: Editorial Cream & Signature Orange Phone Frame */}
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div className="w-full max-w-[300px] rounded-[2rem] bg-[#1B1F24] p-3 border border-[#2A3036] shadow-2xl">
                <div className="rounded-[1.5rem] overflow-hidden bg-[#FAF7F2] text-[#1A1D21]">
                  {/* Phone Status + Top Mini Map Preview */}
                  <div className="relative bg-[#F2EEE6] px-4 pt-4 pb-5 space-y-3">
                    <div className="flex items-center justify-between text-[10px] font-mono font-semibold text-[#5B6470]">
                      <span>07:45</span>
                      <span className="w-14 h-3.5 rounded-full bg-[#1A1D21]/90" />
                      <span>5G</span>
                    </div>

                    {/* Stylized Street Grid Route Visual */}
                    <div className="relative h-28 rounded-xl bg-[#EAE4D9] border border-[#E4E0D8] overflow-hidden p-3 flex flex-col justify-between">
                      <div className="flex items-center justify-between text-[10px] font-semibold">
                        <span className="inline-flex items-center gap-1 bg-white/95 px-2 py-0.5 rounded-md text-[#1A1D21] shadow-xs">
                          <MapPin className="w-3 h-3 text-[#C2410C]" />
                          Métro Longueuil
                        </span>
                        <span className="font-mono text-[#C2410C] bg-white/95 px-2 py-0.5 rounded-md shadow-xs">
                          36 min
                        </span>
                      </div>

                      <div className="flex items-center gap-2 my-auto">
                        <span className="size-2.5 rounded-full bg-[#C2410C] ring-2 ring-white shrink-0" />
                        <span className="h-1 flex-1 rounded-full bg-[#C2410C]" />
                        <span className="size-6 rounded-full bg-[#1A1D21] text-white grid place-items-center shadow-sm shrink-0">
                          <Car className="w-3 h-3" />
                        </span>
                        <span className="h-1 w-10 rounded-full bg-[#EA580C]/50" />
                        <span className="size-2.5 rounded-full bg-[#1A1D21] ring-2 ring-white shrink-0" />
                      </div>

                      <div className="flex justify-end">
                        <span className="inline-flex items-center gap-1 bg-[#1A1D21] text-white px-2 py-0.5 rounded-md text-[10px] font-semibold">
                          UdeM · Roger-Gaudry
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Ride Sheet */}
                  <div className="bg-white px-4 py-4 space-y-3 border-t border-[#E4E0D8]">
                    <div className="w-9 h-1 rounded-full bg-[#E4E0D8] mx-auto -mt-1" />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="size-9 rounded-full bg-[#C2410C] text-white text-xs font-bold grid place-items-center shrink-0">
                          CA
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#1A1D21] flex items-center gap-1">
                            <span>Camille</span>
                            <CheckCircle2 className="w-3 h-3 text-[#1F7A4D] shrink-0" />
                          </p>
                          <p className="text-[11px] text-[#5B6470] truncate">
                            Honda Civic 2022 · 3 places
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-[#C2410C] shrink-0">
                        07:45
                      </span>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={onOpenPwaModal}
                      className="w-full min-h-[38px] rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition-colors"
                    >
                      {locale === 'fr'
                        ? 'Installer sur mon téléphone'
                        : 'Install on my phone'}
                    </motion.button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: Clean Student Campus Route Alerts */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="bg-surface border border-border rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="max-w-3xl space-y-2 mb-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand inline-flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" />
              <span>
                {locale === 'fr'
                  ? 'Alertes trajets campus'
                  : 'Campus ride alerts'}
              </span>
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink tracking-tight">
              {locale === 'fr'
                ? 'Recevez les nouveaux départs près de votre école'
                : 'Get notified when new rides open for your school'}
            </h2>
            <p className="text-sm text-ink-soft leading-relaxed">
              {locale === 'fr'
                ? 'Indiquez votre établissement et votre courriel pour être averti dès qu’un étudiant publie un trajet sur votre corridor.'
                : 'Leave your school and email to get a quick alert whenever a classmate posts a ride along your commute corridor.'}
            </p>
          </div>

          {leadConfirmed ? (
            <div
              role="status"
              className="p-4 rounded-xl bg-success/10 border border-success/30 text-success text-sm flex items-center justify-between gap-3"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {locale === 'fr'
                    ? `Alertes activées pour ${leadSchool}. Vous recevrez les nouveaux trajets compatibles.`
                    : `Alerts activated for ${leadSchool}. You’ll be notified as matching rides are posted.`}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setLeadConfirmed(false)}
                className="text-xs font-semibold underline shrink-0"
              >
                {locale === 'fr' ? 'Modifier' : 'Edit'}
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleAlertsSubmit}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-2">
                <label
                  htmlFor="alert-firstname"
                  className="block text-xs font-medium text-ink-soft mb-1"
                >
                  {t.auth.firstNameLabel}
                </label>
                <input
                  id="alert-firstname"
                  type="text"
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder={t.auth.firstNamePlaceholder}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-border bg-bg text-ink placeholder:text-ink-soft/70 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="alert-school"
                  className="block text-xs font-medium text-ink-soft mb-1"
                >
                  {locale === 'fr' ? 'École ou centre' : 'School or center'}
                </label>
                <input
                  id="alert-school"
                  type="text"
                  list="ridemate-schools-datalist"
                  value={leadSchool}
                  onChange={(e) => setLeadSchool(e.target.value)}
                  placeholder="Ex. UdeM, Cégep Ahuntsic…"
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-border bg-bg text-ink placeholder:text-ink-soft/70 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                />
                <datalist id="ridemate-schools-datalist">
                  {schools.map((s) => (
                    <option key={s.id} value={localizeSchoolName(s.name, locale)} />
                  ))}
                </datalist>
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="alert-role"
                  className="block text-xs font-medium text-ink-soft mb-1"
                >
                  {locale === 'fr' ? 'Rôle' : 'Role'}
                </label>
                <select
                  id="alert-role"
                  value={leadRole}
                  onChange={(e) =>
                    setLeadRole(
                      e.target.value as 'driver' | 'passenger' | 'both'
                    )
                  }
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                >
                  <option value="both">
                    {locale === 'fr' ? 'Les deux' : 'Both'}
                  </option>
                  <option value="passenger">
                    {locale === 'fr' ? 'Passager' : 'Passenger'}
                  </option>
                  <option value="driver">
                    {locale === 'fr' ? 'Conducteur' : 'Driver'}
                  </option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="alert-email"
                  className="block text-xs font-medium text-ink-soft mb-1"
                >
                  {locale === 'fr' ? 'Courriel' : 'Email'}
                </label>
                <input
                  id="alert-email"
                  type="email"
                  required
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="prenom@umontreal.ca"
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-border bg-bg text-ink placeholder:text-ink-soft/70 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                />
              </div>

              <div className="md:col-span-2">
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.98 }}
                  disabled={leadSubmitting}
                  className="w-full min-h-[44px] px-4 py-2 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>
                    {leadSubmitting
                      ? '…'
                      : locale === 'fr'
                        ? 'M’avertir'
                        : 'Notify me'}
                  </span>
                </motion.button>
              </div>

              {leadError && (
                <p
                  role="alert"
                  className="md:col-span-12 text-xs font-medium text-danger"
                >
                  {leadError}
                </p>
              )}
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
