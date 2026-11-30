'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  CheckCircle2,
  Compass,
  Map as MapIcon,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { LocationAutocompleteField } from '@/components/MapsWorkspace';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { isValidEmailAddress } from '@/lib/ridemate-rules';

const POPULAR_CORRIDORS = [
  {
    id: 'longueuil-udem',
    origin: 'Métro Longueuil–Université-de-Sherbrooke',
    destination: 'Pavillon Roger-Gaudry — Université de Montréal',
    short: 'Longueuil → UdeM',
    meta: '14.7 km · 36 min',
  },
  {
    id: 'laval-poly',
    origin: 'Station Montmorency — Laval',
    destination: 'Pavillon Principal — Polytechnique Montréal',
    short: 'Laval (Montmorency) → Polytechnique',
    meta: '16.4 km · 34 min',
  },
  {
    id: 'brossard-ets',
    origin: 'Station REM Brossard — Quartier DIX30',
    destination: 'Pavillon A — ÉTS Montréal',
    short: 'REM Brossard → ÉTS',
    meta: '15.1 km · 29 min',
  },
  {
    id: 'levis-ulaval',
    origin: 'Terminus Desjardins / Lévis — Rive-Sud Québec',
    destination: 'Pavillon Alphonse-Desjardins — Université Laval',
    short: 'Lévis → Université Laval',
    meta: '14.9 km · 27 min',
  },
];

