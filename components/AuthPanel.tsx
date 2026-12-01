'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Car,
  Compass,
  Map as MapIcon,
  Navigation,
  PlusCircle,
} from 'lucide-react';
import type { PlannedRouteSummary } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { MicrosoftTeamsLogo } from '@/components/BrandLogos';
import {
  CampusOffersMap,
  LocationAutocompleteField,
  RouteStudioMap,
} from '@/components/MapsWorkspace';
import { Tooltip } from '@/components/Tooltip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatRideTime24 } from '@/lib/i18n';
import { fetchRealRoadRoute } from '@/lib/route-client';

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
    origin: 'Gare Exo Repentigny — Stationnement incitatif',
    destination: 'Centre de formation professionnelle des Riverains (CFPR)',
    short: 'Gare Repentigny → CFP des Riverains',
    meta: '5.4 km · 11 min',
  },
  {
    id: 'mascouche-moulins',
    origin: 'Gare Exo Mascouche — Stationnement incitatif',
    destination: 'Centre de formation professionnelle des Moulins — Terrebonne',
    short: 'Gare Mascouche → CFP des Moulins',
    meta: '8.6 km · 14 min',
  },
  {
    id: 'corbeil-felix',
    origin: 'École secondaire Armand-Corbeil',
    destination: 'École secondaire Félix-Leclerc',
    short: 'Armand-Corbeil → Félix-Leclerc',
    meta: '21.4 km · 25 min',
  },
  {
    id: 'terrebonne-industries',
    origin: 'Terminus Terrebonne — Exo',
    destination: 'Centre de formation professionnelle des Moulins — Édifice des Industries',
    short: 'Terminus Terrebonne → Mascouche',
    meta: '9.2 km · 15 min',
  },
];

/**
 * Dual-mode home view:
 * - Unauthenticated visitor: clean minimalist Linear × Vercel public landing page + road preview map (zero private rides/PII).
 * - Authenticated CSSDA member: dense Uber × Linear "Where to?" home hub + live map + popular corridors.
 */
