'use client';

import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  MessageSquare,
  Route,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';
import type { Locale } from '../lib/ridemate-rules';
import { formatRideDate, formatRideTime24 } from '../lib/i18n';
import { getDriverTrackRecord } from '../lib/driver-track-record';
import type {
  DriverReview,
  PublicAuthor,
  RideOffer,
  UserProfile,
} from './types';

function StarRow({
  rating,
  size = 'sm',
}: {
  rating: number;
  size?: 'sm' | 'md';
}) {
  const rounded = Math.round(rating);
  const iconCls = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  return (
    <span
      className="inline-flex items-center gap-0.5 text-highlight"
      aria-label={`${rating.toFixed(1)} / 5`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${iconCls} ${
            n <= rounded ? 'fill-current text-highlight' : 'text-border'
          }`}
        />
      ))}
    </span>
  );
}

export function DriverProfileView({
  driver,
  allOffers,
  currentUser,
  customReviews,
  locale,
  onBack,
  onSelectOffer,
  onAddReview,
}: {
  driver: PublicAuthor;
  allOffers: RideOffer[];
  currentUser: UserProfile | null;
  customReviews: DriverReview[];
  locale: Locale;
  onBack: () => void;
  onSelectOffer: (offer: RideOffer) => void;
  onAddReview: (review: DriverReview) => void;
}) {
  const trackRecord = useMemo(
    () => getDriverTrackRecord(driver, allOffers, locale, customReviews),
    [driver, allOffers, locale, customReviews]
  );

  const upcomingOffers = useMemo(
    () =>
      allOffers.filter(
        (o) => o.authorId === driver.id && o.status === 'open'
      ),
    [allOffers, driver.id]
  );

  const [selectedStars, setSelectedStars] = useState(5);
  const [hoverStars, setHoverStars] = useState<number | null>(null);
  const [reviewerName, setReviewerName] = useState(
    currentUser?.firstName ?? ''
  );
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const initials = trackRecord.firstName.slice(0, 2).toUpperCase();

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedComment = comment.trim();
    if (!cleanedComment) return;

    const newReview: DriverReview = {
      id: `rev-user-${Date.now()}`,
      driverId: trackRecord.driverId,
      reviewerName:
        reviewerName.trim() ||
        currentUser?.firstName ||
        (locale === 'fr' ? 'Étudiant campus' : 'Campus student'),
      reviewerSchool:
        currentUser?.schoolName || trackRecord.schoolName || 'Campus Québec',
      rating: selectedStars,
      comment: cleanedComment,
      corridor: upcomingOffers[0]
        ? `${upcomingOffers[0].departure} → ${upcomingOffers[0].destination}`
        : `${trackRecord.schoolName}`,
      createdAt: locale === 'fr' ? 'À l’instant' : 'Just now',
    };

    onAddReview(newReview);
    setComment('');
    setSubmitted(true);
    window.setTimeout(() => setSubmitted(false), 3500);
  };

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <motion.button
          type="button"
          whileHover={{ x: -2 }}
          whileTap={{ scale: 0.97 }}
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>
            {locale === 'fr' ? 'Retour aux offres' : 'Back to rides'}
          </span>
        </motion.button>

        <span className="text-xs font-medium text-success inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            {locale === 'fr'
              ? 'Profil public vérifié · Accessible sans compte'
              : 'Verified public profile · Open without login'}
          </span>
        </span>
      </div>

      {/* Main Driver Header Card */}
      <div className="bg-surface border border-border rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-brand text-brand-fg font-display font-semibold text-xl flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
                  {trackRecord.firstName}
                </h1>
                {trackRecord.emailVerified && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-success bg-success/10 border border-success/30 px-2.5 py-0.5 rounded-md">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {locale === 'fr'
                        ? 'Étudiant vérifié'
                        : 'Verified student'}
                    </span>
                  </span>
                )}
              </div>
              <p className="text-sm text-ink-soft">
                {trackRecord.schoolName} ·{' '}
                {locale === 'fr'
                  ? `Membre depuis ${trackRecord.memberSince}`
                  : `Member since ${trackRecord.memberSince}`}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <StarRow rating={trackRecord.rating} size="md" />
                <span className="text-sm font-semibold text-ink font-mono tabular-nums">
                  {trackRecord.rating.toFixed(1)}
                </span>
                <span className="text-xs text-ink-soft">
                  ({trackRecord.reviewCount}{' '}
                  {locale === 'fr' ? 'avis vérifiés' : 'verified reviews'})
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-xs text-ink bg-surface-muted/70 border border-border rounded-xl px-4 py-3">
            <Car className="w-4 h-4 text-brand shrink-0" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-ink-soft font-semibold">
                {locale === 'fr' ? 'Véhicule habituel' : 'Primary vehicle'}
              </p>
              <p className="text-sm font-semibold text-ink">
                {trackRecord.vehicleSummary}
              </p>
            </div>
          </div>
        </div>

        <p className="text-sm text-ink leading-relaxed max-w-3xl">
          {trackRecord.bio}
        </p>

        {/* Track Record Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-border">
          <div className="p-3.5 rounded-xl bg-surface-muted/60 border border-border">
            <p className="text-xs text-ink-soft">
              {locale === 'fr' ? 'Note moyenne' : 'Average rating'}
            </p>
            <p className="text-xl font-bold text-ink font-mono tabular-nums mt-0.5 flex items-center gap-1.5">
              <span>{trackRecord.rating.toFixed(1)}</span>
              <Star className="w-4 h-4 fill-current text-highlight" />
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-muted/60 border border-border">
            <p className="text-xs text-ink-soft">
              {locale === 'fr' ? 'Trajets complétés' : 'Completed carpools'}
            </p>
            <p className="text-xl font-bold text-ink font-mono tabular-nums mt-0.5">
              {trackRecord.completedRides}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-muted/60 border border-border">
            <p className="text-xs text-ink-soft">
              {locale === 'fr' ? 'Ponctualité' : 'On-time rate'}
            </p>
            <p className="text-xl font-bold text-success font-mono tabular-nums mt-0.5">
              {trackRecord.punctualityPercent}%
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-muted/60 border border-border">
            <p className="text-xs text-ink-soft">
              {locale === 'fr' ? 'Temps de réponse' : 'Avg. response'}
            </p>
            <p className="text-xl font-bold text-ink font-mono tabular-nums mt-0.5">
              ~{trackRecord.avgResponseMinutes} min
            </p>
          </div>
        </div>
      </div>

      {/* Single-Column Content Stack */}
      <div className="space-y-6">
        {/* Active / Upcoming Rides */}
        <div className="bg-surface border border-border rounded-2xl p-6 space-y-4 shadow-xs">
          <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
            <Route className="w-4 h-4 text-brand" />
            <span>
              {locale === 'fr'
                ? `Prochains trajets de ${trackRecord.firstName} (${upcomingOffers.length})`
                : `${trackRecord.firstName}’s upcoming rides (${upcomingOffers.length})`}
            </span>
          </h2>

          {upcomingOffers.length === 0 ? (
            <p className="text-sm text-ink-soft">
              {locale === 'fr'
                ? 'Aucun départ à venir pour le moment. Consultez son historique ci-dessous.'
                : 'No upcoming departures right now. Check their completed history below.'}
            </p>
          ) : (
            <div className="space-y-3">
              {upcomingOffers.map((offer) => (
                <motion.button
                  key={offer.id}
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => onSelectOffer(offer)}
                  className="w-full text-left p-4 rounded-xl border border-border hover:border-brand hover:bg-surface-muted/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-mono tabular-nums text-brand font-semibold">
                      {formatRideDate(offer.departureTime, locale)} ·{' '}
                      {formatRideTime24(offer.departureTime, locale)} ·{' '}
                      <span className="font-sans text-ink">
                        {offer.seats} {locale === 'fr' ? 'places' : 'seats'}
                      </span>
                    </p>
                    <p className="text-sm font-semibold text-ink">
                      {offer.departure} → {offer.destination}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand whitespace-nowrap shrink-0">
                    <span>
                      {locale === 'fr'
                        ? 'Voir & contacter'
                        : 'View & contact'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </motion.button>
              ))}
            </div>
          )}
        </div>

        {/* Past Completed Carpool Track Record */}
        <div className="bg-surface border border-border rounded-2xl p-6 space-y-4 shadow-xs">
          <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
            <Calendar className="w-4 h-4 text-brand" />
            <span>
              {locale === 'fr'
                ? 'Historique récent de covoiturages'
                : 'Recent carpool track record'}
            </span>
          </h2>

          <div className="divide-y divide-border">
            {trackRecord.pastRides.map((ride) => (
              <div
                key={ride.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    {ride.departure}{' '}
                    <span className="text-ink-soft font-normal">→</span>{' '}
                    {ride.destination}
                  </p>
                  <p className="text-xs text-ink-soft flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {ride.dateLabel}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {ride.seatsShared}{' '}
                      {locale === 'fr'
                        ? 'passagers covoiturés'
                        : 'passengers shared'}
                    </span>
                    <span>· {ride.vehicleModel}</span>
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-success shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{locale === 'fr' ? 'Complété' : 'Completed'}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive Leave a Star Rating Card */}
        <div className="bg-surface border border-border rounded-2xl p-6 space-y-4 shadow-xs">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              <Star className="w-4 h-4 fill-current text-highlight" />
              <span>
                {locale === 'fr'
                  ? `Noter un covoiturage avec ${trackRecord.firstName}`
                  : `Rate a carpool with ${trackRecord.firstName}`}
              </span>
            </h2>
            <p className="text-xs text-ink-soft mt-1">
              {locale === 'fr'
                ? 'Aidez les autres étudiants du campus à connaître la fiabilité de ce conducteur.'
                : 'Help fellow students evaluate this driver’s punctuality and comfort.'}
            </p>
          </div>

          <form onSubmit={handleSubmitReview} className="space-y-3">
            <div>
              <p className="text-xs font-medium text-ink-soft mb-1.5">
                {locale === 'fr'
                  ? 'Votre note en étoiles'
                  : 'Your star rating'}
              </p>
              <div
                className="inline-flex items-center gap-1"
                role="radiogroup"
                aria-label={locale === 'fr' ? 'Note en étoiles' : 'Star rating'}
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const filled = star <= (hoverStars ?? selectedStars);
                  return (
                    <motion.button
                      key={star}
                      type="button"
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.9 }}
                      role="radio"
                      aria-checked={selectedStars === star}
                      aria-label={`${star} ${locale === 'fr' ? 'étoiles' : 'stars'}`}
                      onMouseEnter={() => setHoverStars(star)}
                      onMouseLeave={() => setHoverStars(null)}
                      onClick={() => setSelectedStars(star)}
                      className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center hover:bg-surface-muted transition-colors"
                    >
                      <Star
                        className={`w-6 h-6 transition-colors ${
                          filled
                            ? 'fill-current text-highlight'
                            : 'text-border'
                        }`}
                      />
                    </motion.button>
                  );
                })}
                <span className="ml-2 text-xs font-mono font-semibold text-ink">
                  {selectedStars}.0 / 5
                </span>
              </div>
            </div>

            {!currentUser && (
              <div>
                <label
                  htmlFor="review-author-name"
                  className="block text-xs font-medium text-ink-soft mb-1"
                >
                  {locale === 'fr' ? 'Votre prénom' : 'Your first name'}
                </label>
                <input
                  id="review-author-name"
                  type="text"
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder={locale === 'fr' ? 'Ex. Sarah' : 'e.g. Sarah'}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-border bg-bg text-ink placeholder:text-ink-soft/70 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="review-comment"
                className="block text-xs font-medium text-ink-soft mb-1"
              >
                {locale === 'fr' ? 'Votre avis sur le trajet' : 'Your ride review'}
              </label>
              <textarea
                id="review-comment"
                rows={3}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  locale === 'fr'
                    ? 'Ponctualité, conduite, ambiance et communication…'
                    : 'Punctuality, driving comfort, and communication…'
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-bg text-ink placeholder:text-ink-soft/70 resize-none focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
              />
            </div>

            <motion.button
              type="submit"
              whileTap={{ scale: 0.98 }}
              className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl transition-colors"
            >
              {locale === 'fr' ? 'Publier mon évaluation' : 'Submit rating'}
            </motion.button>

            {submitted && (
              <p
                role="status"
                className="text-xs font-medium text-success bg-success/10 border border-success/30 rounded-lg px-3 py-2"
              >
                {locale === 'fr'
                  ? 'Merci ! Votre note a été ajoutée à l’historique du conducteur.'
                  : 'Thank you! Your star rating has been added to this driver’s track record.'}
              </p>
            )}
          </form>
        </div>

        {/* Student Reviews List */}
        <div className="bg-surface border border-border rounded-2xl p-6 space-y-4 shadow-xs">
          <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-brand" />
            <span>
              {locale === 'fr'
                ? `Avis d’étudiants (${trackRecord.reviews.length})`
                : `Student reviews (${trackRecord.reviews.length})`}
            </span>
          </h2>

          <div className="space-y-4 divide-y divide-border">
            {trackRecord.reviews.map((rev) => (
              <div key={rev.id} className="pt-3.5 first:pt-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {rev.reviewerName}
                    </p>
                    <p className="text-[11px] text-ink-soft">
                      {rev.reviewerSchool} · {rev.createdAt}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <StarRow rating={rev.rating} />
                    <span className="text-xs font-mono font-semibold text-ink">
                      {rev.rating.toFixed(1)}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-ink leading-relaxed">
                  « {rev.comment} »
                </p>
                <p className="text-[11px] text-ink-soft font-medium">
                  {rev.corridor}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
