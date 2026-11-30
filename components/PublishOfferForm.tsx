'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  LogIn,
  MapPin,
  Minus,
  Plus,
  Route,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  MAX_DESCRIPTION_LENGTH,
  RIDE_PREFERENCE_KEYS,
  validateOfferInput,
  type Locale,
} from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';
import { fetchRealRoadRoute } from '../lib/route-client';
import { EDITORIAL_EASE, STEP_SLIDE_VARIANTS } from '../lib/motion-presets';
import type { RideOffer, UserProfile } from './types';
import { LocationAutocompleteField } from './MapsWorkspace';

const PREF_LABELS: Record<Locale, Record<string, string>> = {
  fr: {
    non_fumeur: 'Non-fumeur',
    bagages: 'Espace bagages',
    musique_calme: 'Musique calme',
    detour_flexible: 'Détour flexible',
    ponctuel: 'Départ ponctuel',
  },
  en: {
    non_fumeur: 'Non-smoking',
    bagages: 'Trunk space',
    musique_calme: 'Calm music',
    detour_flexible: 'Flexible pickup',
    ponctuel: 'Punctual departure',
  },
};

function toLocalDateStr(iso?: string): string {
  if (!iso) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const yyyy = tomorrow.getFullYear();
    const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
    const dd = String(tomorrow.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  const d = new Date(iso);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toLocalTimeStr(iso?: string): string {
  if (!iso) return '08:00';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode_failed'));
      img.onload = () => {
        const maxWidth = 960;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('canvas_unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function PublishOfferForm({
  currentUser,
  editingOffer,
  prefillRoute,
  locale,
  t,
  mapsApiKey,
  onSubmit,
  onCancel,
  onOpenAuth,
  onPilotSignIn,
  onViewMyOffers,
  onViewAllOffers,
}: {
  currentUser: UserProfile | null;
  editingOffer: RideOffer | null;
  prefillRoute?: {
    departure: string;
    destination: string;
    departureLat: number | null;
    departureLng: number | null;
    destinationLat: number | null;
    destinationLng: number | null;
  } | null;
  locale: Locale;
  t: Translations;
  mapsApiKey: string;
  onSubmit: (payload: {
    id?: number;
    departure: string;
    destination: string;
    departureLat: number | null;
    departureLng: number | null;
    destinationLat: number | null;
    destinationLng: number | null;
    departureTime: string;
    seats: number;
    description: string;
    vehicleModel: string;
    vehicleColor: string;
    photoUrl: string | null;
    ridePreferences: string[];
  }) => Promise<void>;
  onCancel: () => void;
  onOpenAuth?: (mode: 'signin' | 'signup') => void;
  onPilotSignIn?: () => Promise<void>;
  onViewMyOffers?: () => void;
  onViewAllOffers?: () => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [direction, setDirection] = useState(1);

  const [departure, setDeparture] = useState(
    editingOffer?.departure ?? prefillRoute?.departure ?? ''
  );
  const [departureLat, setDepartureLat] = useState<number | null>(
    editingOffer?.departureLat ?? prefillRoute?.departureLat ?? null
  );
  const [departureLng, setDepartureLng] = useState<number | null>(
    editingOffer?.departureLng ?? prefillRoute?.departureLng ?? null
  );

  const [destination, setDestination] = useState(
    editingOffer?.destination ?? prefillRoute?.destination ?? ''
  );
  const [destinationLat, setDestinationLat] = useState<number | null>(
    editingOffer?.destinationLat ?? prefillRoute?.destinationLat ?? null
  );
  const [destinationLng, setDestinationLng] = useState<number | null>(
    editingOffer?.destinationLng ?? prefillRoute?.destinationLng ?? null
  );

  const [dateStr, setDateStr] = useState(
    toLocalDateStr(editingOffer?.departureTime)
  );
  const [timeStr, setTimeStr] = useState(
    toLocalTimeStr(editingOffer?.departureTime)
  );
  const [seats, setSeats] = useState(
    editingOffer?.seats ?? currentUser?.defaultSeats ?? 3
  );
  const [description, setDescription] = useState(
    editingOffer?.description ?? ''
  );

  const [vehicleModel, setVehicleModel] = useState(
    editingOffer?.vehicleModel ?? currentUser?.vehicleModel ?? ''
  );
  const [vehicleColor, setVehicleColor] = useState(
    editingOffer?.vehicleColor ?? currentUser?.vehicleColor ?? ''
  );
  const [photoUrl, setPhotoUrl] = useState<string | null>(
    editingOffer?.photoUrl ?? null
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [ridePreferences, setRidePreferences] = useState<string[]>(
    editingOffer?.ridePreferences?.length
      ? editingOffer.ridePreferences
      : currentUser?.preferredAmenities?.length
        ? currentUser.preferredAmenities
        : ['non_fumeur', 'ponctuel']
  );

  const [routeEstimate, setRouteEstimate] = useState<{
    distanceKm: number;
    durationMinutes: number;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live calibrated route ETA estimation whenever A & B are filled
  useEffect(() => {
    if (departure.trim().length < 3 || destination.trim().length < 3) {
      queueMicrotask(() => setRouteEstimate(null));
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void fetchRealRoadRoute({
        originLabel: departure,
        destinationLabel: destination,
        originLat: departureLat,
        originLng: departureLng,
        destinationLat: destinationLat,
        destinationLng: destinationLng,
      }).then((r) => {
        if (!active || !r) return;
        setRouteEstimate({
          distanceKm: r.distanceKm,
          durationMinutes: r.durationMinutes,
        });
      });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    departure,
    destination,
    departureLat,
    departureLng,
    destinationLat,
    destinationLng,
  ]);

  // Guest-friendly gate leading cleanly into the dedicated Auth page
  if (!currentUser) {
    return (
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-surface border border-border rounded-3xl p-7 sm:p-10 space-y-6 shadow-xs">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {locale === 'fr'
                  ? 'Publier une offre de covoiturage'
                  : 'Publish a campus carpool offer'}
              </h1>
              <p className="text-sm text-ink-soft leading-relaxed max-w-[60ch]">
                {locale === 'fr'
                  ? 'Connectez-vous ou complétez votre inscription étudiante pour publier vos places libres en 4 étapes guidées.'
                  : 'Sign in or complete your student registration to publish empty seats in 4 guided steps.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {onOpenAuth && (
              <>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onOpenAuth('signup')}
                  className="min-h-[46px] px-6 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl inline-flex items-center gap-2 transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{locale === 'fr' ? 'S’inscrire' : 'Sign up'}</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onOpenAuth('signin')}
                  className="min-h-[46px] px-5 py-2.5 text-sm font-semibold text-ink bg-bg border border-border hover:border-brand rounded-xl inline-flex items-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4 text-brand" />
                  <span>{t.nav.signIn}</span>
                </motion.button>
              </>
            )}
            {onPilotSignIn && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => void onPilotSignIn()}
                className="min-h-[46px] px-5 py-2.5 text-sm font-semibold text-ink bg-surface-muted hover:bg-border/60 rounded-xl inline-flex items-center gap-2 transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-brand" />
                <span>{t.auth.pilotQuickLabel}</span>
              </motion.button>
            )}
          </div>
        </div>
      </section>
    );
  }

  const goStep = (next: 1 | 2 | 3 | 4 | 5) => {
    setError(null);
    if (next > step) {
      if (step === 1 && (!departure.trim() || !destination.trim())) {
        setError(
          locale === 'fr'
            ? 'Veuillez indiquer un point de départ et une destination.'
            : 'Please enter both a departure point and a destination.'
        );
        return;
      }
      if (step === 2) {
        const dt = new Date(`${dateStr}T${timeStr}`);
        if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
          setError(t.publish.errors.must_be_future);
          return;
        }
      }
    }
    setDirection(next >= step ? 1 : -1);
    setStep(next);
  };

  const togglePreference = (key: string) => {
    setRidePreferences((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    if (!file.type.startsWith('image/')) {
      setPhotoError(
        locale === 'fr'
          ? 'Veuillez sélectionner une image (JPG, PNG ou WebP).'
          : 'Please choose an image file (JPG, PNG, or WebP).'
      );
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoUrl(compressed);
    } catch {
      setPhotoError(
        locale === 'fr'
          ? 'Impossible de lire cette image.'
          : 'Could not process this image.'
      );
    }
  };

  const handleFinalPublish = async () => {
    setError(null);
    const localDateTime = new Date(`${dateStr}T${timeStr}`);
    const isoString = Number.isNaN(localDateTime.getTime())
      ? ''
      : localDateTime.toISOString();

    const validation = validateOfferInput({
      departure,
      destination,
      departureTime: isoString,
      seats,
      description,
    });

    if (!validation.valid) {
      const firstErrKey = Object.values(validation.errors)[0];
      setError(
        (firstErrKey && t.publish.errors[firstErrKey]) || t.common.errorGeneric
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        id: editingOffer?.id,
        departure: departure.trim(),
        destination: destination.trim(),
        departureLat,
        departureLng,
        destinationLat,
        destinationLng,
        departureTime: isoString,
        seats,
        description: description.trim(),
        vehicleModel: vehicleModel.trim(),
        vehicleColor: vehicleColor.trim(),
        photoUrl,
        ridePreferences,
      });
      setDirection(1);
      setStep(5);
    } catch {
      setError(t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  const stepLabels =
    locale === 'fr'
      ? ['1. Itinéraire', '2. Horaire', '3. Véhicule', '4. Aperçu']
      : ['1. Route', '2. Schedule', '3. Vehicle', '4. Preview'];

  const progressPercent = step === 5 ? 100 : step * 25;

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {step < 5 ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onCancel}
            className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.publish.cancelButton}</span>
          </motion.button>
        ) : (
          <div />
        )}
        <span className="font-mono text-xs text-ink-soft tabular-nums">
          {editingOffer ? t.publish.editHeading : t.publish.heading}
        </span>
      </div>

      {/* Stepper Bar */}
      {step < 5 && (
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-2 text-xs">
            {stepLabels.map((lbl, idx) => {
              const num = (idx + 1) as 1 | 2 | 3 | 4;
              const active = step === num;
              const done = step > num;
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => {
                    if (num < step) goStep(num);
                  }}
                  className={`text-left font-semibold truncate transition-colors ${
                    active
                      ? 'text-brand'
                      : done
                        ? 'text-success'
                        : 'text-ink-soft'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
          <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
            <motion.div
              className="h-full bg-brand rounded-full"
              initial={false}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
            />
          </div>
        </div>
      )}

      <AnimatePresence mode="wait" custom={direction}>
        {/* STEP 1: Route A -> B */}
        {step === 1 && (
          <motion.div
            key="publish-step-1"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-6 sm:p-9 space-y-6 shadow-xs"
          >
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {locale === 'fr'
                  ? 'Quel est votre itinéraire ?'
                  : 'What is your route?'}
              </h1>
              <p className="text-sm text-ink-soft mt-1">
                {locale === 'fr'
                  ? 'Indiquez un point de rencontre public (station de métro, stationnement incitatif) et le campus visé.'
                  : 'Enter a safe public pickup spot (metro station, park-and-ride) and your destination campus.'}
              </p>
            </div>

            <div className="space-y-4">
              <LocationAutocompleteField
                id="publish-departure"
                label={t.publish.departureLabel}
                value={departure}
                placeholder={t.publish.departurePlaceholder}
                mapsApiKey={mapsApiKey}
                quickPickLabel={t.publish.campusQuickPick}
                onChange={(val, lat, lng) => {
                  setDeparture(val);
                  setDepartureLat(lat);
                  setDepartureLng(lng);
                }}
              />

              <LocationAutocompleteField
                id="publish-destination"
                label={t.publish.destinationLabel}
                value={destination}
                placeholder={t.publish.destinationPlaceholder}
                mapsApiKey={mapsApiKey}
                quickPickLabel={t.publish.campusQuickPick}
                onChange={(val, lat, lng) => {
                  setDestination(val);
                  setDestinationLat(lat);
                  setDestinationLng(lng);
                }}
              />
            </div>

            {routeEstimate && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 rounded-2xl bg-bg border border-border flex items-center justify-between gap-3 text-xs"
              >
                <span className="inline-flex items-center gap-2 font-semibold text-ink">
                  <Route className="w-4 h-4 text-brand" />
                  <span>
                    {locale === 'fr'
                      ? 'Itinéraire OpenStreetMap calibré Montréal'
                      : 'Calibrated OpenStreetMap route'}
                  </span>
                </span>
                <span className="font-mono font-bold text-brand tabular-nums">
                  ~{routeEstimate.durationMinutes} min · {routeEstimate.distanceKm} km
                </span>
              </motion.div>
            )}

            {error && (
              <p
                role="alert"
                className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs font-medium text-danger"
              >
                {error}
              </p>
            )}

            <div className="flex justify-end pt-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => goStep(2)}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <span>
                  {locale === 'fr'
                    ? 'Horaire et places'
                    : 'Schedule & seats'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* STEP 2: Schedule & Seats */}
        {step === 2 && (
          <motion.div
            key="publish-step-2"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-6 sm:p-9 space-y-6 shadow-xs"
          >
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {locale === 'fr'
                  ? 'Quand partez-vous et combien de places ?'
                  : 'When do you leave & how many seats?'}
              </h1>
              <p className="text-sm text-ink-soft mt-1">
                {departure} → {destination}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="publish-date"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand" />
                    {t.publish.dateLabel}
                  </span>
                </label>
                <input
                  id="publish-date"
                  type="date"
                  required
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 text-sm font-mono rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="publish-time"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-brand" />
                    {t.publish.timeLabel}
                  </span>
                </label>
                <input
                  id="publish-time"
                  type="time"
                  required
                  value={timeStr}
                  onChange={(e) => setTimeStr(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 text-sm font-mono rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                />
              </div>
            </div>

            {/* Tactile Seats Stepper */}
            <div className="p-5 rounded-2xl border border-border bg-bg flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {t.publish.seatsLabel}
                </p>
                <p className="text-xs text-ink-soft">
                  {locale === 'fr'
                    ? 'Entre 1 et 6 places passagers disponibles'
                    : 'Between 1 and 6 available passenger seats'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  disabled={seats <= 1}
                  onClick={() => setSeats((n) => Math.max(1, n - 1))}
                  aria-label="Réduire les places"
                  className="w-10 h-10 rounded-xl border border-border bg-surface hover:border-brand disabled:opacity-40 flex items-center justify-center text-ink"
                >
                  <Minus className="w-4 h-4" />
                </motion.button>
                <span className="font-mono text-xl font-bold text-ink tabular-nums w-8 text-center">
                  {seats}
                </span>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  disabled={seats >= 6}
                  onClick={() => setSeats((n) => Math.min(6, n + 1))}
                  aria-label="Augmenter les places"
                  className="w-10 h-10 rounded-xl border border-border bg-surface hover:border-brand disabled:opacity-40 flex items-center justify-center text-ink"
                >
                  <Plus className="w-4 h-4" />
                </motion.button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs font-medium text-danger"
              >
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-3 pt-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => goStep(1)}
                className="min-h-[46px] px-4 py-2 text-sm font-semibold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{locale === 'fr' ? 'Retour' : 'Back'}</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => goStep(3)}
                className="min-h-[48px] px-6 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl inline-flex items-center gap-2 transition-colors"
              >
                <span>
                  {locale === 'fr' ? 'Véhicule et confort' : 'Vehicle & comfort'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* STEP 3: Vehicle, Preferences, Notes & Optional Photo */}
        {step === 3 && (
          <motion.div
            key="publish-step-3"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-6 sm:p-9 space-y-6 shadow-xs"
          >
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {locale === 'fr'
                  ? 'Détails du véhicule et ambiance'
                  : 'Vehicle details & onboard comfort'}
              </h1>
              <p className="text-sm text-ink-soft mt-1">
                {locale === 'fr'
                  ? 'Aidez vos covoitureurs à vous reconnaître facilement au point de rencontre.'
                  : 'Help classmates spot your car easily at the pickup hub.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="publish-vehicle-model"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  {locale === 'fr'
                    ? 'Modèle du véhicule'
                    : 'Vehicle make & model'}
                </label>
                <input
                  id="publish-vehicle-model"
                  type="text"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="Ex. Toyota Corolla 2021, Mazda 3"
                  className="w-full min-h-[46px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="publish-vehicle-color"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  {locale === 'fr' ? 'Couleur' : 'Color'}
                </label>
                <input
                  id="publish-vehicle-color"
                  type="text"
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  placeholder={locale === 'fr' ? 'Ex. Bleu nuit' : 'e.g. Midnight Blue'}
                  className="w-full min-h-[46px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                />
              </div>
            </div>

            {/* Preferences */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-ink">
                {locale === 'fr'
                  ? 'Conditions du trajet'
                  : 'Ride preferences'}
              </p>
              <div className="flex flex-wrap gap-2">
                {RIDE_PREFERENCE_KEYS.map((pref) => {
                  const active = ridePreferences.includes(pref);
                  return (
                    <motion.button
                      key={pref}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => togglePreference(pref)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                        active
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border bg-bg text-ink-soft hover:text-ink'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                      <span>{PREF_LABELS[locale][pref] || pref}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="publish-description"
                  className="font-semibold text-ink"
                >
                  {t.publish.descriptionLabel}
                </label>
                <span className="font-mono text-ink-soft tabular-nums">
                  {description.length} / {MAX_DESCRIPTION_LENGTH}
                </span>
              </div>
              <textarea
                id="publish-description"
                rows={3}
                maxLength={MAX_DESCRIPTION_LENGTH}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.publish.descriptionPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
              />
            </div>

            {/* Optional Photo */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">
                  {locale === 'fr'
                    ? 'Photo du véhicule ou du point de rencontre (optionnel)'
                    : 'Vehicle or pickup spot photo (optional)'}
                </span>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl(null)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-danger hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{locale === 'fr' ? 'Retirer' : 'Remove'}</span>
                  </button>
                )}
              </div>

              {photoUrl ? (
                <div className="rounded-2xl overflow-hidden border border-border max-h-48">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoUrl}
                    alt="Aperçu du trajet"
                    className="w-full h-44 object-cover"
                  />
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 min-h-[52px] px-4 py-3 rounded-2xl border border-dashed border-border bg-bg hover:border-brand text-xs font-semibold text-ink-soft hover:text-ink cursor-pointer transition-colors">
                  <Camera className="w-4 h-4 text-brand" />
                  <span>
                    {locale === 'fr'
                      ? 'Ajouter une photo (JPG / PNG)'
                      : 'Add a photo (JPG / PNG)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
              {photoError && (
                <p role="alert" className="text-xs text-danger">
                  {photoError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => goStep(2)}
                className="min-h-[46px] px-4 py-2 text-sm font-semibold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{locale === 'fr' ? 'Retour' : 'Back'}</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => goStep(4)}
                className="min-h-[48px] px-6 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl inline-flex items-center gap-2 transition-colors"
              >
                <span>
                  {locale === 'fr'
                    ? 'Voir l’aperçu final'
                    : 'Review live preview'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* STEP 4: Full Preview & Publish */}
        {step === 4 && (
          <motion.div
            key="publish-step-4"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-6 sm:p-9 space-y-6 shadow-xs"
          >
            <div>
              <span className="text-xs font-semibold text-brand inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-highlight" />
                <span>
                  {locale === 'fr'
                    ? 'Aperçu avant publication'
                    : 'Pre-publish preview'}
                </span>
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink mt-1">
                {locale === 'fr'
                  ? 'Vérifiez votre annonce de covoiturage'
                  : 'Review your carpool listing'}
              </h1>
            </div>

            {/* Live Preview Card */}
            <div className="p-6 rounded-2xl bg-bg border border-border space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-ink-soft tabular-nums">
                <span className="font-semibold text-brand">
                  {dateStr} · {timeStr}
                </span>
                <span className="font-semibold text-ink">
                  {seats} {locale === 'fr' ? 'places' : 'seats'}
                  {routeEstimate
                    ? ` · ~${routeEstimate.durationMinutes} min · ${routeEstimate.distanceKm} km`
                    : ''}
                </span>
              </div>

              <p className="font-display text-xl sm:text-2xl font-semibold text-ink">
                {departure} → {destination}
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs text-ink-soft">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <Car className="w-4 h-4 text-brand" />
                  <span>
                    {vehicleModel ||
                      (locale === 'fr'
                        ? 'Véhicule confirmé en chat'
                        : 'Vehicle confirmed in chat')}
                    {vehicleColor ? ` · ${vehicleColor}` : ''}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-highlight" />
                  <span>{currentUser.schoolName ?? 'Campus'}</span>
                </span>
              </div>

              {description && (
                <p className="text-sm text-ink leading-relaxed pt-2 border-t border-border">
                  {description}
                </p>
              )}

              {ridePreferences.length > 0 && (
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-soft pt-1">
                  {ridePreferences.map((p) => (
                    <span key={p} className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                      <span>{PREF_LABELS[locale][p] || p}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <p className="text-xs text-ink-soft leading-relaxed">
              {t.publish.costSharingBanner}
            </p>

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
                onClick={() => goStep(3)}
                className="min-h-[46px] px-4 py-2 text-sm font-semibold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{locale === 'fr' ? 'Modifier' : 'Edit'}</span>
              </motion.button>

              <motion.button
                type="button"
                disabled={submitting}
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => void handleFinalPublish()}
                className="min-h-[48px] px-7 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-xl inline-flex items-center gap-2 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {submitting
                    ? t.common.loading
                    : editingOffer
                      ? t.publish.saveChangesButton
                      : t.publish.submitButton}
                </span>
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* STEP 5: Animated Publish Confirmation Screen */}
        {step === 5 && (
          <motion.div
            key="publish-step-5"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.32, ease: EDITORIAL_EASE }}
            className="rounded-3xl border border-border bg-surface p-8 sm:p-11 text-center space-y-6 shadow-xs"
          >
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 20 }}
              className="w-16 h-16 mx-auto rounded-2xl bg-success/12 text-success flex items-center justify-center"
            >
              <CheckCircle2 className="w-9 h-9" />
            </motion.div>

            <div className="space-y-2 max-w-lg mx-auto">
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink">
                {editingOffer
                  ? locale === 'fr'
                    ? 'Votre offre a été mise à jour !'
                    : 'Your offer has been updated!'
                  : locale === 'fr'
                    ? 'Votre trajet est maintenant en ligne !'
                    : 'Your ride is now live!'}
              </h1>
              <p className="text-sm text-ink-soft leading-relaxed">
                {departure} → {destination} · {dateStr} · {timeStr}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => (onViewMyOffers ? onViewMyOffers() : onCancel())}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold transition-colors"
              >
                {locale === 'fr' ? 'Voir mes offres' : 'View my rides'}
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() =>
                  onViewAllOffers ? onViewAllOffers() : onCancel()
                }
                className="min-h-[48px] px-5 py-2.5 rounded-xl border border-border bg-surface hover:border-brand text-ink text-sm font-semibold transition-colors"
              >
                {locale === 'fr'
                  ? 'Retour au tableau des offres'
                  : 'Back to all rides'}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
