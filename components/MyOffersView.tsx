'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { Locale } from '../lib/ridemate-rules';
import {
  formatRideDate,
  formatRideTime24,
  type Translations,
} from '../lib/i18n';
import type { RideOffer } from './types';

export function MyOffersView({
  offers,
  loading,
  locale,
  t,
  onPublishClick,
  onEditOffer,
  onToggleStatus,
  onDeleteOffer,
}: {
  offers: RideOffer[];
  loading: boolean;
  locale: Locale;
  t: Translations;
  onPublishClick: () => void;
  onEditOffer: (offer: RideOffer) => void;
  onToggleStatus: (offer: RideOffer) => Promise<void>;
  onDeleteOffer: (offerId: number) => Promise<void>;
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
            {t.myOffers.heading}
          </h1>
          <p className="text-sm text-ink-soft mt-1">{t.myOffers.subheading}</p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onPublishClick}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {t.nav.postOffer}
        </motion.button>
      </div>

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-28 rounded-xl border border-border bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : offers.length === 0 ? (
        <div className="bg-surface border border-border rounded-2xl p-10 text-center max-w-xl mx-auto shadow-xs">
          <h2 className="font-display text-lg font-semibold text-ink">
            {t.myOffers.emptyTitle}
          </h2>
          <p className="text-sm text-ink-soft mt-2">{t.myOffers.emptyBody}</p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onPublishClick}
            className="mt-6 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {t.nav.postOffer}
          </motion.button>
        </div>
      ) : (
        <div className="divide-y divide-border bg-surface border border-border rounded-2xl overflow-hidden shadow-xs">
          {offers.map((offer) => {
            const isExpired = offer.status === 'expired';
            const isFull = offer.status === 'full';
            return (
              <article
                key={offer.id}
                className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono tabular-nums text-ink-soft">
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
                    <span
                      className={`font-sans font-semibold ${
                        offer.status === 'open'
                          ? 'text-success'
                          : offer.status === 'full'
                            ? 'text-warning'
                            : 'text-ink-soft'
                      }`}
                    >
                      {t.offers.status[offer.status]}
                    </span>
                  </div>

                  <h2 className="font-display text-base sm:text-lg font-semibold text-ink">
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

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!isExpired && (
                    <>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        disabled={busyId === offer.id}
                        onClick={async () => {
                          setBusyId(offer.id);
                          try {
                            await onToggleStatus(offer);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        aria-label={`${isFull ? t.myOffers.reopenOffer : t.myOffers.markFull} — ${offer.departure}`}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-ink bg-surface-muted/70 hover:bg-surface-muted border border-border rounded-lg transition-colors whitespace-nowrap"
                      >
                        {isFull ? (
                          <RotateCcw className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-brand" />
                        )}
                        {isFull ? t.myOffers.reopenOffer : t.myOffers.markFull}
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onEditOffer(offer)}
                        aria-label={`${t.myOffers.editOffer} — ${offer.departure}`}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted border border-border rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {t.myOffers.editOffer}
                      </motion.button>
                    </>
                  )}

                  {confirmDeleteId === offer.id ? (
                    <div className="flex items-center gap-2">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        disabled={busyId === offer.id}
                        onClick={async () => {
                          setBusyId(offer.id);
                          try {
                            await onDeleteOffer(offer.id);
                            setConfirmDeleteId(null);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-white bg-danger hover:opacity-90 rounded-lg transition-opacity whitespace-nowrap"
                      >
                        {t.myOffers.confirmDelete}
                      </motion.button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[44px] px-3 py-2 text-xs font-medium text-ink-soft hover:bg-surface-muted rounded-lg"
                      >
                        {t.myOffers.cancel}
                      </button>
                    </div>
                  ) : (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setConfirmDeleteId(offer.id)}
                      aria-label={`${t.myOffers.deleteOffer} — ${offer.departure}`}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-danger hover:bg-danger/10 border border-border rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t.myOffers.deleteOffer}
                    </motion.button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
