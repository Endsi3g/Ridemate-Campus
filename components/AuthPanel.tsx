'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Car,
  Clock,
  Compass,
  Map as MapIcon,
  MapPin,
  Navigation,
  Route,
  Users,
} from 'lucide-react';
import type { PlannedRouteSummary, PublicAuthor } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { MicrosoftTeamsLogo } from '@/components/BrandLogos';
import {
  CampusOffersMap,
  RouteStudioMap,
} from '@/components/MapsWorkspace';
import { CssdaPlaceCombobox } from '@/components/CssdaPlaceCombobox';
import { Tooltip } from '@/components/Tooltip';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  TestimonialGrid,
  TrustedByPill,
} from '@/components/ui/testimonial';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  MinimalCard,
  MinimalCardDescription,
  MinimalCardImage,
  MinimalCardTitle,
} from '@/components/ui/minimal-card';
import { RollingNumber } from '@/components/ui/rolling-number';
import { formatRideTime24 } from '@/lib/i18n';
import { findMatchingSpotCoords, getSchoolSlug } from '@/lib/ridemate-rules';

const QUICK_CSSDA_DESTINATIONS = [
  {
    id: 'cfp-riverains',
    short: 'CFP des Riverains',
    query: 'Centre de formation professionnelle des Riverains (CFPR)',
    city: 'Repentigny',
  },
  {
    id: 'es-felix-leclerc',
    short: 'É.S. Félix-Leclerc',
    query: 'École secondaire Félix-Leclerc',
    city: 'Repentigny',
  },
  {
    id: 'cfp-moulins-tb',
    short: 'CFP des Moulins (Terrebonne)',
    query: 'Centre de formation professionnelle des Moulins — Terrebonne',
    city: 'Terrebonne',
  },
  {
    id: 'cfp-moulins-ma',
    short: 'CFP des Moulins (Mascouche)',
    query: 'Centre de formation professionnelle des Moulins — Édifice des Industries',
    city: 'Mascouche',
  },
  {
    id: 'es-jbm',
    short: 'É.S. Jean-Baptiste-Meilleur',
    query: 'École secondaire Jean-Baptiste-Meilleur',
    city: 'Repentigny',
  },
  {
    id: 'es-armand-corbeil',
    short: 'É.S. Armand-Corbeil',
    query: 'École secondaire Armand-Corbeil',
    city: 'Terrebonne',
  },
  {
    id: 'centre-avenir',
    short: "Centre L'Avenir",
    query: "Centre L'Avenir — Éducation des adultes",
    city: 'Terrebonne',
  },
];

const POPULAR_CSSDA_CORRIDORS = [
  {
    id: 'repentigny-cfpr',
    origin: 'Repentigny — Secteur Le Gardeur',
    destination: 'Centre de formation professionnelle des Riverains (CFPR)',
    originShort: 'Repentigny (Le Gardeur)',
    destinationShort: 'CFP des Riverains',
    sector: 'Repentigny',
    distanceKm: '5.4',
    durationMin: 11,
    campusFilter: 'Riverains',
    matchTokens: ['riverains'],
  },
  {
    id: 'mascouche-moulins',
    origin: 'Mascouche — Centre-ville',
    destination: 'Centre de formation professionnelle des Moulins — Terrebonne',
    originShort: 'Mascouche (Centre)',
    destinationShort: 'CFP des Moulins (TB)',
    sector: 'Mascouche → Terrebonne',
    distanceKm: '8.6',
    durationMin: 14,
    campusFilter: 'Moulins — Terrebonne',
    matchTokens: ['moulins', 'terrebonne'],
  },
  {
    id: 'corbeil-felix',
    origin: 'École secondaire Armand-Corbeil',
    destination: 'École secondaire Félix-Leclerc',
    originShort: 'É.S. Armand-Corbeil',
    destinationShort: 'É.S. Félix-Leclerc',
    sector: 'Terrebonne → Repentigny',
    distanceKm: '21.4',
    durationMin: 25,
    campusFilter: 'Félix-Leclerc',
    matchTokens: ['félix-leclerc', 'armand-corbeil'],
  },
  {
    id: 'terrebonne-industries',
    origin: 'Terrebonne — Boul. des Seigneurs',
    destination: 'Centre de formation professionnelle des Moulins — Édifice des Industries',
    originShort: 'Terrebonne (Des Seigneurs)',
    destinationShort: 'CFP des Moulins (Masc.)',
    sector: 'Terrebonne → Mascouche',
    distanceKm: '9.2',
    durationMin: 15,
    campusFilter: 'Industries',
    matchTokens: ['industries'],
  },
];

