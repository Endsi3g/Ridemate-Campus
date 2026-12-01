'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeftRight,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Fuel,
  ImagePlus,
  Minus,
  Plus,
  Repeat,
  Trash2,
  Users,
} from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { LocationAutocompleteField } from '@/components/MapsWorkspace';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ProgressSteps } from '@/components/ui/progress-steps';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  estimateFuelShareCad,
  estimateOfferDistanceKm,
  getMontrealDateString,
  MAX_DESCRIPTION_LENGTH,
  MAX_SEATS,
  MIN_SEATS,
  RIDE_PREFERENCE_KEYS,
  validateOfferInput,
  validatePhotoDataUrl,
  type RidePreferenceKey,
  type WeekdayCode,
} from '@/lib/ridemate-rules';
import { formatCadAmount, formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const DRAFT_STORAGE_KEY = 'ridemate_publish_draft_v1';
const WEEKDAYS: WeekdayCode[] = ['mon', 'tue', 'wed', 'thu', 'fri'];

function tomorrowDateInput(): string {
  return getMontrealDateString(new Date(Date.now() + 86_400_000));
}

async function compressImageToSafeDataUrl(file: File): Promise<string> {
  if (file.size > 8_000_000) {
    throw new Error('photo_invalid');
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('photo_invalid'));
        return;
      }
      // Fill white background before JPEG encoding so transparent PNGs never turn black
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      if (!validatePhotoDataUrl(dataUrl).valid) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.55);
      }
      if (!validatePhotoDataUrl(dataUrl).valid) {
        reject(new Error('photo_invalid'));
        return;
      }
      resolve(dataUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('photo_invalid'));
    };
    img.src = objectUrl;
  });
}

export function PublishOfferForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useThemeLocale();
  const { currentUser, sessionReady, myOffers } = useRideMateStore();

  const editId = Number(searchParams.get('edit') ?? '0') || null;
  const duplicateId = Number(searchParams.get('duplicate') ?? '0') || null;
  const prefillOrigin = searchParams.get('origin') ?? '';
  const prefillDest = searchParams.get('destination') ?? '';

  const editingOffer = useMemo(
    () => (editId ? myOffers.find((o) => o.id === editId) ?? null : null),
    [editId, myOffers]
  );
  const duplicatingOffer = useMemo(
    () =>
      duplicateId ? myOffers.find((o) => o.id === duplicateId) ?? null : null,
    [duplicateId, myOffers]
  );

  if (!sessionReady) {
    return (
      <div className="mx-auto max-w-[720px] space-y-6 px-4 py-12 sm:px-6">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={t.errors.signInRequiredTitle}
          body={t.errors.signInRequiredBody}
          actionLabel={t.errors.signInCta}
          onAction={() => router.push('/auth?next=/publish')}
        />
      </div>
    );
  }

  if (editId && !editingOffer) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-results"
          title={t.errors.notFoundTitle}
          body={t.errors.notFoundBody}
          actionLabel={t.myOffers.heading}
          onAction={() => router.push('/my-offers')}
        />
      </div>
    );
  }

  const modeKey = `${currentUser.id}-${editId ? `edit-${editId}` : duplicateId ? `dup-${duplicateId}` : `new-${prefillOrigin}-${prefillDest}`}`;

  return (
    <PublishOfferWizard
      key={modeKey}
      editingOffer={editingOffer}
      duplicatingOffer={duplicatingOffer}
      prefillOrigin={prefillOrigin}
      prefillDest={prefillDest}
      editId={editId}
    />
  );
}

