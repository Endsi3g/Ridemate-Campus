'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  Compass,
  Mail,
  MapPin,
  Route,
  Users,
} from 'lucide-react';
import type { SchoolItem } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import { CampusOffersMap } from '@/components/MapsWorkspace';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  MinimalCard,
  MinimalCardDescription,
  MinimalCardImage,
  MinimalCardTitle,
} from '@/components/ui/minimal-card';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { SEED_SCHOOLS } from '@/lib/mock/seed-data';
import {
  computeHaversineKm,
  getSchoolCategoryLabel,
  getSchoolSlug,
  localizeSchoolName,
  normalizeSchoolCategory,
} from '@/lib/ridemate-rules';

export function SchoolDetailView({ school }: { school: SchoolItem }) {
  const router = useAppRouter();
  const { t, locale, theme } = useThemeLocale();
  const { currentUser, publicOffers, schools: storeSchools } = useRideMateStore();

  const allSchools = storeSchools.length > 0 ? storeSchools : SEED_SCHOOLS;
  const schoolName = localizeSchoolName(school.nameFr ?? school.name, locale);
  const categoryLabel = getSchoolCategoryLabel(
    normalizeSchoolCategory(school.institutionType, school.name),
    locale
  );

  const matchingOffers = useMemo(() => {
    const cleanName = schoolName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const token = cleanName.split(/[\s—-]+/).filter((w) => w.length >= 5)[0] || cleanName;
    return publicOffers
      .filter((o) => {
        if (o.status === 'expired' || o.status === 'deleted') return false;
        const dep = o.departure
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        const dest = o.destination
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        return (
          dep.includes(token) ||
          dest.includes(token) ||
          o.author.schoolName?.toLowerCase() === school.name.toLowerCase()
        );
      })
      .slice(0, 6);
  }, [publicOffers, schoolName, school.name]);

  const nearbySchools = useMemo(() => {
    return allSchools
      .filter((other) => other.id !== school.id)
      .map((other) => ({
        school: other,
        distanceKm: Math.max(
          0.2,
          Math.round(
            computeHaversineKm(
              { lat: school.lat, lng: school.lng },
              { lat: other.lat, lng: other.lng }
            ) * 10
          ) / 10
        ),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 3);
  }, [allSchools, school]);

  const plannerHref = `/planner?destination=${encodeURIComponent(schoolName)}&dLat=${school.lat}&dLng=${school.lng}`;
  const isRiverains = school.id === 1;

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="space-y-4">
        <Link
          href="/etablissements"
          className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-ink-soft transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{t.schoolsDirectory.backToDirectory}</span>
        </Link>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="brand">{categoryLabel}</Badge>
              <Badge variant="neutral">{t.auth.verifiedBadge}</Badge>
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              {schoolName}
            </h1>

            <div className="space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-4 text-sm">
              <div className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                    {t.schoolsDirectory.addressLabel}
                  </p>
                  <p className="mt-0.5 text-ink">{school.campusLocation}</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 border-t border-border pt-3">
                <Mail
                  className="mt-0.5 size-4 shrink-0 text-ink-soft"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                    {t.schoolsDirectory.domainsLabel}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-ink">
                    @ele.cssda.ca, @cssda.ca, @ele.cssda.gouv.qc.ca, @cssda.gouv.qc.ca
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {currentUser ? (
                <Button
                  variant="primary"
                  size="touch"
                  onClick={() =>
                    router.push(
                      `/trajets?to=${encodeURIComponent(schoolName)}`
                    )
                  }
                >
                  <Compass className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.schoolsDirectory.viewAllSchoolRides}</span>
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="touch"
                  onClick={() =>
                    router.push(
                      `/auth?next=${encodeURIComponent(`/etablissements/${getSchoolSlug(school)}`)}`
                    )
                  }
                >
                  <span>{t.schoolsDirectory.signInToViewRides}</span>
                  <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              )}

              <Button
                variant="outline"
                size="touch"
                onClick={() =>
                  router.push(currentUser ? plannerHref : `/auth?next=${encodeURIComponent(plannerHref)}`)
                }
              >
                <Route className="size-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.schoolsDirectory.simulateRoute}</span>
              </Button>
            </div>

            {isRiverains && (
              <div className="pt-1">
                <a
                  href="https://lepisc.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
                >
                  <span>{t.hero.riverainsShowcase.piscProgramLink}</span>
                  <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                </a>
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            <CampusOffersMap
              offers={matchingOffers}
              focusCenter={{
                lat: school.lat,
                lng: school.lng,
                label: schoolName,
              }}
              onSelectOffer={(offer) => router.push(`/trajets/${offer.id}`)}
              theme={theme}
              locale={locale}
              t={t}
              heightClass="h-[320px] sm:h-[380px]"
            />
          </div>
        </div>
      </div>

      {isRiverains && (
        <section className="space-y-4 border-t border-border pt-8">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t.hero.riverainsShowcase.title}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <MinimalCard>
              <MinimalCardImage
                src="/images/cfp-riverains-facade.jpg"
                alt={t.hero.riverainsShowcase.photoFacadeAlt}
                className="h-44"
              />
              <MinimalCardTitle>{schoolName}</MinimalCardTitle>
              <MinimalCardDescription>
                {t.hero.riverainsShowcase.photoFacadeCaption}
              </MinimalCardDescription>
            </MinimalCard>
            <MinimalCard>
              <MinimalCardImage
                src="/images/cfp-riverains-labs.webp"
                alt={t.hero.riverainsShowcase.photoLabsAlt}
                className="h-44"
              />
              <MinimalCardTitle>
                {t.hero.riverainsShowcase.photoLabsCaption}
              </MinimalCardTitle>
            </MinimalCard>
            <MinimalCard>
              <MinimalCardImage
                src="/images/cfp-riverains-hall.webp"
                alt={t.hero.riverainsShowcase.photoHallAlt}
                className="h-44"
              />
              <MinimalCardTitle>
                {t.hero.riverainsShowcase.photoHallCaption}
              </MinimalCardTitle>
            </MinimalCard>
          </div>
        </section>
      )}

      {/* Active rides linked to this school when authenticated */}
      <section className="space-y-4 border-t border-border pt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t.schoolsDirectory.activeRidesHeading}
          </h2>
          {currentUser && matchingOffers.length > 0 && (
            <Link
              href={`/trajets?to=${encodeURIComponent(schoolName)}`}
              className="text-sm font-medium text-brand hover:underline"
            >
              {t.schoolsDirectory.viewAllSchoolRides}
            </Link>
          )}
        </div>

        {!currentUser ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-container)] border border-border bg-surface p-5">
            <p className="text-sm text-ink-soft">
              {t.errors.signInRequiredBody}
            </p>
            <Button
              variant="outline"
              onClick={() =>
                router.push(
                  `/auth?next=${encodeURIComponent(`/etablissements/${getSchoolSlug(school)}`)}`
                )
              }
            >
              {t.schoolsDirectory.signInToViewRides}
            </Button>
          </div>
        ) : matchingOffers.length === 0 ? (
          <div className="rounded-[var(--radius-container)] border border-border bg-surface p-6 text-sm text-ink-soft">
            {t.schoolsDirectory.noActiveRides}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {matchingOffers.map((offer) => (
              <Link
                key={offer.id}
                href={`/trajets/${offer.id}`}
                className="group flex flex-col justify-between gap-3 rounded-[var(--radius-container)] border border-border bg-surface p-4 transition-colors hover:border-brand/50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-ink-soft">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                    <Clock className="size-3.5 text-brand" aria-hidden="true" />
                    {formatRideTime24(offer.departureTime, locale)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="size-3.5" aria-hidden="true" />
                    {formatRideDate(offer.departureTime, locale)}
                  </span>
                </div>
                <div className="space-y-1 text-sm">
                  <p className="truncate font-semibold text-ink">
                    {offer.departure}
                  </p>
                  <p className="truncate text-ink-soft">→ {offer.destination}</p>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs text-ink-soft">
                  <span>{offer.author.firstName}</span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-ink">
                    <Users className="size-3.5" aria-hidden="true" />
                    {t.offers.seatsLabel(offer.seats)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Nearby CSSDA Establishments */}
      <section className="space-y-4 border-t border-border pt-8">
        <h2 className="font-display text-2xl font-semibold text-ink">
          {t.schoolsDirectory.nearbyHeading}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {nearbySchools.map(({ school: other, distanceKm }) => {
            const otherTitle = localizeSchoolName(
              other.nameFr ?? other.name,
              locale
            );
            return (
              <Link
                key={other.id}
                href={`/etablissements/${getSchoolSlug(other)}`}
                className="group flex items-start justify-between gap-3 rounded-[var(--radius-container)] border border-border bg-surface p-4 transition-colors hover:border-brand/50"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <Building2
                    className="mt-0.5 size-4 shrink-0 text-ink-soft group-hover:text-brand"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink group-hover:text-brand">
                      {otherTitle}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-ink-soft">
                      {other.campusLocation}
                    </p>
                    <p className="mt-1 font-mono text-xs tabular-nums text-ink-soft">
                      {t.schoolsDirectory.distanceAway(distanceKm)}
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="mt-0.5 size-4 shrink-0 text-ink-soft transition-transform group-hover:translate-x-0.5 group-hover:text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
