'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bookmark,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Copy,
  ImagePlus,
  MapPin,
  Minus,
  Plus,
  Repeat,
  Route,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  ApprovedMeetingSpot,
  BookingApprovalMode,
  DriverDemandSignal,
  RideOffer,
  RideTemplate,
} from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { LocationAutocompleteField } from '@/components/MapsWorkspace';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ProgressSteps } from '@/components/ui/progress-steps';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  buildDefaultApprovedSpots,
  buildMontrealIso,
  detectScheduleConflict,
  estimateOfferDistanceKm,
  evaluateNonProfitGuardrails,
  findMatchingSpotCoords,
  getMontrealDateString,
  getMontrealTimeString,
  MAX_DESCRIPTION_LENGTH,
  MAX_SEATS,
  MIN_SEATS,
  RIDE_PREFERENCE_KEYS,
  validateOfferInput,
  validatePhotoDataUrl,
  type RidePreferenceKey,
  type WeekdayCode,
} from '@/lib/ridemate-rules';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const WEEKDAYS: WeekdayCode[] = ['mon', 'tue', 'wed', 'thu', 'fri'];

function getDraftKey(userId: number): string {
  return `ridemate_publish_draft_v2_${userId}`;
}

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
      ctx.fillStyle = 'white';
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
  const { currentUser, sessionReady, myOffers, refreshAll } = useRideMateStore();
  const { pushToast } = useToast();
  const api = getApiClient();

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

  if (
    currentUser.role !== 'admin' &&
    currentUser.accountApprovalStatus &&
    currentUser.accountApprovalStatus !== 'approved'
  ) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={
            currentUser.accountApprovalStatus === 'rejected'
              ? t.auth.rejectedBannerTitle
              : t.auth.pendingBannerTitle
          }
          body={
            currentUser.accountApprovalStatus === 'rejected'
              ? t.auth.rejectedBannerBody
              : t.auth.pendingBannerBody
          }
          actionLabel={t.common.back}
          onAction={() => router.push('/')}
        />
      </div>
    );
  }

  if (
    currentUser.role !== 'admin' &&
    currentUser.driverApprovalStatus &&
    currentUser.driverApprovalStatus !== 'approved'
  ) {
    const isRejected = currentUser.driverApprovalStatus === 'rejected';
    const isNone = currentUser.driverApprovalStatus === 'none';
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={
            isRejected
              ? t.auth.driverRejectedTitle
              : isNone
                ? t.auth.driverNotRequestedTitle
                : t.auth.driverPendingTitle
          }
          body={
            isRejected
              ? t.auth.driverRejectedBody
              : isNone
                ? t.auth.driverNotRequestedBody
                : t.auth.driverPendingBody
          }
          actionLabel={isNone ? t.auth.driverRequestCta : t.common.back}
          onAction={() => {
            if (isNone) {
              void api
                .updateProfile({ commuteRole: 'both' })
                .then(() => refreshAll())
                .then(() => {
                  pushToast({
                    message: t.auth.driverRequestSentToast,
                    variant: 'success',
                  });
                });
            } else {
              router.push('/');
            }
          }}
        />
      </div>
    );
  }

  if (editId && !editingOffer) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="not-found"
          code="404"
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
  editingOffer: RideOffer | null;
  duplicatingOffer: RideOffer | null;
  prefillOrigin: string;
  prefillDest: string;
  editId: number | null;
}) {
  const router = useRouter();
  const { t, locale } = useThemeLocale();
  const {
    currentUser,
    schools,
    myOffers,
    rideTemplates,
    refreshAll,
    refreshDriverSuite,
  } = useRideMateStore();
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
      ? getMontrealTimeString(sourceDt)
      : '08:00';

  const draftKey = currentUser ? getDraftKey(currentUser.id) : null;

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

  const [approvedMeetingSpots, setApprovedMeetingSpots] = useState<
    ApprovedMeetingSpot[]
  >(source?.approvedMeetingSpots ?? []);
  const [newSpotLabel, setNewSpotLabel] = useState('');
  const [maxDetourMinutes, setMaxDetourMinutes] = useState<0 | 5 | 10 | 15>(
    source?.maxDetourMinutes ?? 5
  );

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
  const [weeksCount, setWeeksCount] = useState<1 | 2 | 3 | 4>(3);

  const [approvalMode, setApprovalMode] = useState<BookingApprovalMode>(
    source?.approvalMode ?? 'manual'
  );
  const [waitWindowMinutes, setWaitWindowMinutes] = useState<5 | 10 | 15>(
    source?.waitWindowMinutes ?? 15
  );
  const [campusOnly, setCampusOnly] = useState(Boolean(source?.campusOnly));
  const [maxBackSeatTwo, setMaxBackSeatTwo] = useState(
    Boolean(source?.maxBackSeatTwo)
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

  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [demandSignal, setDemandSignal] = useState<DriverDemandSignal | null>(
    null
  );

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [draftRestored, setDraftRestored] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [publishedOffers, setPublishedOffers] = useState<RideOffer[] | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [todayIso] = useState(() => getMontrealDateString(new Date()));

  // Restore saved create-mode draft asynchronously if interrupted
  useEffect(() => {
    if (!draftKey || source || prefillOrigin || prefillDest) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(draftKey);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.departure || parsed.destination)) {
          if (typeof parsed.step === 'number') {
            setStep(Math.max(0, Math.min(3, parsed.step)));
          }
          setDeparture(parsed.departure ?? '');
          setDestination(parsed.destination ?? '');
          if (parsed.depCoords) setDepCoords(parsed.depCoords);
          if (parsed.destCoords) setDestCoords(parsed.destCoords);
          if (Array.isArray(parsed.approvedMeetingSpots)) {
            setApprovedMeetingSpots(parsed.approvedMeetingSpots);
          }
          if (parsed.maxDetourMinutes !== undefined) {
            setMaxDetourMinutes(parsed.maxDetourMinutes);
          }
          if (parsed.dateStr) setDateStr(parsed.dateStr);
          if (parsed.timeStr) setTimeStr(parsed.timeStr);
          if (parsed.seats) setSeats(parsed.seats);
          setCreateReturnTrip(Boolean(parsed.createReturnTrip));
          if (parsed.returnTime) setReturnTime(parsed.returnTime);
          if (parsed.recurrenceDays) setRecurrenceDays(parsed.recurrenceDays);
          if (parsed.weeksCount) setWeeksCount(parsed.weeksCount);
          if (parsed.approvalMode) setApprovalMode(parsed.approvalMode);
          if (parsed.waitWindowMinutes) {
            setWaitWindowMinutes(parsed.waitWindowMinutes);
          }
          setCampusOnly(Boolean(parsed.campusOnly));
          setMaxBackSeatTwo(Boolean(parsed.maxBackSeatTwo));
          if (parsed.vehicleModel) setVehicleModel(parsed.vehicleModel);
          if (parsed.vehicleColor) setVehicleColor(parsed.vehicleColor);
          if (parsed.ridePreferences) setRidePreferences(parsed.ridePreferences);
          if (parsed.description) setDescription(parsed.description);
          setDraftRestored(true);
        }
      } catch {
        // Ignore corrupted draft
      }
    });
    return () => {
      active = false;
    };
  }, [draftKey, source, prefillOrigin, prefillDest]);

  // Auto-save user-scoped draft while creating a new offer
  useEffect(() => {
    if (!draftKey || editId || publishedOffers !== null) return;
    if (!departure && !destination && !description) return;
    try {
      window.localStorage.setItem(
        draftKey,
        JSON.stringify({
          step,
          departure,
          destination,
          depCoords,
          destCoords,
          approvedMeetingSpots,
          maxDetourMinutes,
          dateStr,
          timeStr,
          seats,
          createReturnTrip,
          returnTime,
          recurrenceDays,
          weeksCount,
          approvalMode,
          waitWindowMinutes,
          campusOnly,
          maxBackSeatTwo,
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
    draftKey,
    editId,
    publishedOffers,
    step,
    departure,
    destination,
    depCoords,
    destCoords,
    approvedMeetingSpots,
    maxDetourMinutes,
    dateStr,
    timeStr,
    seats,
    createReturnTrip,
    returnTime,
    recurrenceDays,
    weeksCount,
    approvalMode,
    waitWindowMinutes,
    campusOnly,
    maxBackSeatTwo,
    vehicleModel,
    vehicleColor,
    ridePreferences,
    description,
  ]);

  // Fetch corridor demand signal softly when both origin and destination are typed
  useEffect(() => {
    const dep = departure.trim();
    const dest = destination.trim();
    if (dep.length < 3 || dest.length < 3) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void api
        .getCorridorDemand({ origin: dep, destination: dest })
        .then((sig) => {
          if (active) setDemandSignal(sig);
        })
        .catch(() => {
          if (active) setDemandSignal(null);
        });
    }, 280);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [api, departure, destination]);

  // Unified America/Toronto ISO timestamp (prevents local browser timezone drift)
  const combinedDepartureIso = useMemo(() => {
    if (!dateStr || !timeStr) return '';
    return buildMontrealIso(dateStr, timeStr);
  }, [dateStr, timeStr]);

  const returnTimeInvalid = useMemo(() => {
    if (!createReturnTrip || !timeStr || !returnTime) return false;
    return returnTime <= timeStr;
  }, [createReturnTrip, timeStr, returnTime]);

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

  const nonProfitCheck = useMemo(
    () => evaluateNonProfitGuardrails({ description }),
    [description]
  );

  const scheduleConflict = useMemo(() => {
    if (!combinedDepartureIso) return { hasConflict: false };
    return detectScheduleConflict(combinedDepartureIso, myOffers, 90, editId);
  }, [combinedDepartureIso, myOffers, editId]);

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

  const effectiveSpots = useMemo(() => {
    if (approvedMeetingSpots.length > 0) return approvedMeetingSpots;
    if (departure.trim().length >= 3) {
      return buildDefaultApprovedSpots(departure, locale, depCoords);
    }
    return [];
  }, [approvedMeetingSpots, departure, locale, depCoords]);

  const applyTemplate = (tpl: RideTemplate) => {
    setDeparture(tpl.departure);
    setDestination(tpl.destination);
    setDepCoords({ lat: tpl.departureLat, lng: tpl.departureLng });
    setDestCoords({ lat: tpl.destinationLat, lng: tpl.destinationLng });
    setTimeStr(tpl.defaultTime || '08:00');
    setSeats(tpl.seats);
    setCreateReturnTrip(tpl.createReturnTrip);
    if (tpl.returnTime) setReturnTime(tpl.returnTime);
    setApprovalMode(tpl.approvalMode);
    setWaitWindowMinutes(tpl.waitWindowMinutes);
    setMaxDetourMinutes(tpl.maxDetourMinutes);
    setCampusOnly(tpl.campusOnly);
    setMaxBackSeatTwo(tpl.maxBackSeatTwo);
    setApprovedMeetingSpots(tpl.approvedMeetingSpots ?? []);
    setRidePreferences(tpl.ridePreferences ?? []);
    setDescription(tpl.description ?? '');
    pushToast({ message: tpl.name, variant: 'info' });
  };

  const handleAddApprovedSpot = () => {
    const clean = newSpotLabel.trim();
    if (clean.length < 3) return;
    const coords = findMatchingSpotCoords(clean);
    const next: ApprovedMeetingSpot = {
      id: `spot-${Date.now()}`,
      label: clean,
      lat: coords?.lat ?? depCoords.lat ?? null,
      lng: coords?.lng ?? depCoords.lng ?? null,
    };
    setApprovedMeetingSpots((prev) => [...prev.slice(0, 4), next]);
    setNewSpotLabel('');
  };

  const discardDraft = () => {
    if (draftKey) {
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // Ignore
      }
    }
    setStep(0);
    setDeparture('');
    setDestination('');
    setDepCoords({ lat: null, lng: null });
    setDestCoords({ lat: null, lng: null });
    setApprovedMeetingSpots([]);
    setMaxDetourMinutes(5);
    setDateStr(tomorrowDateInput());
    setTimeStr('08:00');
    setSeats(currentUser?.defaultSeats ?? 3);
    setCreateReturnTrip(false);
    setReturnTime('17:00');
    setRecurrenceDays([]);
    setWeeksCount(3);
    setApprovalMode('manual');
    setWaitWindowMinutes(15);
    setCampusOnly(false);
    setMaxBackSeatTwo(false);
    setDescription('');
    setPhotoUrl(null);
    setDraftRestored(false);
  };

  const handleNextStep = () => {
    if (step === 0) {
      setTouched((prev) => ({ ...prev, departure: true, destination: true }));
      if (validation.errors.departure || validation.errors.destination) return;
    }
    if (step === 1) {
      setTouched((prev) => ({
        ...prev,
        departureTime: true,
        seats: true,
        returnTime: true,
      }));
      if (
        validation.errors.departureTime ||
        validation.errors.seats ||
        returnTimeInvalid
      ) {
        return;
      }
    }
    if (step === 2 && !nonProfitCheck.allowed) {
      setTouched((prev) => ({ ...prev, description: true }));
      return;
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

    if (!editingOffer && step < 3) {
      handleNextStep();
      return;
    }

    // Validate all steps and jump directly to first invalid step
    if (validation.errors.departure || validation.errors.destination) {
      setTouched((p) => ({ ...p, departure: true, destination: true }));
      setStep(0);
      return;
    }
    if (
      validation.errors.departureTime ||
      validation.errors.seats ||
      returnTimeInvalid
    ) {
      setTouched((p) => ({
        ...p,
        departureTime: true,
        seats: true,
        returnTime: true,
      }));
      setStep(1);
      return;
    }
    if (validation.errors.description || !nonProfitCheck.allowed) {
      setTouched((p) => ({ ...p, description: true }));
      setStep(2);
      return;
    }

    setSubmitting(true);
    try {
      const finalSpots =
        approvedMeetingSpots.length > 0 ? approvedMeetingSpots : effectiveSpots;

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
          approvalMode,
          costShareMode: 'free',
          waitWindowMinutes,
          maxDetourMinutes,
          campusOnly,
          maxBackSeatTwo,
          approvedMeetingSpots: finalSpots,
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
          weeksCount: recurrenceDays.length > 0 ? weeksCount : 1,
          createReturnTrip,
          returnTime: createReturnTrip ? returnTime : undefined,
          approvalMode,
          costShareMode: 'free',
          waitWindowMinutes,
          maxDetourMinutes,
          campusOnly,
          maxBackSeatTwo,
          approvedMeetingSpots: finalSpots,
        });

        if (saveAsTemplate) {
          const cleanName =
            templateName.trim() || `${departure.split('—')[0].trim()} → ${destination.split('—')[0].trim()}`;
          await api
            .saveRideTemplate({
              name: cleanName.slice(0, 80),
              departure,
              destination,
              departureLat: depCoords.lat,
              departureLng: depCoords.lng,
              destinationLat: destCoords.lat,
              destinationLng: destCoords.lng,
              defaultTime: timeStr,
              seats,
              createReturnTrip,
              returnTime: createReturnTrip ? returnTime : undefined,
              approvalMode,
              costShareMode: 'free',
              waitWindowMinutes,
              maxDetourMinutes,
              campusOnly,
              maxBackSeatTwo,
              approvedMeetingSpots: finalSpots,
              ridePreferences,
              description,
            })
            .then(() => track('driver_template_saved', { name: cleanName }))
            .catch(() => {
              // Non-blocking: offer already published cleanly
            });
        }

        if (draftKey) {
          try {
            window.localStorage.removeItem(draftKey);
          } catch {
            // Ignore
          }
        }
        await refreshAll();
        track('publish_completed', { count: res.offers.length });
        setPublishedOffers(res.offers);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === 'commercial_language') {
        setSubmitError(t.driver.publishExtra.guardrailCommercialError);
        setStep(2);
      } else if (apiErr.code === 'non_profit_frequency_cap') {
        setSubmitError(t.driver.publishExtra.guardrailFrequencyError);
      } else {
        setSubmitError(
          apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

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

  // Peak-End Completion Screen with 1-click Shareable Ride Link
  if (publishedOffers !== null) {
    const firstOffer = publishedOffers[0];
    const handleCopyLink = async () => {
      if (!firstOffer || typeof window === 'undefined') return;
      const url = `${window.location.origin}/trajets/${firstOffer.id}`;
      try {
        await navigator.clipboard.writeText(url);
        pushToast({
          message: t.driver.publishExtra.shareLinkCopied,
          variant: 'success',
        });
      } catch {
        // Ignore clipboard failure
      }
    };

    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
            <CheckCircle2
              className="h-6 w-6"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold text-ink">
            {t.publish.doneTitle}
          </h1>
          <p className="mt-2 text-base text-ink">
            {t.publish.doneBody(publishedOffers.length)}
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
            {firstOffer && (
              <Button
                variant="outline"
                size="touch"
                onClick={() => void handleCopyLink()}
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                {t.driver.publishExtra.copyShareLink}
              </Button>
            )}
            <Button
              variant="ghost"
              size="touch"
              onClick={() => {
                setPublishedOffers(null);
                discardDraft();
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
        <AnimatePresence mode="wait" initial={false}>
          {/* STEP 1 — Templates, Route, Demand Signal & Approved Pickup Spots */}
          {step === 0 && (
            <motion.div
              key="step-0"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-6"
            >
            {!editingOffer && rideTemplates.length > 0 && (
              <div className="space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-4">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                  <Bookmark className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  {t.driver.publishExtra.templatesTitle}
                </p>
                <div className="flex flex-wrap gap-2">
                  {rideTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="inline-flex items-center overflow-hidden rounded-[var(--radius-control)] border border-border bg-surface-muted"
                    >
                      <button
                        type="button"
                        onClick={() => applyTemplate(tpl)}
                        className="min-h-[44px] px-3 text-left text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface"
                      >
                        {tpl.name}
                      </button>
                      <button
                        type="button"
                        aria-label={t.driver.publishExtra.deleteTemplateAria}
                        onClick={() =>
                          void api
                            .deleteRideTemplate(tpl.id)
                            .then(() => refreshDriverSuite())
                        }
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center border-l border-border text-ink-soft hover:bg-surface hover:text-danger"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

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
                setTouched((p) => ({ ...p, departure: false }));
                setSubmitError(null);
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
                <ArrowLeftRight
                  className="h-4 w-4"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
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
                setTouched((p) => ({ ...p, destination: false }));
                setSubmitError(null);
                setDestination(val);
                if (coords) setDestCoords(coords);
              }}
            />

            {/* Corridor Demand Signal */}
            {demandSignal && demandSignal.matchingAlertsCount > 0 && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border bg-surface-muted px-4 py-3 text-sm"
              >
                <span className="flex items-center gap-2 font-medium text-ink">
                  <Sparkles
                    className="h-4 w-4 shrink-0 text-brand"
                    aria-hidden="true"
                  />
                  {t.driver.publishExtra.demandHigh(
                    demandSignal.matchingAlertsCount
                  )}
                </span>
                {demandSignal.suggestedSlots.length > 0 && (
                  <span className="font-mono text-xs text-ink-soft">
                    {t.driver.publishExtra.demandSlotsHint(
                      demandSignal.suggestedSlots.join(' · ')
                    )}
                  </span>
                )}
              </div>
            )}

            {/* Driver-Defined Approved Meeting Spots */}
            <div className="space-y-3 border-t border-border pt-6">
              <div>
                <span className="block text-sm font-medium text-ink">
                  {t.driver.publishExtra.approvedSpotsTitle}
                </span>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {t.driver.publishExtra.approvedSpotsHint}
                </p>
              </div>

              {effectiveSpots.length > 0 && (
                <ul className="space-y-2">
                  {effectiveSpots.map((spot) => (
                    <li
                      key={spot.id}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
                    >
                      <span className="flex items-center gap-2">
                        <MapPin
                          className="h-4 w-4 shrink-0 text-brand"
                          aria-hidden="true"
                        />
                        <span>{spot.label}</span>
                      </span>
                      {approvedMeetingSpots.some((s) => s.id === spot.id) && (
                        <button
                          type="button"
                          aria-label={t.driver.publishExtra.removeSpotAria}
                          onClick={() =>
                            setApprovedMeetingSpots((prev) =>
                              prev.filter((s) => s.id !== spot.id)
                            )
                          }
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-soft hover:bg-surface-muted hover:text-ink"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newSpotLabel}
                  onChange={(e) => setNewSpotLabel(e.target.value)}
                  placeholder={t.driver.publishExtra.addSpotPlaceholder}
                  aria-label={t.driver.publishExtra.addSpotPlaceholder}
                  className="h-11 flex-1 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                />
                <Button
                  variant="outline"
                  disabled={newSpotLabel.trim().length < 3}
                  onClick={handleAddApprovedSpot}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t.driver.publishExtra.addSpotButton}
                </Button>
              </div>
            </div>

            {/* Max Detour Selector */}
            <div className="space-y-2">
              <span className="block text-sm font-medium text-ink">
                {t.driver.publishExtra.maxDetourLabel}
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {([0, 5, 10, 15] as const).map((min) => (
                  <button
                    key={min}
                    type="button"
                    aria-pressed={maxDetourMinutes === min}
                    onClick={() => setMaxDetourMinutes(min)}
                    className={cn(
                      'min-h-[44px] rounded-[var(--radius-control)] border px-3 font-mono text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96]',
                      maxDetourMinutes === min
                        ? 'border-brand bg-brand/10 text-brand'
                        : 'border-border bg-surface text-ink-soft hover:text-ink'
                    )}
                  >
                    {t.driver.publishExtra.detourOption(min)}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* STEP 2 — Schedule, Conflict Check, Seats, Series & Rules */}
        {step === 1 && (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="space-y-6"
          >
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
                  onChange={(e) => {
                    setTouched((p) => ({ ...p, departureTime: false }));
                    setSubmitError(null);
                    setDateStr(e.target.value);
                  }}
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
                  onChange={(e) => {
                    setTouched((p) => ({ ...p, departureTime: false }));
                    setSubmitError(null);
                    setTimeStr(e.target.value);
                  }}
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

            {scheduleConflict.hasConflict && scheduleConflict.conflictingOffer && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-ink"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <span>
                  {t.driver.publishExtra.conflictWarning(
                    `${scheduleConflict.conflictingOffer.departure} → ${scheduleConflict.conflictingOffer.destination}`,
                    scheduleConflict.conflictingOffer.diffMinutes
                  )}
                </span>
              </div>
            )}

            {/* Seats Stepper */}
            <div className="space-y-2">
              <span className="block text-sm font-medium text-ink">
                {t.publish.seatsLabel}
              </span>
              <div className="inline-flex items-center gap-4 rounded-[var(--radius-control)] border border-border bg-surface p-2">
                <Tooltip content={t.publish.decreaseSeatsAria}>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={t.publish.decreaseSeatsAria}
                    disabled={seats <= MIN_SEATS}
                    onClick={() => setSeats((s) => Math.max(MIN_SEATS, s - 1))}
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Tooltip>
                <span className="min-w-[88px] overflow-hidden text-center font-mono text-lg font-semibold tabular-nums text-ink">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={seats}
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 5 }}
                      transition={{ duration: 0.14 }}
                      className="inline-block"
                    >
                      {t.offers.seatsLabel(seats)}
                    </motion.span>
                  </AnimatePresence>
                </span>
                <Tooltip content={t.publish.increaseSeatsAria}>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={t.publish.increaseSeatsAria}
                    disabled={seats >= MAX_SEATS}
                    onClick={() => setSeats((s) => Math.min(MAX_SEATS, s + 1))}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Tooltip>
              </div>
            </div>

            {/* Optional Round-Trip & Multi-Week Recurrence (create mode) */}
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
                        onChange={(e) => {
                          setTouched((p) => ({ ...p, returnTime: false }));
                          setSubmitError(null);
                          setReturnTime(e.target.value);
                        }}
                        onBlur={() =>
                          setTouched((p) => ({ ...p, returnTime: true }))
                        }
                        className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                      />
                      {touched.returnTime && returnTimeInvalid && (
                        <p role="alert" className="text-xs font-medium text-danger">
                          {t.driver.publishExtra.returnTimeError}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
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
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAYS.map((day) => {
                      const active = recurrenceDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleWeekday(day)}
                          className={cn(
                            'min-h-[44px] min-w-[56px] rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96]',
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

                  {recurrenceDays.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <span className="block text-sm font-medium text-ink">
                        {t.driver.publishExtra.weeksCountLabel}
                      </span>
                      <div className="grid grid-cols-4 gap-2">
                        {([1, 2, 3, 4] as const).map((w) => (
                          <button
                            key={w}
                            type="button"
                            aria-pressed={weeksCount === w}
                            onClick={() => setWeeksCount(w)}
                            className={cn(
                              'min-h-[44px] rounded-[var(--radius-control)] border px-2 text-xs font-medium transition-colors duration-150',
                              weeksCount === w
                                ? 'border-brand bg-brand/10 text-brand'
                                : 'border-border bg-surface text-ink-soft hover:text-ink'
                            )}
                          >
                            {t.driver.publishExtra.weeksOption(w)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Approval Mode & Pickup Policies (100 % free CSSDA) */}
            <div className="space-y-5 border-t border-border pt-6">
              <div className="space-y-2">
                <Label
                  htmlFor="publish-approval-mode"
                  className="text-sm font-medium text-ink"
                >
                  {t.driver.publishExtra.approvalModeLabel}
                </Label>
                <select
                  id="publish-approval-mode"
                  value={approvalMode}
                  onChange={(e) =>
                    setApprovalMode(e.target.value as BookingApprovalMode)
                  }
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                >
                  {(
                    ['manual', 'instant_verified', 'instant_regulars'] as const
                  ).map((m) => (
                    <option key={m} value={m}>
                      {t.driver.publishExtra.approvalModes[m]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-medium text-ink">
                  {t.driver.publishExtra.waitWindowLabel}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {([5, 10, 15] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={waitWindowMinutes === w}
                      onClick={() => setWaitWindowMinutes(w)}
                      className={cn(
                        'min-h-[44px] rounded-[var(--radius-control)] border font-mono text-xs font-medium transition-colors duration-150',
                        waitWindowMinutes === w
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border bg-surface text-ink-soft hover:text-ink'
                      )}
                    >
                      {w} {t.common.minutesUnit}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex min-h-[44px] items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-surface px-3.5 py-2.5">
                <Label
                  htmlFor="publish-campus-only"
                  className="cursor-pointer text-sm font-normal text-ink"
                >
                  {t.driver.publishExtra.campusOnlyLabel}
                </Label>
                <Switch
                  id="publish-campus-only"
                  checked={campusOnly}
                  onCheckedChange={setCampusOnly}
                />
              </div>

              <div className="flex min-h-[44px] items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-surface px-3.5 py-2.5">
                <Label
                  htmlFor="publish-max-backseat"
                  className="cursor-pointer text-sm font-normal text-ink"
                >
                  {t.driver.publishExtra.maxBackSeatTwoLabel}
                </Label>
                <Switch
                  id="publish-max-backseat"
                  checked={maxBackSeatTwo}
                  onCheckedChange={setMaxBackSeatTwo}
                />
              </div>
            </div>
          </motion.div>
        )}

        {/* STEP 3 — Vehicle, Comfort, Community Guardrail & Optional Photo */}
        {step === 2 && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label
                  htmlFor="publish-vehicle-model"
                  className="text-sm font-medium text-ink"
                >
                  {t.publish.vehicleModelLabel}
                </Label>
                <Input
                  id="publish-vehicle-model"
                  type="text"
                  maxLength={80}
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder={t.publish.vehicleModelPlaceholder}
                  className="h-11 border-border bg-surface px-4 text-sm text-ink"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <Label
                    htmlFor="publish-vehicle-color"
                    className="text-sm font-medium text-ink"
                  >
                    {t.publish.vehicleColorLabel}
                  </Label>
                  <span className="text-xs text-ink-soft">
                    {t.common.optionalTag}
                  </span>
                </div>
                <Input
                  id="publish-vehicle-color"
                  type="text"
                  maxLength={40}
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  placeholder={t.publish.vehicleColorPlaceholder}
                  className="h-11 border-border bg-surface px-4 text-sm text-ink"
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
                        'min-h-[44px] rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96]',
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
                <Label
                  htmlFor="publish-desc"
                  className="text-sm font-medium text-ink"
                >
                  {t.publish.descriptionLabel}
                </Label>
                <span className="font-mono text-xs text-ink-soft">
                  {t.publish.charsRemaining(
                    Math.max(0, MAX_DESCRIPTION_LENGTH - description.length)
                  )}
                </span>
              </div>
              <Textarea
                id="publish-desc"
                rows={4}
                maxLength={MAX_DESCRIPTION_LENGTH}
                value={description}
                onChange={(e) => {
                  setTouched((p) => ({ ...p, description: false }));
                  setSubmitError(null);
                  setDescription(e.target.value);
                }}
                onBlur={() => setTouched((p) => ({ ...p, description: true }))}
                placeholder={t.publish.descriptionPlaceholder}
                aria-invalid={(touched.description && !nonProfitCheck.allowed) || undefined}
                className={cn(
                  'bg-surface p-3 text-sm text-ink',
                  touched.description && !nonProfitCheck.allowed ? 'border-danger' : 'border-border'
                )}
              />
              {touched.description && !nonProfitCheck.allowed && (
                <p role="alert" className="text-xs font-medium text-danger">
                  {t.driver.publishExtra.guardrailCommercialError}
                </p>
              )}
            </div>

            {/* Optional Photo Upload */}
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
                  <ImagePlus
                    className="h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    {photoUrl
                      ? t.driver.publishExtra.changePhotoButton
                      : t.driver.publishExtra.uploadPhotoButton}
                  </span>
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
                    {t.driver.publishExtra.removePhotoButton}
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
          </motion.div>
        )}

        {/* STEP 4 — Passenger Preview, Save Template & Submit */}
        {step === 3 && (
          <motion.div
            key="step-3"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="space-y-6"
          >
            <h2 className="font-display text-xl font-semibold text-ink">
              {t.publish.previewHeading}
            </h2>

            <div className="space-y-4 rounded-[var(--radius-container)] border border-border bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 font-mono text-sm tabular-nums text-ink">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Calendar
                      className="h-4 w-4 text-brand"
                      aria-hidden="true"
                    />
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
                  {vehicleModel || t.offers.vehicleLabel}
                  {vehicleColor ? ` · ${vehicleColor}` : ''}
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
                  <Route className="h-4 w-4 text-brand" aria-hidden="true" />
                  ~{estimatedKm} {t.common.kmUnit}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <Badge variant="neutral">
                  {t.driver.publishExtra.approvalModes[approvalMode]}
                </Badge>
                {createReturnTrip && (
                  <Badge variant="brand">
                    {t.offers.roundTripBadge} · {returnTime}
                  </Badge>
                )}
                {recurrenceDays.length > 0 && (
                  <Badge variant="neutral">
                    <Repeat className="h-3 w-3" aria-hidden="true" />
                    {recurrenceDays.map((d) => t.weekdays[d].short).join(' · ')} ·{' '}
                    {t.driver.publishExtra.weeksOption(weeksCount)}
                  </Badge>
                )}
              </div>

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

            {!editingOffer && (
              <div className="space-y-3 rounded-[var(--radius-control)] border border-border bg-surface-muted p-4">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={saveAsTemplate}
                    onChange={(e) => setSaveAsTemplate(e.target.checked)}
                    className="h-4 w-4 accent-brand"
                  />
                  <span className="text-sm font-medium text-ink">
                    {t.driver.publishExtra.saveAsTemplateLabel}
                  </span>
                </label>
                {saveAsTemplate && (
                  <input
                    type="text"
                    maxLength={80}
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder={t.driver.publishExtra.templateNamePlaceholder}
                    aria-label={t.driver.publishExtra.templateNamePlaceholder}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                  />
                )}
              </div>
            )}
          </motion.div>
        )}
        </AnimatePresence>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-6">
          {step < 3 ? (
            <Button
              key="publish-next-btn"
              type="button"
              variant="primary"
              size="touch"
              onClick={handleNextStep}
            >
              {t.publish.nextButton}
            </Button>
          ) : (
            <Button
              key="publish-submit-btn"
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