const TRUSTED_AVATARS = [
  { alt: 'Camille B.' },
  { alt: 'Marc-Antoine L.' },
  { alt: 'Nadia T.' },
];

/** Pre-computed public CSSDA showcase corridor (zero auth / zero external transit carriers). */
const LANDING_DEMO_ROUTE: PlannedRouteSummary = {
  originLabel: 'Repentigny — Secteur Le Gardeur',
  destinationLabel: 'Centre de formation professionnelle des Riverains (CFPR)',
  origin: { lat: 45.7623, lng: -73.4757 },
  destination: { lat: 45.7517, lng: -73.4437 },
  distanceKm: 5.4,
  durationMinutes: 11,
  encodedPolyline: null,
  coordinates: [
    [-73.4757, 45.7623],
    [-73.4702, 45.7605],
    [-73.4628, 45.7581],
    [-73.4552, 45.7556],
    [-73.4488, 45.7534],
    [-73.4437, 45.7517],
  ],
  source: 'osrm',
};

/**
 * Dual-mode home view:
 * - Unauthenticated visitor: clean minimalist Linear × Vercel public landing page + road preview map (zero private rides/PII).
 * - Authenticated CSSDA member: dense Uber × Linear "Where to?" home hub + live map + popular corridors.
 */
export function AuthPanel() {
  const router = useAppRouter();
  const { t, locale, theme } = useThemeLocale();
  const {
    schools,
    publicOffers,
    offersHydrated,
    myOffers,
    currentUser,
    activeRoleView,
    mockMode,
    signInPilot,
  } = useRideMateStore();
  const { track } = useAnalytics();

  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [originCoords, setOriginCoords] = useState<{
    lat: number | null;
    lng: number | null;
  }>({ lat: null, lng: null });
  const [destCoords, setDestCoords] = useState<{
    lat: number | null;
    lng: number | null;
  }>({ lat: null, lng: null });
  const [mountNowMs] = useState(() => Date.now());
  const [swapSpin, setSwapSpin] = useState(0);
  const [pilotBusy, setPilotBusy] = useState(false);

  // Find imminent driver departure (within 4 hours) for instant Waze-cockpit launch
  const imminentDriverOffer = useMemo(() => {
    if (!currentUser) return null;
    return (
      myOffers
        .filter(
          (o) =>
            o.status !== 'deleted' &&
            o.status !== 'expired' &&
            o.tripPhase !== 'completed' &&
            new Date(o.departureTime).getTime() - mountNowMs <= 4 * 60 * 60_000
        )
        .sort(
          (a, b) =>
            new Date(a.departureTime).getTime() -
            new Date(b.departureTime).getTime()
        )[0] ?? null
    );
  }, [myOffers, currentUser, mountNowMs]);

  const corridorStatsMap = useMemo(() => {
    const map: Record<
      string,
      {
        rideCount: number;
        totalSeats: number;
        nextDepartureTime: string | null;
        drivers: PublicAuthor[];
      }
    > = {};

    for (const corridor of POPULAR_CSSDA_CORRIDORS) {
      const matching = publicOffers
        .filter((o) => {
          if (o.status !== 'open' || o.seats <= 0) return false;
          const haystack = `${o.departure} ${o.destination}`.toLowerCase();
          return corridor.matchTokens.some((tok) => haystack.includes(tok));
        })
        .sort(
          (a, b) =>
            new Date(a.departureTime).getTime() -
            new Date(b.departureTime).getTime()
        );

      const seenDrivers = new Set<number>();
      const drivers: PublicAuthor[] = [];
      let totalSeats = 0;

      for (const offer of matching) {
        totalSeats += offer.seats;
        if (!seenDrivers.has(offer.author.id) && drivers.length < 2) {
          seenDrivers.add(offer.author.id);
          drivers.push(offer.author);
        }
      }

      map[corridor.id] = {
        rideCount: matching.length,
        totalSeats,
        nextDepartureTime: matching[0]
          ? formatRideTime24(matching[0].departureTime, locale)
          : null,
        drivers,
      };
    }

    return map;
  }, [publicOffers, locale]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (origin.trim()) qs.set('from', origin.trim());
    if (destination.trim()) qs.set('to', destination.trim());
    track('search_performed', {
      source: 'home',
      from: origin,
      to: destination,
    });
    router.push(`/trajets${qs.toString() ? `?${qs.toString()}` : ''}`);
  };

  const handleOpenPlanner = () => {
    const qs = new URLSearchParams();
    if (origin.trim()) qs.set('origin', origin.trim());
    if (destination.trim()) qs.set('destination', destination.trim());
    if (originCoords.lat != null && originCoords.lng != null) {
      qs.set('oLat', String(originCoords.lat));
      qs.set('oLng', String(originCoords.lng));
    }
    if (destCoords.lat != null && destCoords.lng != null) {
      qs.set('dLat', String(destCoords.lat));
      qs.set('dLng', String(destCoords.lng));
    }
    router.push(`/planner${qs.toString() ? `?${qs.toString()}` : ''}`);
  };

  const handleSwap = () => {
    setSwapSpin((n) => n + 1);
    setOrigin(destination);
    setDestination(origin);
    setOriginCoords(destCoords);
    setDestCoords(originCoords);
  };

  /* -----------------------------------------------------------------------
   * Branch A: Public Landing Page (!currentUser)
   * ----------------------------------------------------------------------- */
  if (!currentUser) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 2xl:max-w-[1440px] 2xl:px-10">
        {/* Hero Split */}
        <section className="grid grid-cols-1 items-center gap-8 py-10 lg:grid-cols-12 lg:gap-10 lg:py-16 xl:py-20">
          <div className="space-y-5 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink-soft">
              <span
                className="h-1.5 w-1.5 rounded-full bg-brand"
                aria-hidden="true"
              />
              <span>{t.hero.kicker}</span>
            </div>

            <h1 className="text-3xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-4xl lg:text-[44px] xl:text-5xl">
              {t.hero.title}
            </h1>

            <p className="max-w-[54ch] text-sm leading-relaxed text-ink-soft sm:text-base xl:text-lg">
              {t.hero.subtitle}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href="/auth"
                className="inline-flex h-11 min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand px-5 text-sm font-medium text-brand-fg transition-colors duration-150 hover:bg-brand-hover"
              >
                <span>{t.nav.signIn}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>

              <Link
                href="/auth?mode=signup"
                className="inline-flex h-11 min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted"
              >
                <MicrosoftTeamsLogo className="h-4 w-4" />
                <span>{t.nav.signUp}</span>
              </Link>

              {(mockMode || process.env.NEXT_PUBLIC_ALLOW_PILOT_LOGIN === 'true') && (
                <Button
                  variant="ghost"
                  size="sm"
                  loading={pilotBusy}
                  onClick={() => {
                    setPilotBusy(true);
                    void signInPilot()
                      .then(() => {
                        try {
                          if (!window.localStorage.getItem('ridemate_onboarding_done_v1')) {
                            router.push('/onboarding');
                          }
                        } catch {
                          // Ignore storage errors
                        }
                      })
                      .finally(() => setPilotBusy(false));
                  }}
                >
                  {t.hero.pilotCta}
                </Button>
              )}
            </div>

            <TrustedByPill
              label={t.hero.trustedByLabel}
              avatars={TRUSTED_AVATARS}
            />

            <dl className="flex flex-wrap gap-8 border-t border-border pt-4">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
                  {t.hero.statsCampusesLabel}
                </dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink">
                  {schools.length || 20}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
                  {t.hero.statsFeeLabel}
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-ink">
                  Lanaudière-Sud &amp; Québec
                </dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-6">
            <RouteStudioMap
              route={LANDING_DEMO_ROUTE}
              theme={theme}
              t={t}
              heightClass="h-[300px] sm:h-[380px] lg:h-[420px]"
              showLiveControls={false}
            />
          </div>
        </section>

        {/* Flagship Campus Showcase — CFP des Riverains (Real local photos) */}
        <section
          id="cfp-riverains"
          className="scroll-mt-16 border-t border-border py-12 lg:py-16"
        >
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink-soft">
                <MapPin className="size-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.hero.riverainsShowcase.badge}</span>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                {t.hero.riverainsShowcase.title}
              </h2>
              <p className="text-sm leading-relaxed text-ink-soft sm:text-base">
                {t.hero.riverainsShowcase.subtitle}
              </p>

              <div className="space-y-2.5 rounded-[var(--radius-container)] border border-border bg-surface p-4">
                <div className="flex items-start gap-2 font-mono text-xs font-medium text-ink">
                  <Building2 className="mt-0.5 size-4 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />
                  <span className="min-w-0 break-words">{t.hero.riverainsShowcase.address}</span>
                </div>
                <div className="flex items-start gap-2 font-mono text-xs text-ink-soft">
                  <Route className="mt-0.5 size-4 shrink-0 text-ink-soft" strokeWidth={1.75} aria-hidden="true" />
                  <span className="min-w-0 break-words">{t.hero.riverainsShowcase.corridorTag}</span>
                </div>
              </div>

              <ul className="space-y-2 text-sm text-ink-soft">
                {[
                  t.hero.riverainsShowcase.highlightMeeting,
                  t.hero.riverainsShowcase.highlightTransit,
                  t.hero.riverainsShowcase.highlightCommunity,
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 size-1.5 shrink-0 rounded-full bg-brand"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>

              <div>
                <a
                  href="https://lepisc.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline"
                >
                  <span>{t.hero.riverainsShowcase.piscProgramLink}</span>
                  <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
              <MinimalCard className="group/card sm:col-span-2">
                <MinimalCardImage
                  src="/images/cfp-riverains-facade.jpg"
                  alt={t.hero.riverainsShowcase.photoFacadeAlt}
                  className="h-56 sm:h-72 lg:h-80"
                />
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-1.5 pb-1">
                  <MinimalCardTitle className="mt-0 px-0">
                    CFP des Riverains
                  </MinimalCardTitle>
                  <MinimalCardDescription className="px-0 pb-0">
                    {t.hero.riverainsShowcase.photoFacadeCaption}
                  </MinimalCardDescription>
                </div>
              </MinimalCard>

              <MinimalCard className="group/card">
                <MinimalCardImage
                  src="/images/cfp-riverains-labs.webp"
                  alt={t.hero.riverainsShowcase.photoLabsAlt}
                  className="h-44"
                />
                <MinimalCardDescription>
                  {t.hero.riverainsShowcase.photoLabsCaption}
                </MinimalCardDescription>
              </MinimalCard>

              <MinimalCard className="group/card">
                <MinimalCardImage
                  src="/images/cfp-riverains-hall.webp"
                  alt={t.hero.riverainsShowcase.photoHallAlt}
                  className="h-44"
                />
                <MinimalCardDescription>
                  {t.hero.riverainsShowcase.photoHallCaption}
                </MinimalCardDescription>
              </MinimalCard>
            </div>
          </div>
        </section>

        {/* Brief Carpooling-Only Overview (How-it-works details presented at /auth registration) */}
        <section className="border-t border-border py-10">
          <div className="rounded-[var(--radius-container)] border border-border bg-surface p-6 sm:p-8">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-3xl space-y-2">
                <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                  {t.hero.carpoolSummaryTitle}
                </h2>
                <p className="text-sm leading-relaxed text-ink-soft sm:text-base">
                  {t.hero.carpoolSummaryBody}
                </p>
              </div>
              <Link
                href="/auth"
                className="inline-flex h-10 min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border bg-bg px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-brand/50 hover:text-brand"
              >
                <span>{t.nav.signIn}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* CSSDA Community Testimonials */}
        <section
          id="testimonials"
          className="scroll-mt-16 space-y-5 border-t border-border py-12"
        >
          <div className="space-y-1">
            <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              {t.hero.testimonialsHeading}
            </h2>
            <p className="text-sm text-ink-soft sm:text-base">
              {t.hero.testimonialsSubheading}
            </p>
          </div>
          <TestimonialGrid
            items={t.hero.testimonials.map((item) => ({ ...item }))}
          />
        </section>

        {/* Territory & Establishments Directory Grid */}
        <section className="space-y-4 border-t border-border py-12">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft">
              {t.hero.quickDestinationsHeading}
            </p>
            <span className="font-mono text-xs text-ink-soft">
              {schools.length || 20} {t.hero.statsCampusesLabel.toLowerCase()}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {QUICK_CSSDA_DESTINATIONS.map((spot) => (
              <Link
                key={spot.id}
                href={`/etablissements/${getSchoolSlug({ name: spot.query })}`}
                className="group flex items-center justify-between gap-3 rounded-[var(--radius-container)] border border-border bg-surface px-3.5 py-3 transition-colors duration-150 hover:border-brand/50 hover:bg-surface-muted/40"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface-muted text-ink-soft transition-colors group-hover:border-brand/30 group-hover:text-brand">
                    <Building2
                      className="size-4"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink group-hover:text-brand">
                      {spot.short}
                    </p>
                    <p className="truncate text-xs text-ink-soft">{spot.city}</p>
                  </div>
                </div>
                <ArrowRight
                  className="size-3.5 shrink-0 text-ink-soft transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </Link>
            ))}
            <Link
              href="/etablissements"
              className="group flex items-center justify-between gap-3 rounded-[var(--radius-container)] border border-dashed border-border bg-surface-muted/50 px-3.5 py-3 transition-colors duration-150 hover:border-brand/50 hover:bg-surface-muted"
            >
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold text-ink">
                  +13 {t.nav.publicMenu.schools}
                </p>
                <p className="truncate text-xs text-ink-soft">
                  {t.nav.publicMenu.schoolsFooter}
                </p>
              </div>
              <ArrowRight
                className="size-3.5 shrink-0 text-ink-soft transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </Link>
          </div>
        </section>
      </div>
    );
  }

  /* -----------------------------------------------------------------------
   * Branch B: Authenticated In-App Accueil (Dense Uber × Linear × Vercel)
   * ----------------------------------------------------------------------- */
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5 px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
      {/* Imminent Driver Departure Bar (Uber Driver style 1-tap launch) */}
      {imminentDriverOffer && (
        <div className="flex flex-col gap-3 rounded-[var(--radius-container)] border border-brand/40 bg-brand/8 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand text-brand-fg">
              <Navigation className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.05em] text-brand">
                  {t.hero.nextRideLabel}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-ink">
                  {formatRideTime24(imminentDriverOffer.departureTime, locale)}
                </span>
              </div>
              <p className="truncate text-sm font-semibold text-ink">
                {imminentDriverOffer.departure} → {imminentDriverOffer.destination}
              </p>
            </div>
          </div>

          <Link
            href={`/my-offers/${imminentDriverOffer.id}/live`}
            className="inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-brand bg-surface px-3 text-xs font-semibold text-brand transition-[transform,background-color,color] duration-150 hover:bg-brand hover:text-brand-fg active:scale-[0.97]"
          >
            <Car className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {t.hero.openDriverModeCta}
          </Link>
        </div>
      )}

      {/* Main Split Grid: Uber "Where to?" panel + Live CSSDA Map */}
      <section className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* Left: Where to? Card (holds the ONE primary CTA on /) */}
        <div className="space-y-3.5 lg:col-span-5">
          <div className="space-y-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-ink-soft">
              {t.hero.kicker}
            </p>
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              {t.hero.whereToHeading}
            </h1>
          </div>

          <Card className="rounded-[var(--radius-container)] border border-border bg-surface shadow-none">
            <CardContent className="p-4 sm:p-5">
              <form onSubmit={handleQuickSearch} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="home-origin" className="text-xs font-medium text-ink-soft">
                    {t.hero.originLabel}
                  </Label>
                  <CssdaPlaceCombobox
                    id="home-origin"
                    value={origin}
                    placeholder={t.publish.departurePlaceholder}
                    schools={schools}
                    variant="departure"
                    onChange={(val) => {
                      setOrigin(val);
                      const matched = findMatchingSpotCoords(val);
                      setOriginCoords(
                        matched
                          ? { lat: matched.lat, lng: matched.lng }
                          : { lat: null, lng: null }
                      );
                    }}
                  />
                </div>

                <div className="flex justify-end">
                  <Tooltip content={t.offers.swapAria}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleSwap}
                      aria-label={t.offers.swapAria}
                      className="h-7 px-2 text-xs"
                    >
                      <motion.span
                        animate={{ rotate: swapSpin * 180 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="inline-flex"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </motion.span>
                      <span>{t.offers.swapAria}</span>
                    </Button>
                  </Tooltip>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="home-destination" className="text-xs font-medium text-ink-soft">
                    {t.hero.destinationLabel}
                  </Label>
                  <CssdaPlaceCombobox
                    id="home-destination"
                    value={destination}
                    placeholder={t.hero.whereToPlaceholder}
                    schools={schools}
                    variant="destination"
                    onChange={(val) => {
                      setDestination(val);
                      const matched = findMatchingSpotCoords(val);
                      setDestCoords(
                        matched
                          ? { lat: matched.lat, lng: matched.lng }
                          : { lat: null, lng: null }
                      );
                    }}
                  />
                </div>

                <div className="flex flex-col gap-2 pt-1.5 sm:flex-row">
                  <Button
                    type="submit"
                    variant="primary"
                    size="touch"
                    className="flex-1"
                  >
                    <Compass className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    {t.hero.searchRidesCta}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="touch"
                    onClick={handleOpenPlanner}
                  >
                    <MapIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    {t.hero.openPlannerCta}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* 1-Tap Quick CSSDA Destinations */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-ink-soft">
              {t.hero.quickDestinationsHeading}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CSSDA_DESTINATIONS.map((spot) => (
                <Link
                  key={spot.id}
                  href={`/trajets?campus=${encodeURIComponent(spot.query)}`}
                  className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-[transform,border-color,color] duration-150 hover:-translate-y-[1px] hover:border-brand/60 hover:text-brand active:scale-[0.96]"
                >
                  <Building2
                    className="h-3 w-3 text-ink-soft"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{spot.short}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Crisp 2-Column Interactive KPI Strip (zero prices/tariff) */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Link
              href="/trajets"
              className="rounded-[var(--radius-container)] border border-border bg-surface p-3.5 transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/40 hover:shadow-[var(--shadow-elevated)] active:scale-[0.98]"
            >
              <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
                {t.hero.statsRidesLabel}
              </p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink">
                {offersHydrated ? (
                  <RollingNumber value={publicOffers.length} />
                ) : (
                  <span className="inline-block h-6 w-8 animate-pulse rounded bg-surface-muted align-middle" />
                )}
              </p>
            </Link>
            <Link
              href="/trajets"
              className="rounded-[var(--radius-container)] border border-border bg-surface p-3.5 transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/40 hover:shadow-[var(--shadow-elevated)] active:scale-[0.98]"
            >
              <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
                {t.hero.statsCampusesLabel}
              </p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink">
                <RollingNumber value={schools.length || 20} />
              </p>
            </Link>
          </div>
        </div>

        {/* Right: Live Interactive CSSDA Territory Map */}
        <div className="space-y-2 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="neutral" className="font-mono text-[11px]">
              Lanaudière-Sud · CSSDA
            </Badge>
            {activeRoleView === 'driver' && (
              <Link
                href="/my-offers"
                className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-brand"
              >
                <Car className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                {t.nav.myOffers}
              </Link>
            )}
          </div>
          <CampusOffersMap
            offers={publicOffers}
            theme={theme}
            locale={locale}
            t={t}
            heightClass="h-[340px] sm:h-[420px] lg:h-[480px] xl:h-[520px]"
            onSelectOffer={(offer) => router.push(`/trajets/${offer.id}`)}
          />
        </div>
      </section>

      {/* Popular CSSDA Corridors — Dense 4-column grid */}
      <section className="space-y-3 border-t border-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold tracking-tight text-ink">
            {t.hero.corridorsHeading}
          </h2>
          <Link
            href="/trajets"
            className="inline-flex min-h-[32px] items-center gap-1 text-xs font-medium text-brand hover:underline"
          >
            {t.hero.primaryCta}
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {POPULAR_CSSDA_CORRIDORS.map((corridor, idx) => {
            const stats = corridorStatsMap[corridor.id] ?? {
              rideCount: 0,
              totalSeats: 0,
              nextDepartureTime: null,
              drivers: [],
            };
            const ridesHref = `/trajets?campus=${encodeURIComponent(corridor.campusFilter)}`;
            const plannerHref = `/planner?origin=${encodeURIComponent(corridor.origin)}&destination=${encodeURIComponent(corridor.destination)}&autostart=1`;

            return (
              <motion.div
                key={corridor.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.16,
                  delay: idx * 0.03,
                  ease: 'easeOut',
                }}
                className="group flex flex-col justify-between gap-3 rounded-[var(--radius-container)] border border-border bg-surface p-3.5 transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-[var(--shadow-elevated)]"
              >
                {/* Row 1: Sector & Live Availability */}
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-medium text-ink-soft">
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{corridor.sector}</span>
                  </span>
                  <Badge
                    variant={stats.rideCount > 0 ? 'success' : 'neutral'}
                    className="shrink-0 gap-1 px-2 py-0 text-[10px]"
                  >
                    {stats.rideCount > 0 && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-success"
                        aria-hidden="true"
                      />
                    )}
                    <span>{t.hero.corridorOpenRides(stats.rideCount)}</span>
                  </Badge>
                </div>

                {/* Row 2: Connected A -> B Route Track */}
                <Link
                  href={stats.rideCount > 0 ? ridesHref : plannerHref}
                  className="group/route flex items-stretch gap-2.5 focus-visible:outline-none"
                >
                  <div
                    className="flex flex-col items-center py-1"
                    aria-hidden="true"
                  >
                    <span className="h-2 w-2 rounded-full border-2 border-ink bg-surface" />
                    <span className="my-1 w-px flex-1 bg-border" />
                    <span className="h-2 w-2 rounded-full bg-brand" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-xs text-ink-soft">
                      {corridor.originShort}
                    </p>
                    <p className="truncate text-[13px] font-semibold text-ink transition-colors group-hover/route:text-brand">
                      {corridor.destinationShort}
                    </p>
                  </div>
                </Link>

                {/* Row 3: Telemetry (km, min, next departure, seats) */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-ink-soft">
                  <span className="inline-flex items-center gap-1">
                    <Route className="h-3 w-3" aria-hidden="true" />
                    {corridor.distanceKm} {t.common.kmUnit}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {corridor.durationMin} {t.common.minutesUnit}
                  </span>
                  {stats.rideCount > 0 && stats.nextDepartureTime && (
                    <span className="font-medium text-ink">
                      {t.hero.corridorNextDeparture(stats.nextDepartureTime)}
                    </span>
                  )}
                  {stats.rideCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-ink-soft">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {t.hero.corridorSeatsCount(stats.totalSeats)}
                    </span>
                  )}
                </div>

                {/* Row 4: Footer (Drivers + Action Links) */}
                <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    {stats.drivers.length > 0 && (
                      <div className="flex -space-x-1.5">
                        {stats.drivers.map((driver) => (
                          <Avatar
                            key={driver.id}
                            size="sm"
                            className="h-5 w-5 border border-surface"
                          >
                            {driver.avatarUrl && (
                              <AvatarImage
                                src={driver.avatarUrl}
                                alt={driver.firstName}
                              />
                            )}
                            <AvatarFallback className="bg-surface-muted font-mono text-[9px] font-semibold text-ink">
                              {driver.firstName.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        ))}
                      </div>
                    )}
                    <Tooltip content={t.hero.corridorViewRidesTooltip} side="top">
                      <Link
                        href={ridesHref}
                        className="truncate text-xs font-medium text-brand hover:underline"
                      >
                        {t.hero.corridorViewRides}
                      </Link>
                    </Tooltip>
                  </div>

                  <Tooltip content={t.hero.corridorOpenPlannerTooltip} side="top">
                    <Link
                      href={plannerHref}
                      className="group/plan inline-flex shrink-0 items-center gap-1 text-xs font-medium text-ink-soft transition-colors hover:text-ink"
                    >
                      <span>{t.hero.corridorOpenPlanner}</span>
                      <ArrowRight
                        className="h-3 w-3 transition-transform duration-150 group-hover/plan:translate-x-0.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </Link>
                  </Tooltip>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