function PublishOfferWizard({
  editingOffer,
  duplicatingOffer,
  prefillOrigin,
  prefillDest,
  editId,
}: {
  editingOffer: import('@/components/types').RideOffer | null;
  duplicatingOffer: import('@/components/types').RideOffer | null;
  prefillOrigin: string;
  prefillDest: string;
  editId: number | null;
}) {
  const router = useRouter();
  const { t, locale } = useThemeLocale();
  const { currentUser, schools, refreshAll } = useRideMateStore();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const source = editingOffer ?? duplicatingOffer;
  const sourceDt = source ? new Date(source.departureTime) : null;
  const initialDate =
    editingOffer && sourceDt && !Number.isNaN(sourceDt.getTime())
      ? getMontrealDateString(sourceDt)
      : tomorrowDateInput();
  const initialTime =
    sourceDt && !Number.isNaN(sourceDt.getTime())
      ? `${String(sourceDt.getHours()).padStart(2, '0')}:${String(sourceDt.getMinutes()).padStart(2, '0')}`
      : '08:00';

  const [step, setStep] = useState(0);
  const [departure, setDeparture] = useState(
    source?.departure ?? prefillOrigin
  );
  const [destination, setDestination] = useState(
    source?.destination ?? prefillDest
  );
  const [depCoords, setDepCoords] = useState<{
    lat: number | null;
    lng: number | null;
  }>({
    lat: source?.departureLat ?? null,
    lng: source?.departureLng ?? null,
  });
  const [destCoords, setDestCoords] = useState<{
    lat: number | null;
    lng: number | null;
  }>({
    lat: source?.destinationLat ?? null,
    lng: source?.destinationLng ?? null,
  });
  const [dateStr, setDateStr] = useState(initialDate);
  const [timeStr, setTimeStr] = useState(initialTime);
  const [seats, setSeats] = useState(
    source ? Math.max(1, source.seats || 3) : (currentUser?.defaultSeats ?? 3)
  );
  const [createReturnTrip, setCreateReturnTrip] = useState(false);
  const [returnTime, setReturnTime] = useState('17:00');
  const [recurrenceDays, setRecurrenceDays] = useState<WeekdayCode[]>(
    source?.recurrenceDays ?? []
  );
  const [vehicleModel, setVehicleModel] = useState(
    source?.vehicleModel ?? currentUser?.vehicleModel ?? ''
  );
  const [vehicleColor, setVehicleColor] = useState(
    source?.vehicleColor ?? currentUser?.vehicleColor ?? ''
  );
  const [ridePreferences, setRidePreferences] = useState<string[]>(
    source?.ridePreferences ?? currentUser?.preferredAmenities ?? ['non_fumeur']
  );
  const [description, setDescription] = useState(source?.description ?? '');
  const [photoUrl, setPhotoUrl] = useState<string | null>(
    source?.photoUrl ?? null
  );
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [draftRestored, setDraftRestored] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [publishedCount, setPublishedCount] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [todayIso] = useState(() => getMontrealDateString(new Date()));

  // Restore saved create-mode draft asynchronously if interrupted (Zeigarnik Effect)
  useEffect(() => {
    if (source || prefillOrigin || prefillDest) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && (parsed.departure || parsed.destination)) {
            setDeparture(parsed.departure ?? '');
            setDestination(parsed.destination ?? '');
            if (parsed.dateStr) setDateStr(parsed.dateStr);
            if (parsed.timeStr) setTimeStr(parsed.timeStr);
            if (parsed.seats) setSeats(parsed.seats);
            setCreateReturnTrip(Boolean(parsed.createReturnTrip));
            if (parsed.returnTime) setReturnTime(parsed.returnTime);
            if (parsed.recurrenceDays) setRecurrenceDays(parsed.recurrenceDays);
            if (parsed.vehicleModel) setVehicleModel(parsed.vehicleModel);
            if (parsed.vehicleColor) setVehicleColor(parsed.vehicleColor);
            if (parsed.ridePreferences)
              setRidePreferences(parsed.ridePreferences);
            if (parsed.description) setDescription(parsed.description);
            setDraftRestored(true);
          }
        }
      } catch {
        // Ignore corrupted draft
      }
    });
    return () => {
      active = false;
    };
  }, [source, prefillOrigin, prefillDest]);

  // Auto-save draft while creating a new offer
  useEffect(() => {
    if (editId || publishedCount !== null) return;
    if (!departure && !destination && !description) return;
    try {
      window.localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          departure,
          destination,
          dateStr,
          timeStr,
          seats,
          createReturnTrip,
          returnTime,
          recurrenceDays,
          vehicleModel,
          vehicleColor,
          ridePreferences,
          description,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    editId,
    publishedCount,
    departure,
    destination,
    dateStr,
    timeStr,
    seats,
    createReturnTrip,
    returnTime,
    recurrenceDays,
    vehicleModel,
    vehicleColor,
    ridePreferences,
    description,
  ]);

  const combinedDepartureIso = useMemo(() => {
    if (!dateStr || !timeStr) return '';
    const dt = new Date(`${dateStr}T${timeStr}:00`);
    return Number.isNaN(dt.getTime()) ? '' : dt.toISOString();
  }, [dateStr, timeStr]);

  const validation = useMemo(
    () =>
      validateOfferInput({
        departure,
        destination,
        departureTime: combinedDepartureIso,
        seats,
        description,
      }),
    [departure, destination, combinedDepartureIso, seats, description]
  );

  const estimatedKm = useMemo(
    () =>
      estimateOfferDistanceKm({
        departure,
        destination,
        departureLat: depCoords.lat,
        departureLng: depCoords.lng,
        destinationLat: destCoords.lat,
        destinationLng: destCoords.lng,
      }),
    [departure, destination, depCoords, destCoords]
  );
  const fuelEstimate = useMemo(
    () => estimateFuelShareCad(estimatedKm),
    [estimatedKm]
  );

  const discardDraft = () => {
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setDeparture('');
    setDestination('');
    setDescription('');
    setDraftRestored(false);
  };

  const handleNextStep = () => {
    if (step === 0) {
      setTouched((prev) => ({ ...prev, departure: true, destination: true }));
      if (validation.errors.departure || validation.errors.destination) return;
    }
    if (step === 1) {
      setTouched((prev) => ({ ...prev, departureTime: true, seats: true }));
      if (validation.errors.departureTime || validation.errors.seats) return;
    }
    const next = Math.min(3, step + 1);
    setStep(next);
    track('publish_step_viewed', { step: next + 1 });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setPhotoError(null);
    if (!file) return;
    try {
      const compressed = await compressImageToSafeDataUrl(file);
      setPhotoUrl(compressed);
    } catch {
      setPhotoError(t.publish.errors.photo_invalid);
    }
  };

  const toggleWeekday = (day: WeekdayCode) => {
    setRecurrenceDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const togglePref = (key: string) => {
    setRidePreferences((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validation.valid) {
      setTouched({
        departure: true,
        destination: true,
        departureTime: true,
        seats: true,
        description: true,
      });
      return;
    }

    setSubmitting(true);
    try {
      if (editingOffer) {
        await api.updateOffer({
          id: editingOffer.id,
          departure,
          destination,
          departureLat: depCoords.lat,
          departureLng: depCoords.lng,
          destinationLat: destCoords.lat,
          destinationLng: destCoords.lng,
          departureTime: combinedDepartureIso,
          seats,
          description,
          vehicleModel,
          vehicleColor,
          photoUrl,
          ridePreferences,
        });
        await refreshAll();
        pushToast({ message: t.profile.savedMessage, variant: 'success' });
        router.push('/my-offers');
      } else {
        const res = await api.createOffer({
          departure,
          destination,
          departureLat: depCoords.lat,
          departureLng: depCoords.lng,
          destinationLat: destCoords.lat,
          destinationLng: destCoords.lng,
          departureTime: combinedDepartureIso,
          seats,
          description,
          vehicleModel,
          vehicleColor,
          photoUrl,
          ridePreferences,
          recurrenceDays,
          createReturnTrip,
          returnTime: createReturnTrip ? returnTime : undefined,
        });
        try {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // Ignore
        }
        await refreshAll();
        track('publish_completed', { count: res.offers.length });
        setPublishedCount(res.offers.length);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setSubmitError(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Permission state if visitor is not signed in
  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={t.errors.signInRequiredTitle}
          body={t.errors.signInRequiredBody}
          actionLabel={t.errors.signInCta}
          onAction={() => router.push('/auth?next=/publish')}
        />
      </div>
    );
  }

  // Peak-End Completion Screen
  if (publishedCount !== null) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
            <CheckCircle2 className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold text-ink">
            {t.publish.doneTitle}
          </h1>
          <p className="mt-2 text-base text-ink">
            {t.publish.doneBody(publishedCount)}
          </p>
          <p className="mt-2 text-sm text-ink-soft">{t.publish.doneNextHint}</p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="touch"
              onClick={() => router.push('/my-offers')}
            >
              {t.publish.viewMyOffersCta}
            </Button>
            <Button
              variant="outline"
              size="touch"
              onClick={() => {
                setPublishedCount(null);
                setStep(0);
                setDeparture('');
                setDestination('');
                setDescription('');
              }}
            >
              {t.publish.publishAnotherCta}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const heading = editingOffer
    ? t.publish.editHeading
    : duplicatingOffer
      ? t.publish.duplicateHeading
      : t.publish.heading;

  return (
    <div className="mx-auto max-w-[720px] px-4 py-8 sm:px-6 lg:py-12">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
          {heading}
        </h1>
        <p className="text-base text-ink-soft">{t.publish.subheading}</p>
      </header>

      {draftRestored && (
        <div
          role="status"
          className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-surface-muted px-4 py-3 text-sm text-ink"
        >
          <span>{t.publish.draftRestored}</span>
          <Button variant="ghost" size="compact" onClick={discardDraft}>
            {t.publish.discardDraft}
          </Button>
        </div>
      )}

      <div className="mt-8">
        <ProgressSteps
          steps={[...t.publish.steps]}
          currentIndex={step}
          onSelectStep={(idx) => setStep(idx)}
          ariaLabel={heading}
        />
      </div>

      {submitError && (
        <div className="mt-6">
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={submitError}
          />
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-8 space-y-8" noValidate>
        {/* STEP 1 — Route (Single-column, onBlur inline validation) */}
        {step === 0 && (
          <div className="space-y-6">
            <LocationAutocompleteField
              id="publish-departure"
              label={t.publish.departureLabel}
              value={departure}
              placeholder={t.publish.departurePlaceholder}
              schools={schools}
              onBlur={() => setTouched((p) => ({ ...p, departure: true }))}
              error={
                touched.departure && validation.errors.departure
                  ? t.publish.errors[validation.errors.departure]
                  : undefined
              }
              onChange={(val, coords) => {
                setDeparture(val);
                if (coords) setDepCoords(coords);
              }}
            />

            <div className="flex justify-end">
              <Button
                variant="ghost"
                size="compact"
                onClick={() => {
                  setDeparture(destination);
                  setDestination(departure);
                  setDepCoords(destCoords);
                  setDestCoords(depCoords);
                }}
              >
                <ArrowLeftRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {t.offers.swapAria}
              </Button>
            </div>

            <LocationAutocompleteField
              id="publish-destination"
              label={t.publish.destinationLabel}
              value={destination}
              placeholder={t.publish.destinationPlaceholder}
              schools={schools}
              onBlur={() => setTouched((p) => ({ ...p, destination: true }))}
              error={
                touched.destination && validation.errors.destination
                  ? t.publish.errors[validation.errors.destination]
                  : undefined
              }
              onChange={(val, coords) => {
                setDestination(val);
                if (coords) setDestCoords(coords);
              }}
            />

            <p className="rounded-[var(--radius-control)] border border-border bg-surface-muted px-4 py-3 text-sm text-ink-soft">
              {t.publish.costSharingBanner}
            </p>
          </div>
        )}

        {/* STEP 2 — Schedule, Seats, Round-trip & Recurrence */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="publish-date"
                  className="block text-sm font-medium text-ink"
                >
                  {t.publish.dateLabel}
                </label>
                <input
                  id="publish-date"
                  type="date"
                  min={todayIso}
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  onBlur={() =>
                    setTouched((p) => ({ ...p, departureTime: true }))
                  }
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="publish-time"
                  className="block text-sm font-medium text-ink"
                >
                  {t.publish.timeLabel}
                </label>
                <input
                  id="publish-time"
                  type="time"
                  value={timeStr}
                  onChange={(e) => setTimeStr(e.target.value)}
                  onBlur={() =>
                    setTouched((p) => ({ ...p, departureTime: true }))
                  }
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                />
              </div>
            </div>

            {touched.departureTime && validation.errors.departureTime && (
              <p role="alert" className="text-xs font-medium text-danger">
                {t.publish.errors[validation.errors.departureTime]}
              </p>
            )}

            {/* Seats Stepper */}
            <div className="space-y-2">
              <span className="block text-sm font-medium text-ink">
                {t.publish.seatsLabel}
              </span>
              <div className="inline-flex items-center gap-4 rounded-[var(--radius-control)] border border-border bg-surface p-2">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t.publish.decreaseSeatsAria}
                  disabled={seats <= MIN_SEATS}
                  onClick={() => setSeats((s) => Math.max(MIN_SEATS, s - 1))}
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </Button>
                <span className="min-w-[88px] text-center font-mono text-lg font-semibold tabular-nums text-ink">
                  {t.offers.seatsLabel(seats)}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t.publish.increaseSeatsAria}
                  disabled={seats >= MAX_SEATS}
                  onClick={() => setSeats((s) => Math.min(MAX_SEATS, s + 1))}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            {/* Optional Round-Trip & Weekly Recurrence (create mode) */}
            {!editingOffer && (
              <div className="space-y-6 border-t border-border pt-6">
                <div className="space-y-3">
                  <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={createReturnTrip}
                      onChange={(e) => setCreateReturnTrip(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-brand"
                    />
                    <span>
                      <span className="block text-sm font-medium text-ink">
                        {t.publish.roundTripLabel}{' '}
                        <span className="text-xs font-normal text-ink-soft">
                          ({t.common.optionalTag})
                        </span>
                      </span>
                      <span className="block text-xs text-ink-soft">
                        {t.publish.roundTripHint}
                      </span>
                    </span>
                  </label>

                  {createReturnTrip && (
                    <div className="max-w-xs space-y-2 pl-7">
                      <label
                        htmlFor="publish-return-time"
                        className="block text-sm font-medium text-ink"
                      >
                        {t.publish.returnTimeLabel}
                      </label>
                      <input
                        id="publish-return-time"
                        type="time"
                        value={returnTime}
                        onChange={(e) => setReturnTime(e.target.value)}
                        className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-medium text-ink">
                      {t.publish.recurrenceLabel}
                    </span>
                    <span className="text-xs text-ink-soft">
                      {t.common.optionalTag}
                    </span>
                  </div>
                  <p className="text-xs text-ink-soft">
                    {t.publish.recurrenceHint}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {WEEKDAYS.map((day) => {
                      const active = recurrenceDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleWeekday(day)}
                          className={cn(
                            'min-h-[44px] min-w-[56px] rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150',
                            active
                              ? 'border-brand bg-brand/10 text-brand'
                              : 'border-border bg-surface text-ink-soft hover:text-ink'
                          )}
                        >
                          {t.weekdays[day].short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3 — Vehicle, Comfort & Optional Photo */}
        {step === 2 && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="publish-vehicle-model"
                  className="block text-sm font-medium text-ink"
                >
                  {t.publish.vehicleModelLabel}
                </label>
                <input
                  id="publish-vehicle-model"
                  type="text"
                  maxLength={80}
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder={t.publish.vehicleModelPlaceholder}
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <label
                    htmlFor="publish-vehicle-color"
                    className="block text-sm font-medium text-ink"
                  >
                    {t.publish.vehicleColorLabel}
                  </label>
                  <span className="text-xs text-ink-soft">
                    {t.common.optionalTag}
                  </span>
                </div>
                <input
                  id="publish-vehicle-color"
                  type="text"
                  maxLength={40}
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  placeholder={t.publish.vehicleColorPlaceholder}
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-ink">
                {t.onboarding.amenitiesLabel}
              </span>
              <div className="flex flex-wrap gap-2">
                {RIDE_PREFERENCE_KEYS.map((prefKey: RidePreferenceKey) => {
                  const active = ridePreferences.includes(prefKey);
                  return (
                    <button
                      key={prefKey}
                      type="button"
                      aria-pressed={active}
                      onClick={() => togglePref(prefKey)}
                      className={cn(
                        'min-h-[40px] rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150',
                        active
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border bg-surface text-ink-soft hover:text-ink'
                      )}
                    >
                      {t.prefs[prefKey]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <label
                  htmlFor="publish-desc"
                  className="block text-sm font-medium text-ink"
                >
                  {t.publish.descriptionLabel}
                </label>
                <span className="font-mono text-xs text-ink-soft">
                  {t.publish.charsRemaining(
                    Math.max(0, MAX_DESCRIPTION_LENGTH - description.length)
                  )}
                </span>
              </div>
              <textarea
                id="publish-desc"
                rows={4}
                maxLength={MAX_DESCRIPTION_LENGTH}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.publish.descriptionPlaceholder}
                className="w-full rounded-[var(--radius-control)] border border-border bg-surface p-3 text-sm text-ink"
              />
            </div>

            {/* Optional Photo Upload (Keyboard accessible via sr-only + focus-within!) */}
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-ink">
                  {t.publish.photoLabel}
                </span>
                <span className="text-xs text-ink-soft">
                  {t.common.optionalTag} · {t.publish.photoOptionalHint}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 focus-within:outline-2 focus-within:outline-brand hover:bg-surface-muted">
                  <ImagePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.onboarding.avatarAction}</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handlePhotoChange(e)}
                    className="sr-only"
                  />
                </label>

                {photoUrl && (
                  <Button
                    variant="ghost"
                    size="compact"
                    onClick={() => setPhotoUrl(null)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {t.myOffers.deleteOffer}
                  </Button>
                )}
              </div>

              {photoError && (
                <p role="alert" className="text-xs font-medium text-danger">
                  {photoError}
                </p>
              )}

              {photoUrl && (
                <div className="mt-2 overflow-hidden rounded-[var(--radius-container)] border border-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoUrl}
                    alt={t.publish.photoAlt}
                    className="aspect-video w-full object-cover"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 4 — Passenger Preview & Submit */}
        {step === 3 && (
          <div className="space-y-6">
            <h2 className="font-display text-xl font-semibold text-ink">
              {t.publish.previewHeading}
            </h2>

            <div className="space-y-4 rounded-[var(--radius-container)] border border-border bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 font-mono text-sm tabular-nums text-ink">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Calendar className="h-4 w-4 text-brand" aria-hidden="true" />
                    {formatRideDate(combinedDepartureIso, locale)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Clock className="h-4 w-4 text-brand" aria-hidden="true" />
                    {formatRideTime24(combinedDepartureIso, locale)}
                  </span>
                </div>
                <Badge variant="success">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.offers.seatsLabel(seats)}
                </Badge>
              </div>

              <div className="space-y-1">
                <p className="text-base font-semibold text-ink">{departure}</p>
                <p className="text-base text-ink-soft">→ {destination}</p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-sm text-ink-soft">
                <span className="inline-flex items-center gap-1.5">
                  <Car className="h-4 w-4" aria-hidden="true" />
                  {vehicleModel || 'Véhicule personnel'}
                  {vehicleColor ? ` · ${vehicleColor}` : ''}
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
                  <Fuel className="h-4 w-4" aria-hidden="true" />
                  {t.offers.fuelShareLabel(
                    formatCadAmount(fuelEstimate.perPassengerCad, locale)
                  )}{' '}
                  ({estimatedKm} {t.common.kmUnit})
                </span>
              </div>

              {(createReturnTrip || recurrenceDays.length > 0) && (
                <div className="flex flex-wrap gap-2">
                  {createReturnTrip && (
                    <Badge variant="brand">
                      {t.offers.roundTripBadge} · {returnTime}
                    </Badge>
                  )}
                  {recurrenceDays.length > 0 && (
                    <Badge variant="neutral">
                      <Repeat className="h-3 w-3" aria-hidden="true" />
                      {recurrenceDays
                        .map((d) => t.weekdays[d].short)
                        .join(' · ')}
                    </Badge>
                  )}
                </div>
              )}

              {description && (
                <p className="border-t border-border pt-3 text-sm text-ink-soft">
                  {description}
                </p>
              )}

              {photoUrl && (
                <div className="overflow-hidden rounded-[var(--radius-control)] border border-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoUrl}
                    alt={t.publish.photoAlt}
                    className="aspect-video w-full object-cover"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer Controls — Left-aligned primary action directly below form */}
        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-6">
          {step < 3 ? (
            <Button type="button" variant="primary" size="touch" onClick={handleNextStep}>
              {t.publish.nextButton}
            </Button>
          ) : (
            <Button
              type="submit"
              variant="primary"
              size="touch"
              loading={submitting}
            >
              {editingOffer
                ? t.publish.saveChangesButton
                : t.publish.submitButton}
            </Button>
          )}

          {step > 0 && (
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              {t.publish.prevButton}
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            onClick={() => router.push('/my-offers')}
          >
            {t.publish.cancelButton}
          </Button>
        </div>
      </form>
    </div>
  );
}
