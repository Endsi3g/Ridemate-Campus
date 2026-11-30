'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bookmark,
  Calendar,
  Clock,
  Fuel,
  Trash2,
  Users,
} from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Tooltip } from '@/components/Tooltip';
import {
  estimateFuelShareCad,
  estimateOfferDistanceKm,
} from '@/lib/ridemate-rules';
import { formatCadAmount, formatRideDate, formatRideTime24 } from '@/lib/i18n';

export function FavoritesView() {
  const router = useRouter();
  const { t, locale } = useThemeLocale();
  const {
    currentUser,
    favorites,
    toggleFavorite,
    cleanExpiredFavorites,
  } = useRideMateStore();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [cleaning, setCleaning] = useState(false);

  const expiredCount = useMemo(
    () => favorites.filter((o) => o.status === 'expired').length,
    [favorites]
  );

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={t.errors.signInRequiredTitle}
          body={t.favorites.signInToSave}
          actionLabel={t.errors.signInCta}
          onAction={() => router.push('/auth?next=/favorites')}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
            {t.favorites.heading}
          </h1>
          <p className="text-base text-ink-soft">
            {t.favorites.subheading} · {t.favorites.countLabel(favorites.length)}
          </p>
        </div>

        {expiredCount > 0 && (
          <Button
            variant="outline"
            loading={cleaning}
            onClick={async () => {
              setCleaning(true);
              try {
                await cleanExpiredFavorites();
              } finally {
                setCleaning(false);
              }
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t.favorites.cleanExpiredButton} ({expiredCount})
          </Button>
        )}
      </div>

      <div className="mt-8">
        {favorites.length === 0 ? (
          <EmptyState
            variant="first-run"
            title={t.favorites.emptyTitle}
            body={t.favorites.emptyBody}
            actionLabel={t.favorites.emptyCta}
            onAction={() => router.push('/offers')}
          />
        ) : (
          <ul className="space-y-4">
            {favorites.map((offer) => {
              const km = offer.estimatedKm ?? estimateOfferDistanceKm(offer);
              const fuel = estimateFuelShareCad(km);
              const isOpen = offer.status === 'open' && offer.seats > 0;

              return (
                <li
                  key={offer.id}
                  className="relative rounded-[var(--radius-container)] border border-border bg-surface p-6 transition-colors duration-150 hover:border-brand/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 font-mono text-sm tabular-nums text-ink">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Clock className="h-4 w-4 text-brand" aria-hidden="true" />
                        {formatRideTime24(offer.departureTime, locale)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-ink-soft">
                        <Calendar className="h-4 w-4" aria-hidden="true" />
                        {formatRideDate(offer.departureTime, locale)}
                      </span>
                    </div>

                    <div className="relative z-10 flex items-center gap-2">
                      <Badge
                        variant={
                          offer.status === 'open'
                            ? 'success'
                            : offer.status === 'full'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {t.offers.status[offer.status]} ·{' '}
                        {t.offers.seatsLabel(offer.seats)}
                      </Badge>

                      <Tooltip content={t.offers.removeFavorite}>
                        <button
                          type="button"
                          disabled={busyId === offer.id}
                          aria-label={t.offers.removeFavorite}
                          onClick={async () => {
                            setBusyId(offer.id);
                            try {
                              await toggleFavorite(offer.id);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border border-brand bg-brand/10 text-brand transition-colors duration-150 hover:bg-brand/15 disabled:opacity-50"
                        >
                          <Bookmark
                            className="h-4 w-4"
                            fill="currentColor"
                            aria-hidden="true"
                          />
                        </button>
                      </Tooltip>
                    </div>
                  </div>

                  <div className="mt-4 space-y-1">
                    <h2 className="font-sans text-base font-semibold text-ink">
                      <Link
                        href={`/offers/${offer.id}`}
                        className="after:absolute after:inset-0 focus-visible:outline-none"
                      >
                        {offer.departure} → {offer.destination}
                      </Link>
                    </h2>
                    <p className="text-sm text-ink-soft">
                      {offer.author.firstName} · {offer.author.schoolName} ·{' '}
                      {offer.vehicleModel}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <div className="flex items-center gap-4 font-mono text-xs tabular-nums text-ink-soft">
                      <span className="inline-flex items-center gap-1">
                        <Fuel className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.offers.fuelShareLabel(
                          formatCadAmount(fuel.perPassengerCad, locale)
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.offers.seatsLabel(offer.seats)}
                      </span>
                    </div>

                    {isOpen && (
                      <Button
                        variant="outline"
                        size="compact"
                        className="relative z-10"
                        onClick={() =>
                          router.push(`/offers/${offer.id}/contact`)
                        }
                      >
                        {t.offers.requestSeat}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
