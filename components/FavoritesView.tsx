'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Search,
  Star,
} from 'lucide-react';
import type { Locale } from '../lib/ridemate-rules';
import {
  formatRideDate,
  formatRideTime24,
  type Translations,
} from '../lib/i18n';
import { getQuickDriverRating } from '../lib/driver-track-record';
import type { DriverReview, PublicAuthor, RideOffer } from './types';

export function FavoritesView({
  offers,
  loading,
  locale,
  t,
  customReviews = [],
  onSelectOffer,
  onViewDriver,
  onToggleFavorite,
  onBrowseOffers,
}: {
  offers: RideOffer[];
  loading: boolean;
  locale: Locale;
  t: Translations;
  customReviews?: DriverReview[];
  onSelectOffer: (offer: RideOffer) => void;
  onViewDriver?: (author: PublicAuthor) => void;
  onToggleFavorite: (offer: RideOffer) => Promise<void>;
  onBrowseOffers: () => void;
}) {
  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
            {t.favorites.heading}
          </h1>
          <p className="text-sm text-ink-soft mt-1">{t.favorites.subheading}</p>
        </div>

        {offers.length > 0 && (
          <p className="text-xs font-mono tabular-nums text-ink-soft shrink-0">
            {t.favorites.countLabel(offers.length)}
          </p>
        )}
      </div>

      {loading && offers.length === 0 ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-28 rounded-xl border border-border bg-surface animate-pulse p-5"
            />
          ))}
        </div>
      ) : offers.length === 0 ? (
        <div className="bg-surface border border-border rounded-2xl p-10 text-center max-w-xl mx-auto shadow-xs">
          <Bookmark className="w-7 h-7 text-ink-soft mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-ink">
            {t.favorites.emptyTitle}
          </h2>
          <p className="text-sm text-ink-soft mt-2">{t.favorites.emptyBody}</p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onBrowseOffers}
            className="mt-6 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl transition-colors whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            {t.favorites.emptyCta}
          </motion.button>
        </div>
      ) : (
        <div className="divide-y divide-border bg-surface border border-border rounded-2xl overflow-hidden shadow-xs">
          {offers.map((offer) => {
            const isOpen = offer.status === 'open';
            const quickRating = getQuickDriverRating(
              offer.author,
              customReviews
            );
            return (
              <article
                key={offer.id}
                className="p-5 sm:p-6 hover:bg-surface-muted/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-soft font-mono tabular-nums">
                    <span className="font-semibold text-brand">
                      {formatRideDate(offer.departureTime, locale)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-ink">
                      {formatRideTime24(offer.departureTime, locale)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans text-ink font-medium">
                      {t.offers.seatsLabel(offer.seats)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onViewDriver?.(offer.author)}
                      aria-label={
                        locale === 'fr'
                          ? `Voir le profil public de ${offer.author.firstName}`
                          : `View ${offer.author.firstName}'s public profile`
                      }
                      className="font-sans text-ink hover:text-brand font-medium inline-flex items-center gap-1 underline-offset-2 hover:underline transition-colors"
                    >
                      <span>
                        {offer.author.firstName} ({offer.author.schoolName})
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-highlight font-semibold">
                        <Star className="w-3 h-3 fill-current" />
                        {quickRating.rating.toFixed(1)}
                      </span>
                    </button>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-sans font-semibold ${
                        isOpen ? 'text-success' : 'text-ink-soft'
                      }`}
                    >
                      {t.offers.status[offer.status]}
                    </span>
                  </div>

                  <h2 className="font-display text-base sm:text-lg font-semibold text-ink leading-snug">
                    {offer.departure}{' '}
                    <span className="text-ink-soft font-normal mx-1">→</span>{' '}
                    {offer.destination}
                  </h2>

                  {offer.description && (
                    <p className="text-sm text-ink-soft line-clamp-2 max-w-2xl">
                      {offer.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => void onToggleFavorite(offer)}
                    aria-pressed={true}
                    aria-label={`${t.offers.removeFavorite} — ${offer.departure} → ${offer.destination}`}
                    title={t.offers.removeFavorite}
                    className="min-h-[44px] px-3 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-brand bg-brand/10 hover:bg-brand/15 border border-brand/30 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <BookmarkCheck className="w-4 h-4" />
                    <span className="hidden sm:inline">
                      {t.offers.savedLabel}
                    </span>
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onSelectOffer(offer)}
                    aria-label={`${t.offers.viewDetails} — ${offer.departure} → ${offer.destination}`}
                    className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-ink bg-surface border border-border hover:border-brand hover:text-brand rounded-lg transition-colors whitespace-nowrap"
                  >
                    {t.offers.viewDetails}
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