export function AuthPanel() {
  const router = useRouter();
  const { t, locale, theme } = useThemeLocale();
  const {
    schools,
    publicOffers,
    myOffers,
    currentUser,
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
  const [landingRoute, setLandingRoute] = useState<PlannedRouteSummary | null>(
    null
  );
  const [pilotBusy, setPilotBusy] = useState(false);

  // Road-snapped route preview for public landing page (zero student PII)
  useEffect(() => {
    if (currentUser) return;
    let cancelled = false;
    void fetchRealRoadRoute({
      originLabel: 'Gare Exo Repentigny — Stationnement incitatif',
      destinationLabel:
        'Centre de formation professionnelle des Riverains (CFPR)',
      originLat: 45.7623,
      originLng: -73.4757,
      destinationLat: 45.7517,
      destinationLng: -73.4437,
    }).then((r) => {
      if (!cancelled && r) setLandingRoute(r);
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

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
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Hero Split */}
        <section className="grid grid-cols-1 items-center gap-8 py-10 lg:grid-cols-12 lg:py-14">
          <div className="space-y-5 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink-soft">
              <span
                className="h-1.5 w-1.5 rounded-full bg-brand"
                aria-hidden="true"
              />
              <span>{t.hero.kicker}</span>
            </div>

            <h1 className="text-3xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-4xl lg:text-[42px]">
              {t.hero.title}
            </h1>

            <p className="max-w-[52ch] text-sm leading-relaxed text-ink-soft sm:text-base">
              {t.hero.subtitle}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href="/auth"
                className="inline-flex h-10 min-h-[40px] items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand px-4 text-sm font-medium text-brand-fg transition-colors duration-150 hover:bg-brand-hover"
              >
                <span>{t.nav.signIn}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>

              <Link
                href="/auth?mode=signup"
                className="inline-flex h-10 min-h-[40px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted"
              >
                <MicrosoftTeamsLogo className="h-4 w-4" />
                <span>{t.nav.signUp}</span>
              </Link>

              {mockMode && (
                <Button
                  variant="ghost"
                  size="sm"
                  loading={pilotBusy}
                  onClick={() => {
                    setPilotBusy(true);
                    void signInPilot().finally(() => setPilotBusy(false));
                  }}
                >
                  {t.hero.pilotCta}
                </Button>
              )}
            </div>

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
              route={landingRoute}
              theme={theme}
              t={t}
              heightClass="h-[300px] sm:h-[360px]"
              showLiveControls={false}
            />
          </div>
        </section>

        {/* 3-Step Minimalist Bento Grid */}
        <section className="space-y-4 border-t border-border py-10">
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            {t.hero.howHeading}
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {t.hero.howSteps.map((step, idx) => (
              <Card
                key={step.title}
                className="rounded-[var(--radius-container)] border border-border bg-surface shadow-none"
              >
                <CardContent className="space-y-1.5 p-4">
                  <span className="font-mono text-xs font-semibold text-brand">
                    0{idx + 1}
                  </span>
                  <h3 className="text-sm font-semibold text-ink">
                    {step.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-soft">
                    {step.body}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Territory & Establishments Strip */}
        <section className="space-y-3 border-t border-border py-8">
          <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
            {t.hero.quickDestinationsHeading}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CSSDA_DESTINATIONS.map((spot) => (
              <Link
                key={spot.id}
                href="/auth"
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-brand/60 hover:text-brand"
              >
                <Building2
                  className="h-3 w-3 text-ink-soft"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{spot.short}</span>
              </Link>
            ))}
            <Link
              href="/auth"
              className="inline-flex h-7 items-center rounded-full border border-border bg-surface-muted px-2.5 font-mono text-xs font-medium text-ink-soft hover:text-ink"
            >
              +13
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
    <div className="w-full space-y-5 px-4 py-4 sm:px-6 lg:py-5">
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
            className="inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-brand bg-surface px-3 text-xs font-semibold text-brand transition-colors duration-150 hover:bg-brand hover:text-brand-fg"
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
            <CardContent className="p-4">
              <form onSubmit={handleQuickSearch} className="space-y-2.5">
                <LocationAutocompleteField
                  id="home-origin"
                  label={t.hero.originLabel}
                  value={origin}
                  placeholder={t.publish.departurePlaceholder}
                  schools={schools}
                  required={false}
                  onChange={(val, coords) => {
                    setOrigin(val);
                    if (coords) setOriginCoords(coords);
                  }}
                />

                <div className="flex justify-end">
                  <Tooltip content={t.offers.swapAria}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleSwap}
                      aria-label={t.offers.swapAria}
                      className="h-7 px-2 text-xs"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.offers.swapAria}</span>
                    </Button>
                  </Tooltip>
                </div>

                <LocationAutocompleteField
                  id="home-destination"
                  label={t.hero.destinationLabel}
                  value={destination}
                  placeholder={t.hero.whereToPlaceholder}
                  schools={schools}
                  required={false}
                  onChange={(val, coords) => {
                    setDestination(val);
                    if (coords) setDestCoords(coords);
                  }}
                />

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
                  className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-brand/60 hover:text-brand"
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

          {/* Crisp 2-Column KPI Strip (zero prices/tariff) */}
          <dl className="grid grid-cols-2 gap-4 border-t border-border pt-3">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
                {t.hero.statsRidesLabel}
              </dt>
              <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink">
                {publicOffers.length}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
                {t.hero.statsCampusesLabel}
              </dt>
              <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink">
                {schools.length || 20}
              </dd>
            </div>
          </dl>
        </div>

        {/* Right: Live Interactive CSSDA Territory Map */}
        <div className="space-y-2 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="neutral" className="font-mono text-[11px]">
              Lanaudière-Sud · CSSDA
            </Badge>
            <Link
              href="/publish"
              className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-brand"
            >
              <PlusCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {t.nav.postOffer}
            </Link>
          </div>
          <CampusOffersMap
            offers={publicOffers}
            theme={theme}
            locale={locale}
            t={t}
            heightClass="h-[340px] sm:h-[420px] lg:h-[460px]"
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

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {POPULAR_CSSDA_CORRIDORS.map((corridor) => (
            <Link
              key={corridor.id}
              href={`/planner?origin=${encodeURIComponent(corridor.origin)}&destination=${encodeURIComponent(corridor.destination)}`}
              className="group block"
            >
              <Card className="h-full rounded-[var(--radius-container)] border border-border bg-surface shadow-none transition-colors duration-150 hover:border-brand/50">
                <CardHeader className="p-3.5 pb-1.5">
                  <CardTitle className="font-sans text-xs font-semibold text-ink group-hover:text-brand">
                    {corridor.short}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-between p-3.5 pt-0">
                  <span className="font-mono text-[11px] tabular-nums text-ink-soft">
                    {corridor.meta}
                  </span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-ink-soft transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
