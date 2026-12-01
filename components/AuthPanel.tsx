'use client';

import React, { useMemo, useState } from 'react';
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
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import {
  CampusOffersMap,
  LocationAutocompleteField,
} from '@/components/MapsWorkspace';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { formatRideTime24 } from '@/lib/i18n';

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
 * Home hub blending Uber ("Where to?" + live territory map + imminent trip banner)
 * with Linear / Vercel clarity (1px bordered surfaces, monospace metrics, zero prices).
 */
export function AuthPanel() {
  const router = useRouter();
  const { t, locale, theme } = useThemeLocale();
  const { schools, publicOffers, myOffers, currentUser } = useRideMateStore();
  const { track } = useAnalytics();

  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [mountNowMs] = useState(() => Date.now());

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
    router.push(`/offers${qs.toString() ? `?${qs.toString()}` : ''}`);
  };

  const handleOpenPlanner = () => {
    const qs = new URLSearchParams();
    if (origin.trim()) qs.set('origin', origin.trim());
    if (destination.trim()) qs.set('destination', destination.trim());
    router.push(`/planner${qs.toString() ? `?${qs.toString()}` : ''}`);
  };

  const handleSwap = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 lg:py-8">
      {/* Imminent Driver Departure Bar (Uber Driver style 1-tap launch) */}
      {imminentDriverOffer && (
        <div className="flex flex-col gap-3 rounded-[var(--radius-container)] border border-brand/40 bg-brand/8 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand text-brand-fg">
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
            className="inline-flex h-11 min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-brand bg-surface px-4 text-sm font-semibold text-brand transition-colors duration-150 hover:bg-brand hover:text-brand-fg"
          >
            <Car className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {t.hero.openDriverModeCta}
          </Link>
        </div>
      )}

      {/* Main Split Grid: Uber "Where to?" panel + Live CSSDA Map */}
      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left: Where to? Card (holds the ONE primary CTA on /) */}
        <div className="space-y-4 lg:col-span-5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
              {t.hero.kicker}
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
              {t.hero.whereToHeading}
            </h1>
          </div>

          <Card className="rounded-[var(--radius-container)] border border-border bg-surface shadow-none">
            <CardContent className="p-5">
              <form onSubmit={handleQuickSearch} className="space-y-3.5">
                <LocationAutocompleteField
                  id="home-origin"
                  label={t.hero.originLabel}
                  value={origin}
                  placeholder={t.publish.departurePlaceholder}
                  schools={schools}
                  required={false}
                  onChange={(val) => setOrigin(val)}
                />

                <div className="flex justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleSwap}
                    aria-label={t.offers.swapAria}
                    className="text-xs"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.offers.swapAria}</span>
                  </Button>
                </div>

                <LocationAutocompleteField
                  id="home-destination"
                  label={t.hero.destinationLabel}
                  value={destination}
                  placeholder={t.hero.whereToPlaceholder}
                  schools={schools}
                  required={false}
                  onChange={(val) => setDestination(val)}
                />

                <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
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
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
              {t.hero.quickDestinationsHeading}
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_CSSDA_DESTINATIONS.map((spot) => (
                <Link
                  key={spot.id}
                  href={`/offers?campus=${encodeURIComponent(spot.query)}`}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink transition-colors duration-150 hover:border-brand/60 hover:text-brand"
                >
                  <Building2
                    className="h-3.5 w-3.5 text-ink-soft"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{spot.short}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Crisp Vercel-style KPI strip (zero prices) */}
          <dl className="grid grid-cols-3 gap-4 border-t border-border pt-4">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
                {t.hero.statsRidesLabel}
              </dt>
              <dd className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-ink">
                {publicOffers.length}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
                {t.hero.statsCampusesLabel}
              </dt>
              <dd className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-ink">
                {schools.length || 20}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
                {t.hero.statsFeeLabel}
              </dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-success sm:text-base">
                {t.hero.statsFeeValue}
              </dd>
            </div>
          </dl>
        </div>

        {/* Right: Live Interactive CSSDA Territory Map */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="neutral" className="font-mono text-xs">
              Lanaudière-Sud · CSSDA
            </Badge>
            <Link
              href="/publish"
              className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-brand"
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
            heightClass="h-[340px] sm:h-[420px] lg:h-[470px]"
            onSelectOffer={(offer) => router.push(`/offers/${offer.id}`)}
          />
        </div>
      </section>

      <Separator />

      {/* Popular CSSDA Corridors — Clean Linear-style grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-ink">
            {t.hero.corridorsHeading}
          </h2>
          <Link
            href="/offers"
            className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            {t.hero.primaryCta}
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {POPULAR_CSSDA_CORRIDORS.map((corridor) => (
            <Link
              key={corridor.id}
              href={`/planner?origin=${encodeURIComponent(corridor.origin)}&destination=${encodeURIComponent(corridor.destination)}`}
              className="group block"
            >
              <Card className="h-full rounded-[var(--radius-container)] border border-border bg-surface shadow-none transition-colors duration-150 hover:border-brand/50">
                <CardHeader className="pb-2">
                  <CardTitle className="font-sans text-sm font-semibold text-ink group-hover:text-brand">
                    {corridor.short}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-between pt-0">
                  <span className="font-mono text-xs tabular-nums text-ink-soft">
                    {corridor.meta}
                  </span>
                  <ArrowRight
                    className="h-4 w-4 text-ink-soft transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand"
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