export function AuthPanel() {
  const router = useRouter();
  const { t, locale } = useThemeLocale();
  const { schools, publicOffers, currentUser, signInPilot } = useRideMateStore();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [pilotBusy, setPilotBusy] = useState(false);

  // Nurturing / Campus Alerts form
  const [leadEmail, setLeadEmail] = useState('');
  const [leadName, setLeadName] = useState('');
  const [leadSchool, setLeadSchool] = useState('');
  const [leadEmailTouched, setLeadEmailTouched] = useState(false);
  const [leadBusy, setLeadBusy] = useState(false);
  const [leadDone, setLeadDone] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (origin.trim()) qs.set('from', origin.trim());
    if (destination.trim()) qs.set('to', destination.trim());
    track('search_performed', { source: 'home', from: origin, to: destination });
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

  const handlePilot = async () => {
    setPilotBusy(true);
    try {
      await signInPilot();
      router.push('/offers');
    } finally {
      setPilotBusy(false);
    }
  };

  const emailInlineError =
    leadEmailTouched && leadEmail.trim() && !isValidEmailAddress(leadEmail)
      ? t.auth.invalidEmailError
      : undefined;

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadEmailTouched(true);
    setLeadError(null);
    if (!isValidEmailAddress(leadEmail)) {
      setLeadError(t.auth.invalidEmailError);
      return;
    }
    setLeadBusy(true);
    try {
      await api.subscribeNurturing({
        email: leadEmail,
        firstName: leadName,
        schoolName: leadSchool || schools[0]?.name,
        commuteRole: 'both',
        locale,
      });
      setLeadDone(true);
    } catch (err) {
      const apiErr = err as ApiError;
      setLeadError(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setLeadBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
      {/* Hero Section — 1 dominant goal, 1 primary button, generous whitespace */}
      <section className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft">
            {t.hero.kicker}
          </p>

          <h1 className="font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">
            {t.hero.title}
          </h1>

          <p className="max-w-[65ch] text-base leading-relaxed text-ink-soft">
            {t.hero.subtitle}
          </p>

          {/* Compact stats separated by space (no nested cards) */}
          <dl className="grid max-w-xl grid-cols-3 gap-6 border-t border-border pt-6">
            <div>
              <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
                {t.hero.statsRidesLabel}
              </dt>
              <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
                {publicOffers.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
                {t.hero.statsCampusesLabel}
              </dt>
              <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
                {schools.length || 24}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.05em] text-ink-soft">
                {t.hero.statsFeeLabel}
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold text-ink sm:text-lg">
                {t.hero.statsFeeValue}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {!currentUser && (
              <Button
                variant="outline"
                loading={pilotBusy}
                onClick={() => void handlePilot()}
              >
                <ShieldCheck className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                {t.hero.pilotCta}
              </Button>
            )}
            <Link
              href="/planner"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted"
            >
              <MapIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t.hero.secondaryCta}
            </Link>
          </div>
        </div>

        {/* Single-surface Quick Corridor Search (contains the ONE primary CTA on /) */}
        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-6 lg:col-span-5">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t.hero.quickSearchHeading}
          </h2>

          <form onSubmit={handleQuickSearch} className="mt-6 space-y-4">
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
                size="compact"
                onClick={handleSwap}
                aria-label={t.offers.swapAria}
              >
                <ArrowLeftRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.offers.swapAria}</span>
              </Button>
            </div>

            <LocationAutocompleteField
              id="home-destination"
              label={t.hero.destinationLabel}
              value={destination}
              placeholder={t.publish.destinationPlaceholder}
              schools={schools}
              required={false}
              onChange={(val) => setDestination(val)}
            />

            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <Button type="submit" variant="primary" size="touch" className="flex-1">
                <Compass className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                {t.hero.searchRidesCta}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="touch"
                onClick={handleOpenPlanner}
              >
                {t.hero.openPlannerCta}
              </Button>
            </div>
          </form>
        </div>
      </section>

      {/* Popular Quebec Corridors */}
      <section className="mt-16 space-y-6 border-t border-border pt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t.hero.corridorsHeading}
          </h2>
          <Link
            href="/offers"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            {t.hero.primaryCta}
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {POPULAR_CORRIDORS.map((corridor) => (
            <Link
              key={corridor.id}
              href={`/planner?origin=${encodeURIComponent(corridor.origin)}&destination=${encodeURIComponent(corridor.destination)}`}
              className="group flex flex-col justify-between rounded-[var(--radius-container)] border border-border bg-surface p-6 transition-colors duration-150 hover:border-brand/50 hover:bg-surface-muted/40"
            >
              <div>
                <p className="font-display text-lg font-semibold text-ink group-hover:text-brand">
                  {corridor.short}
                </p>
                <p className="mt-2 font-mono text-xs tabular-nums text-ink-soft">
                  {corridor.meta}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-ink-soft group-hover:text-brand">
                {t.hero.openPlannerCta}
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* How it works — grouped purely with spacing, zero nested cards */}
      <section className="mt-16 space-y-8 border-t border-border pt-12">
        <h2 className="font-display text-2xl font-semibold text-ink">
          {t.hero.howHeading}
        </h2>
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {t.hero.howSteps.map((step) => (
            <div key={step.title} className="space-y-2">
              <h3 className="font-display text-xl font-semibold text-ink">
                {step.title}
              </h3>
              <p className="text-base leading-relaxed text-ink-soft">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Campus Alerts + PWA Install */}
      <section className="mt-16 grid grid-cols-1 gap-12 border-t border-border pt-12 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="flex items-center gap-2 text-ink">
            <Bell className="h-5 w-5 text-brand" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="font-display text-2xl font-semibold">
              {t.hero.nurturingHeading}
            </h2>
          </div>
          <p className="max-w-[65ch] text-base text-ink-soft">
            {t.hero.nurturingBody}
          </p>

          {leadDone ? (
            <div
              role="status"
              className="flex items-start gap-3 rounded-[var(--radius-container)] border border-success/40 bg-success/10 p-4 text-sm text-ink"
            >
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-success"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p>{t.hero.nurturingSuccess}</p>
            </div>
          ) : (
            <form
              onSubmit={handleLeadSubmit}
              className="max-w-[720px] space-y-4 pt-2"
              noValidate
            >
              {leadError && (
                <ErrorBanner
                  whatHappened={t.errors.whatHappenedDefault}
                  whatToDo={leadError}
                />
              )}
              <div className="space-y-2">
                <label
                  htmlFor="lead-email"
                  className="block text-sm font-medium text-ink"
                >
                  {t.hero.nurturingEmailLabel}
                </label>
                <input
                  id="lead-email"
                  type="email"
                  required
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  onBlur={() => setLeadEmailTouched(true)}
                  placeholder={t.auth.emailPlaceholder}
                  aria-invalid={Boolean(emailInlineError) || undefined}
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink focus-visible:outline-2 focus-visible:outline-brand"
                />
                {emailInlineError && (
                  <p role="alert" className="text-xs font-medium text-danger">
                    {emailInlineError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <label
                      htmlFor="lead-name"
                      className="block text-sm font-medium text-ink"
                    >
                      {t.hero.nurturingNameLabel}
                    </label>
                    <span className="text-xs text-ink-soft">
                      {t.common.optionalTag}
                    </span>
                  </div>
                  <input
                    id="lead-name"
                    type="text"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder={t.auth.firstNamePlaceholder}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink focus-visible:outline-2 focus-visible:outline-brand"
                  />
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="lead-school"
                    className="block text-sm font-medium text-ink"
                  >
                    {t.hero.nurturingSchoolLabel}
                  </label>
                  <select
                    id="lead-school"
                    value={leadSchool || schools[0]?.name || ''}
                    onChange={(e) => setLeadSchool(e.target.value)}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    {schools.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Button type="submit" variant="outline" loading={leadBusy}>
                {t.hero.nurturingSubmit}
              </Button>
            </form>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-[var(--radius-container)] border border-border bg-surface p-6 lg:col-span-5">
          <div className="space-y-3">
            <Smartphone
              className="h-6 w-6 text-brand"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2 className="font-display text-2xl font-semibold text-ink">
              {t.hero.mobileHeading}
            </h2>
            <p className="text-base leading-relaxed text-ink-soft">
              {t.hero.mobileBody}
            </p>
          </div>
          <div className="mt-6">
            <Link
              href="/install"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted"
            >
              {t.hero.mobileCta}
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
