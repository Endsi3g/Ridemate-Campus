'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Car,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquare,
  Minus,
  Plus,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  buildPrefilledStarterMessage,
  type Locale,
} from '../lib/ridemate-rules';
import {
  formatRideDate,
  formatRideTime24,
  type Translations,
} from '../lib/i18n';
import { EDITORIAL_EASE, STEP_SLIDE_VARIANTS } from '../lib/motion-presets';
import type { RideOffer, UserProfile } from './types';

export function ContactBookingFlow({
  offer,
  currentUser,
  locale,
  t,
  onBack,
  onSubmitMessage,
  onOpenMessages,
  onBackToOffers,
}: {
  offer: RideOffer;
  currentUser: UserProfile;
  locale: Locale;
  t: Translations;
  onBack: () => void;
  onSubmitMessage: (offer: RideOffer, body: string) => Promise<void>;
  onOpenMessages: () => void;
  onBackToOffers: () => void;
}) {
  const maxSeats = Math.max(1, Math.min(offer.seats || 1, 6));
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState(1);

  const [requestedSeats, setRequestedSeats] = useState(1);
  const meetingSpotOptions = useMemo(
    () =>
      locale === 'fr'
        ? [
            `Point principal : ${offer.departure}`,
            'Entrée de la station de métro la plus proche',
            'Débarcadère public éclairé du pavillon',
          ]
        : [
            `Main pickup: ${offer.departure}`,
            'Nearest metro station entrance',
            'Well-lit campus public drop-off area',
          ],
    [locale, offer.departure]
  );
  const [meetingSpot, setMeetingSpot] = useState(meetingSpotOptions[0]);
  const [safetyAgreed, setSafetyAgreed] = useState(true);

  const defaultStarter = useMemo(() => {
    const base = buildPrefilledStarterMessage(locale, {
      driverFirstName: offer.author.firstName,
      departure: offer.departure,
      destination: offer.destination,
      departureTime: offer.departureTime,
    });
    const seatSuffix =
      locale === 'fr'
        ? ` Je souhaiterais réserver ${requestedSeats} place${requestedSeats > 1 ? 's' : ''} (point de rencontre suggéré : ${meetingSpot}).`
        : ` I would like to request ${requestedSeats} seat${requestedSeats > 1 ? 's' : ''} (suggested pickup: ${meetingSpot}).`;
    return `${base}${seatSuffix}`;
  }, [
    locale,
    offer.author.firstName,
    offer.departure,
    offer.destination,
    offer.departureTime,
    requestedSeats,
    meetingSpot,
  ]);

  const [customMessage, setCustomMessage] = useState<string | null>(null);
  const messageText = customMessage ?? defaultStarter;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goStep = (next: 1 | 2 | 3) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const handleConfirmSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim()) {
      setError(
        locale === 'fr'
          ? 'Veuillez écrire un court message avant d’envoyer.'
          : 'Please write a short message before sending.'
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitMessage(offer, messageText.trim());
      goStep(3);
    } catch {
      setError(t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  const progressPercent = step === 1 ? 35 : step === 2 ? 75 : 100;

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        {step < 3 ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>
              {locale === 'fr' ? 'Retour à l’offre' : 'Back to offer'}
            </span>
          </motion.button>
        ) : (
          <div />
        )}

        <span className="font-mono text-xs text-ink-soft tabular-nums">
          {step === 1
            ? locale === 'fr'
              ? 'Étape 1 / 2 · Place & point de rencontre'
              : 'Step 1 / 2 · Seats & meeting spot'
            : step === 2
              ? locale === 'fr'
                ? 'Étape 2 / 2 · Message au conducteur'
                : 'Step 2 / 2 · Message driver'
              : locale === 'fr'
                ? 'Demande envoyée'
                : 'Request sent'}
        </span>
      </div>

      {/* Animated Progress Track */}
      <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
        <motion.div
          className="h-full bg-brand rounded-full"
          initial={false}
          animate={{ width: `${progressPercent}%` }}
          transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
        />
      </div>

      {/* Compact Linked Ride Summary Strip */}
      <div className="rounded-2xl border border-border bg-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-ink-soft tabular-nums">
            <span className="font-semibold text-brand">
              {formatRideDate(offer.departureTime, locale)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-ink">
              {formatRideTime24(offer.departureTime, locale)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{t.offers.seatsLabel(offer.seats)}</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-ink">
            {offer.departure} → {offer.destination}
          </h2>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 rounded-full bg-brand text-brand-fg font-semibold text-sm flex items-center justify-center">
            {offer.author.firstName.slice(0, 2).toUpperCase()}
          </div>
          <div className="text-xs">
            <p className="font-semibold text-ink">{offer.author.firstName}</p>
            <p className="text-ink-soft">{offer.author.schoolName}</p>
          </div>
        </div>
      </div>

      {/* Animated Multi-Step Content */}
      <AnimatePresence mode="wait" custom={direction}>
        {step === 1 && (
          <motion.div
            key="contact-step-1"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6 shadow-xs"
          >
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {locale === 'fr'
                  ? `Réserver une place avec ${offer.author.firstName}`
                  : `Request a seat with ${offer.author.firstName}`}
              </h1>
              <p className="text-sm text-ink-soft mt-1.5 max-w-[65ch]">
                {locale === 'fr'
                  ? 'Précisez le nombre de places souhaitées et le lieu de rencontre idéal avant d’envoyer votre message privé.'
                  : 'Choose how many seats you need and suggest a safe public meeting spot before messaging the driver.'}
              </p>
            </div>

            {/* Seat Stepper */}
            <div className="p-5 rounded-2xl border border-border bg-bg flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-ink flex items-center gap-2">
                  <Users className="w-4 h-4 text-brand" />
                  <span>
                    {locale === 'fr'
                      ? 'Nombre de places demandées'
                      : 'Seats requested'}
                  </span>
                </p>
                <p className="text-xs text-ink-soft">
                  {locale === 'fr'
                    ? `${maxSeats} place${maxSeats > 1 ? 's' : ''} disponible${maxSeats > 1 ? 's' : ''} dans ${offer.vehicleModel || 'le véhicule'}`
                    : `${maxSeats} seat${maxSeats > 1 ? 's' : ''} available in ${offer.vehicleModel || 'this car'}`}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  disabled={requestedSeats <= 1}
                  onClick={() => setRequestedSeats((n) => Math.max(1, n - 1))}
                  aria-label={
                    locale === 'fr' ? 'Réduire le nombre de places' : 'Decrease seats'
                  }
                  className="w-10 h-10 rounded-xl border border-border bg-surface hover:border-brand disabled:opacity-40 flex items-center justify-center text-ink transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </motion.button>
                <span className="font-mono text-xl font-bold text-ink tabular-nums w-8 text-center">
                  {requestedSeats}
                </span>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  disabled={requestedSeats >= maxSeats}
                  onClick={() =>
                    setRequestedSeats((n) => Math.min(maxSeats, n + 1))
                  }
                  aria-label={
                    locale === 'fr'
                      ? 'Augmenter le nombre de places'
                      : 'Increase seats'
                  }
                  className="w-10 h-10 rounded-xl border border-border bg-surface hover:border-brand disabled:opacity-40 flex items-center justify-center text-ink transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </motion.button>
              </div>
            </div>

            {/* Public Meeting Spot Selector */}
            <div className="space-y-3">
              <p className="text-sm font-semibold text-ink flex items-center gap-2">
                <MapPin className="w-4 h-4 text-brand" />
                <span>
                  {locale === 'fr'
                    ? 'Point de rencontre public suggéré'
                    : 'Suggested public meeting spot'}
                </span>
              </p>
              <div className="grid grid-cols-1 gap-2.5">
                {meetingSpotOptions.map((opt) => {
                  const selected = meetingSpot === opt;
                  return (
                    <motion.button
                      key={opt}
                      type="button"
                      whileTap={{ scale: 0.99 }}
                      onClick={() => {
                        setMeetingSpot(opt);
                        setCustomMessage(null);
                      }}
                      className={`w-full text-left p-4 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                        selected
                          ? 'border-brand bg-brand/5 ring-1 ring-brand'
                          : 'border-border bg-surface hover:border-brand/50'
                      }`}
                    >
                      <span className="text-sm font-medium text-ink">{opt}</span>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          selected
                            ? 'border-brand bg-brand text-brand-fg'
                            : 'border-border'
                        }`}
                      >
                        {selected && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end">
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => goStep(2)}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <span>
                  {locale === 'fr'
                    ? 'Rédiger mon message'
                    : 'Compose my message'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.form
            key="contact-step-2"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            onSubmit={handleConfirmSend}
            className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6 shadow-xs"
          >
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {locale === 'fr'
                  ? `Écrire à ${offer.author.firstName}`
                  : `Message ${offer.author.firstName}`}
              </h1>
              <p className="text-sm text-ink-soft mt-1.5">
                {locale === 'fr'
                  ? `Votre prénom (${currentUser.firstName}) et votre campus seront visibles dans le fil privé. Aucun numéro ni courriel n’est partagé.`
                  : `Your first name (${currentUser.firstName}) and campus will appear in the private chat. Your email and phone stay private.`}
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="contact-flow-message"
                className="block text-sm font-semibold text-ink"
              >
                {locale === 'fr'
                  ? 'Message pré-rempli (modifiable)'
                  : 'Prefilled message (editable)'}
              </label>
              <textarea
                id="contact-flow-message"
                rows={4}
                required
                value={messageText}
                onChange={(e) => setCustomMessage(e.target.value)}
                className="w-full px-4 py-3 text-sm rounded-xl border border-border bg-bg text-ink leading-relaxed focus:border-brand focus:outline-none"
              />
            </div>

            {/* Free Carpooling & Public Meeting Safety Reminder */}
            <label className="flex items-start gap-3 p-4 rounded-xl bg-bg border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={safetyAgreed}
                onChange={(e) => setSafetyAgreed(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[var(--primary)]"
              />
              <span className="text-xs text-ink-soft leading-relaxed">
                <strong className="text-ink">
                  {locale === 'fr'
                    ? 'Engagement covoiturage étudiant gratuit : '
                    : 'Free student carpooling pledge: '}
                </strong>
                {locale === 'fr'
                  ? 'Aucun paiement dans l’application, partage volontaire des frais d’essence uniquement et rencontre dans un lieu public.'
                  : 'No in-app payments, voluntary fuel cost-sharing only, and pickup in a safe public place.'}
              </span>
            </label>

            {error && (
              <p
                role="alert"
                className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs font-medium text-danger"
              >
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => goStep(1)}
                className="min-h-[46px] px-4 py-2 rounded-xl text-sm font-semibold text-ink-soft hover:text-ink hover:bg-surface-muted inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{locale === 'fr' ? 'Retour' : 'Back'}</span>
              </motion.button>

              <motion.button
                type="submit"
                disabled={submitting || !safetyAgreed}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-50 text-brand-fg text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>
                  {submitting
                    ? t.common.loading
                    : locale === 'fr'
                      ? 'Envoyer la demande de place'
                      : 'Send seat request'}
                </span>
              </motion.button>
            </div>
          </motion.form>
        )}

        {step === 3 && (
          <motion.div
            key="contact-step-3"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-8 sm:p-10 text-center space-y-6 shadow-xs"
          >
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 22 }}
              className="w-16 h-16 mx-auto rounded-2xl bg-success/12 text-success flex items-center justify-center"
            >
              <CheckCircle2 className="w-9 h-9" />
            </motion.div>

            <div className="space-y-2 max-w-lg mx-auto">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {locale === 'fr'
                  ? `Votre message a été envoyé à ${offer.author.firstName}`
                  : `Your request was sent to ${offer.author.firstName}`}
              </h1>
              <p className="text-sm text-ink-soft leading-relaxed">
                {locale === 'fr'
                  ? 'La conversation est ouverte dans votre messagerie privée. Vous pourrez y confirmer l’heure exacte et le point de rencontre.'
                  : 'Your private conversation is now open in Messages so you can confirm the exact pickup time and spot.'}
              </p>
            </div>

            <div className="max-w-md mx-auto p-4 rounded-2xl bg-bg border border-border text-left text-xs space-y-2">
              <p className="flex items-center justify-between">
                <span className="text-ink-soft">
                  {locale === 'fr' ? 'Places demandées' : 'Seats requested'}
                </span>
                <span className="font-mono font-semibold text-ink">
                  {requestedSeats}
                </span>
              </p>
              <p className="flex items-center justify-between gap-2">
                <span className="text-ink-soft shrink-0">
                  {locale === 'fr' ? 'Rencontre' : 'Pickup'}
                </span>
                <span className="font-medium text-ink truncate">
                  {meetingSpot}
                </span>
              </p>
              <p className="flex items-center justify-between">
                <span className="text-ink-soft">
                  {locale === 'fr' ? 'Véhicule' : 'Vehicle'}
                </span>
                <span className="font-medium text-ink inline-flex items-center gap-1">
                  <Car className="w-3.5 h-3.5 text-brand" />
                  {offer.vehicleModel || 'Confirmé en chat'}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={onOpenMessages}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                <span>
                  {locale === 'fr'
                    ? 'Ouvrir la conversation'
                    : 'Open conversation'}
                </span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={onBackToOffers}
                className="min-h-[48px] px-5 py-2.5 rounded-xl border border-border bg-surface hover:border-brand text-ink text-sm font-semibold transition-colors"
              >
                {locale === 'fr' ? 'Retour aux offres' : 'Back to offers'}
              </motion.button>
            </div>

            <p className="text-xs text-ink-soft inline-flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-success" />
              <Clock className="w-3.5 h-3.5 text-brand ml-1" />
              <span>
                {locale === 'fr'
                  ? 'Temps de réponse habituel sur le campus : moins de 15 min'
                  : 'Typical campus driver response time: under 15 min'}
              </span>
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
