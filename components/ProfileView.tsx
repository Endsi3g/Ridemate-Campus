'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  Car,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  ImagePlus,
  Lock,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Snowflake,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  FavoriteCorridor,
  TrunkCapacity,
  UserProfile,
  VehicleBodyType,
  VehiclePowertrain,
} from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { DriverReadinessCard } from '@/components/driver/DriverReadinessCard';
import { DriverRegularsPanel } from '@/components/driver/DriverRegularsPanel';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  findMatchingSpotCoords,
  groupSchoolsByCategory,
  localizeSchoolName,
  RIDE_PREFERENCE_KEYS,
  validatePhotoDataUrl,
  type ReportReason,
  type RidePreferenceKey,
} from '@/lib/ridemate-rules';
import { formatRideDate } from '@/lib/i18n';
import {
  dispatchAppNotification,
  getBrowserNotificationState,
  isIosNonStandaloneSafari,
  isLocalNotificationPreferenceOn,
  requestDeviceNotificationPermission,
  setLocalNotificationPreference,
  type BrowserNotificationState,
} from '@/lib/notifications';
import { cn } from '@/lib/utils';

type ProfilePageMode = 'profile' | 'privacy' | 'data';
type ProfileTab = 'identity' | 'vehicle';

const VALID_TABS = new Set<ProfileTab>(['identity', 'vehicle']);

async function compressImageFileToDataUrl(
  file: File,
  options: { maxDim: number; quality: number }
): Promise<string | null> {
  if (!file.type.startsWith('image/') || file.size > 12_000_000) {
    return null;
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        resolve(null);
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, options.maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', options.quality);
        if (!validatePhotoDataUrl(dataUrl).valid) {
          resolve(canvas.toDataURL('image/jpeg', 0.68));
          return;
        }
        resolve(dataUrl);
      };
      img.onerror = () => resolve(null);
      img.src = reader.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export function ProfileView({
  pageMode = 'profile',
}: {
  pageMode?: ProfilePageMode;
}) {
  const router = useRouter();
  const { t } = useThemeLocale();
  const { currentUser, sessionReady } = useRideMateStore();

  if (!sessionReady) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <Skeleton className="h-12 w-full rounded-[var(--radius-control)]" />
        <Skeleton className="h-72 w-full rounded-[var(--radius-container)]" />
      </div>
    );
  }

  if (!currentUser) {
    const nextPath =
      pageMode === 'privacy'
        ? '/profile/privacy'
        : pageMode === 'data'
          ? '/profile/data'
          : '/profile';
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={t.errors.signInRequiredTitle}
          body={t.errors.signInRequiredBody}
          actionLabel={t.errors.signInCta}
          onAction={() => router.push(`/auth?next=${encodeURIComponent(nextPath)}`)}
        />
      </div>
    );
  }

  return (
    <ProfileViewContent
      key={`${currentUser.id}-${pageMode}`}
      currentUser={currentUser}
      pageMode={pageMode}
    />
  );
}

function ProfileViewContent({
  currentUser,
  pageMode,
}: {
  currentUser: UserProfile;
  pageMode: ProfilePageMode;
}) {
  const router = useRouter();
  const { t, locale, setLocale, theme, setTheme } = useThemeLocale();
  const { schools, blockedUsers, adminReports, refreshAll } =
    useRideMateStore();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  useEffect(() => {
    if (typeof window === 'undefined' || pageMode !== 'profile') return;
    const raw = new URLSearchParams(window.location.search).get('tab');
    if (raw === 'privacy') {
      router.replace('/profile/privacy');
    } else if (raw === 'account') {
      router.replace('/profile/data');
    }
  }, [pageMode, router]);

  const [activeTab, setActiveTab] = useState<ProfileTab>(() => {
    if (typeof window === 'undefined') return 'identity';
    const raw = new URLSearchParams(window.location.search).get('tab');
    return raw && VALID_TABS.has(raw as ProfileTab)
      ? (raw as ProfileTab)
      : 'identity';
  });

  const handleSelectTab = (tab: ProfileTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (tab === 'identity') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', tab);
      }
      window.history.replaceState(null, '', url.toString());
    }
  };

  const [firstName, setFirstName] = useState(currentUser.firstName);
  const [schoolId, setSchoolId] = useState<number>(
    currentUser.schoolId ?? schools[0]?.id ?? 1
  );
  const [commuteRole, setCommuteRole] = useState<'driver' | 'passenger' | 'both'>(
    currentUser.commuteRole ?? 'both'
  );
  const [nurturingOptIn, setNurturingOptIn] = useState(
    currentUser.nurturingOptIn ?? true
  );
  const [showSchoolOnProfile, setShowSchoolOnProfile] = useState(
    currentUser.showSchoolOnProfile ?? true
  );
  const [allowDirectMessages, setAllowDirectMessages] = useState(
    currentUser.allowDirectMessages ?? true
  );
  const [sameSchoolOnly, setSameSchoolOnly] = useState(
    currentUser.sameSchoolOnly ?? false
  );
  const [hideAvatarPublicly, setHideAvatarPublicly] = useState(
    currentUser.hideAvatarPublicly ?? false
  );
  const [vehicleModel, setVehicleModel] = useState(
    currentUser.vehicleModel ?? ''
  );
  const [vehicleColor, setVehicleColor] = useState(
    currentUser.vehicleColor ?? ''
  );
  const [vehicleBodyType, setVehicleBodyType] = useState<VehicleBodyType>(
    currentUser.vehicleBodyType ?? 'sedan'
  );
  const [vehiclePowertrain, setVehiclePowertrain] = useState<VehiclePowertrain>(
    currentUser.vehiclePowertrain ?? 'gas'
  );
  const [trunkCapacity, setTrunkCapacity] = useState<TrunkCapacity>(
    currentUser.trunkCapacity ?? 'medium'
  );
  const [winterTiresEquipped, setWinterTiresEquipped] = useState(
    Boolean(currentUser.winterTiresEquipped)
  );
  const [licensePlate, setLicensePlate] = useState(
    currentUser.licensePlate ?? ''
  );
  const [revealFullPlateAtPickup, setRevealFullPlateAtPickup] = useState(
    Boolean(currentUser.revealFullPlateAtPickup)
  );
  const [driverAttestationAccepted, setDriverAttestationAccepted] = useState(
    Boolean(currentUser.driverAttestationAcceptedAt)
  );
  const [favoriteCorridors, setFavoriteCorridors] = useState<FavoriteCorridor[]>(
    currentUser.favoriteCorridors ?? []
  );
  const [corridorOrigin, setCorridorOrigin] = useState('');
  const [corridorDest, setCorridorDest] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    currentUser.avatarUrl ?? null
  );
  const [bannerUrl, setBannerUrl] = useState<string | null>(
    currentUser.bannerUrl ?? null
  );
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [bannerBusy, setBannerBusy] = useState(false);

  const [defaultSeats, setDefaultSeats] = useState(
    currentUser.defaultSeats ?? 3
  );
  const [preferredAmenities, setPreferredAmenities] = useState<string[]>(
    currentUser.preferredAmenities ?? []
  );
  const [bio, setBio] = useState(currentUser.bio ?? '');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [unblockBusyId, setUnblockBusyId] = useState<number | null>(null);
  const [reportFilter, setReportFilter] = useState<
    'all' | 'open' | 'reviewed' | 'resolved'
  >('all');
  const [reportBusyId, setReportBusyId] = useState<number | null>(null);
  const [notifState, setNotifState] = useState<BrowserNotificationState>(() =>
    getBrowserNotificationState()
  );
  const [notifEnabled, setNotifEnabled] = useState<boolean>(() =>
    isLocalNotificationPreferenceOn()
  );
  const [iosNonStandalone, setIosNonStandalone] = useState(false);

  useEffect(() => {
    const sync = () => {
      setNotifState(getBrowserNotificationState());
      setNotifEnabled(isLocalNotificationPreferenceOn());
      setIosNonStandalone(isIosNonStandaloneSafari());
    };
    sync();
    window.addEventListener('ridemate-notif-pref-changed', sync);
    return () =>
      window.removeEventListener('ridemate-notif-pref-changed', sync);
  }, []);

  const persistMediaPatch = async (
    kind: 'avatar' | 'banner',
    nextUrl: string | null
  ) => {
    const prev = kind === 'avatar' ? avatarUrl : bannerUrl;
    if (kind === 'avatar') {
      setAvatarBusy(true);
      setAvatarUrl(nextUrl);
    } else {
      setBannerBusy(true);
      setBannerUrl(nextUrl);
    }
    try {
      await api.updateProfile(
        kind === 'avatar' ? { avatarUrl: nextUrl } : { bannerUrl: nextUrl }
      );
      await refreshAll();
      pushToast({
        message:
          kind === 'avatar'
            ? t.profile.photoSavedToast
            : t.profile.bannerSavedToast,
        variant: 'success',
      });
    } catch (err) {
      if (kind === 'avatar') setAvatarUrl(prev);
      else setBannerUrl(prev);
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      if (kind === 'avatar') setAvatarBusy(false);
      else setBannerBusy(false);
    }
  };

  const handleAvatarFile = async (file: File | undefined) => {
    if (!file) return;
    const dataUrl = await compressImageFileToDataUrl(file, {
      maxDim: 320,
      quality: 0.85,
    });
    if (!dataUrl) {
      pushToast({ message: t.profile.photoInvalidError, variant: 'error' });
      return;
    }
    await persistMediaPatch('avatar', dataUrl);
  };

  const handleBannerFile = async (file: File | undefined) => {
    if (!file) return;
    const dataUrl = await compressImageFileToDataUrl(file, {
      maxDim: 1200,
      quality: 0.82,
    });
    if (!dataUrl) {
      pushToast({ message: t.profile.photoInvalidError, variant: 'error' });
      return;
    }
    await persistMediaPatch('banner', dataUrl);
  };

  const handleEnableNotifications = async () => {
    const res = await requestDeviceNotificationPermission();
    setNotifState(res);
    setNotifEnabled(res === 'granted');
    if (res === 'granted') {
      pushToast({
        message: t.profile.notificationsSection.enabledToast,
        variant: 'success',
      });
      void dispatchAppNotification({
        title: t.profile.notificationsSection.testNotifTitle,
        body: t.profile.notificationsSection.testNotifBody,
      });
    }
  };

  const handleTogglePauseNotifications = () => {
    const next = !notifEnabled;
    setLocalNotificationPreference(next);
    setNotifEnabled(next);
    pushToast({
      message: next
        ? t.profile.notificationsSection.enabledToast
        : t.profile.notificationsSection.disabledToast,
      variant: next ? 'success' : 'info',
    });
  };

  const handleSendTestNotification = async () => {
    await dispatchAppNotification({
      title: t.profile.notificationsSection.testNotifTitle,
      body: t.profile.notificationsSection.testNotifBody,
    });
  };

  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return adminReports;
    return adminReports.filter((r) => r.status === reportFilter);
  }, [adminReports, reportFilter]);

  const toggleAmenity = (key: string) => {
    setPreferredAmenities((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleAddCorridor = () => {
    const orig = corridorOrigin.trim();
    const dest = corridorDest.trim();
    if (orig.length < 2 || dest.length < 2) return;
    const oCoords = findMatchingSpotCoords(orig);
    const dCoords = findMatchingSpotCoords(dest);
    const next: FavoriteCorridor = {
      id: `cor-${Date.now()}`,
      label: `${orig} → ${dest}`,
      origin: orig,
      destination: dest,
      originLat: oCoords?.lat ?? null,
      originLng: oCoords?.lng ?? null,
      destinationLat: dCoords?.lat ?? null,
      destinationLng: dCoords?.lng ?? null,
    };
    setFavoriteCorridors((prev) => [...prev.slice(0, 5), next]);
    setCorridorOrigin('');
    setCorridorDest('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      await api.updateProfile({
        firstName,
        schoolId,
        commuteRole,
        nurturingOptIn,
        showSchoolOnProfile,
        allowDirectMessages,
        sameSchoolOnly,
        hideAvatarPublicly,
        avatarUrl,
        bannerUrl,
        vehicleModel,
        vehicleColor,
        vehicleBodyType,
        vehiclePowertrain,
        trunkCapacity,
        winterTiresEquipped,
        licensePlate: licensePlate.trim().toUpperCase(),
        revealFullPlateAtPickup,
        driverAttestationAccepted,
        favoriteCorridors,
        defaultSeats,
        preferredAmenities,
        bio,
      });
      await refreshAll();
      track('driver_readiness_updated', {
        commuteRole,
        winterTiresEquipped,
        powertrain: vehiclePowertrain,
      });
      pushToast({ message: t.profile.savedMessage, variant: 'success' });
    } catch (err) {
      const apiErr = err as ApiError;
      setSaveError(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportLaw25 = async () => {
    setExporting(true);
    try {
      const data = await api.exportPersonalData();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ridemate-law25-${currentUser.id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      track('law25_export', { userId: currentUser.id });
      pushToast({ message: t.profile.exportDataSuccess, variant: 'success' });
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await api.deleteAccount();
      await refreshAll();
      setDeleteOpen(false);
      router.push('/');
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const livePreviewUser: UserProfile = {
    ...currentUser,
    commuteRole,
    avatarUrl,
    bannerUrl,
    bio,
    vehicleModel,
    vehicleColor,
    vehicleBodyType,
    vehiclePowertrain,
    trunkCapacity,
    winterTiresEquipped,
    licensePlate,
    revealFullPlateAtPickup,
    driverAttestationAcceptedAt: driverAttestationAccepted
      ? (currentUser.driverAttestationAcceptedAt ?? 'accepted')
      : null,
    favoriteCorridors,
  };

  const focusSection = (
    key:
      | 'email'
      | 'vehicle'
      | 'attestation'
      | 'profile_or_corridor'
      | 'winter_tires'
  ) => {
    if (key === 'email' || key === 'profile_or_corridor') {
      handleSelectTab('identity');
    } else {
      handleSelectTab('vehicle');
    }
    const idMap: Record<typeof key, string> = {
      email: 'profile-email',
      vehicle: 'profile-vehicle',
      attestation: 'profile-attestation',
      profile_or_corridor: 'profile-bio',
      winter_tires: 'profile-winter-tires',
    };
    window.setTimeout(() => {
      const el = document.getElementById(idMap[key]);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    }, 60);
  };

  const currentSchoolName = useMemo(() => {
    const matched = schools.find((s) => s.id === schoolId);
    if (!matched) return currentUser.schoolName ?? 'CSSDA';
    return localizeSchoolName(matched.nameFr ?? matched.name, locale);
  }, [schools, schoolId, currentUser.schoolName, locale]);

  const tabItems = [
    { id: 'identity' as const, label: t.profile.tabs.identity, icon: User },
    { id: 'vehicle' as const, label: t.profile.tabs.vehicle, icon: Car },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      {pageMode === 'profile' ? (
        <div className="flex items-center justify-between gap-3">
          <nav
            role="tablist"
            aria-label={t.profile.heading}
            className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-[var(--radius-control)] border border-border bg-surface p-1"
          >
            {tabItems.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectTab(tab.id)}
                  className={cn(
                    'inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[calc(var(--radius-control)-2px)] px-3.5 text-xs font-medium transition-colors duration-150 sm:text-sm',
                    active
                      ? 'bg-brand text-brand-fg'
                      : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
                  )}
                >
                  <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      ) : (
        <header className="space-y-3 border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/profile"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-control)] text-sm font-medium text-ink-soft transition-colors hover:text-ink"
            >
              <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.profile.backToProfile}</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              {pageMode !== 'privacy' && (
                <Link
                  href="/profile/privacy"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-xs font-medium text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  <Shield className="size-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.profile.openPrivacyPage}</span>
                </Link>
              )}
              {pageMode !== 'data' && (
                <Link
                  href="/profile/data"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-xs font-medium text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  <Database className="size-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.profile.openDataPage}</span>
                </Link>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {pageMode === 'privacy'
                ? t.profile.privacyPageTitle
                : t.profile.dataPageTitle}
            </h1>
            <p className="text-sm text-ink-soft">
              {pageMode === 'privacy'
                ? t.profile.privacyPageSubtitle
                : t.profile.dataPageSubtitle}
            </p>
          </div>
        </header>
      )}

      {saveError && (
        <ErrorBanner
          whatHappened={t.errors.whatHappenedDefault}
          whatToDo={saveError}
        />
      )}

      {/* TAB 1 (Profile default): Identity & Display Preferences FIRST */}
      {pageMode === 'profile' && activeTab === 'identity' && (
        <form
          onSubmit={handleSave}
          className="overflow-hidden rounded-[var(--radius-container)] border border-border bg-surface"
          noValidate
        >
          {/* Compact Cover Banner + Avatar & Photo Header */}
          <div className="relative h-24 w-full bg-gradient-to-br from-brand/15 via-surface-muted to-brand/5 sm:h-28">
            {bannerUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={bannerUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            )}

            <div className="absolute right-3 top-2.5 flex items-center gap-2">
              <label
                className={cn(
                  'inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface/95 px-2.5 text-xs font-medium text-ink shadow-[var(--shadow-elevated)] backdrop-blur-sm transition-colors duration-150 hover:bg-surface',
                  bannerBusy && 'pointer-events-none opacity-70'
                )}
              >
                {bannerBusy ? (
                  <Spinner className="size-3.5 text-brand" aria-hidden="true" />
                ) : (
                  <ImagePlus
                    className="size-3.5 text-brand"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {bannerUrl
                    ? t.profile.bannerChangeLabel
                    : t.profile.bannerUploadLabel}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={bannerBusy}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleBannerFile(f);
                  }}
                />
              </label>

              {bannerUrl && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={bannerBusy}
                  aria-label={t.profile.bannerRemoveLabel}
                  onClick={() => void persistMediaPatch('banner', null)}
                  className="h-9 bg-surface/95 backdrop-blur-sm"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>

          <div className="border-b border-border px-5 pb-4 pt-0 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex min-w-0 items-end gap-3.5">
                <div className="relative -mt-8 w-fit shrink-0 sm:-mt-10">
                  <Avatar className="size-16 border-4 border-surface bg-surface shadow-[var(--shadow-elevated)] sm:size-20">
                    {avatarUrl && <AvatarImage src={avatarUrl} alt={firstName} />}
                    <AvatarFallback className="bg-surface-muted font-display text-xl font-semibold text-ink sm:text-2xl">
                      {(firstName || 'E').slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>

                  <label
                    title={t.profile.photoChangeLabel}
                    aria-label={t.profile.photoChangeLabel}
                    className={cn(
                      'absolute -bottom-1 -right-1 flex size-7 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-ink shadow-[var(--shadow-elevated)] transition-colors hover:bg-surface-muted focus-within:outline-2 focus-within:outline-brand',
                      avatarBusy && 'pointer-events-none opacity-70'
                    )}
                  >
                    {avatarBusy ? (
                      <Spinner className="size-3 text-brand" aria-hidden="true" />
                    ) : (
                      <Camera className="size-3" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={avatarBusy}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        void handleAvatarFile(f);
                      }}
                    />
                  </label>
                </div>

                <div className="min-w-0 pb-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
                      {firstName || currentUser.firstName}
                    </span>
                    <Badge variant={currentUser.emailVerified ? 'success' : 'warning'}>
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      {currentUser.emailVerified
                        ? t.auth.verifiedBadge
                        : t.auth.unverifiedBadge}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-ink-soft">
                    {currentSchoolName}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label
                  className={cn(
                    'inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted',
                    avatarBusy && 'pointer-events-none opacity-70'
                  )}
                >
                  {avatarBusy ? (
                    <Spinner className="size-3.5 text-brand" aria-hidden="true" />
                  ) : (
                    <Camera className="size-3.5 text-ink-soft" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{t.profile.photoChangeLabel}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={avatarBusy}
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleAvatarFile(f);
                    }}
                  />
                </label>

                {avatarUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    loading={avatarBusy}
                    className="shrink-0 whitespace-nowrap"
                    onClick={() => void persistMediaPatch('avatar', null)}
                  >
                    {t.driver.vehicle.avatarRemoveLabel}
                  </Button>
                )}

                {commuteRole !== 'passenger' && (
                  <Link
                    href={`/drivers/${currentUser.id}`}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-[var(--radius-control)] px-2 text-xs font-medium text-brand hover:underline"
                  >
                    <span>{t.driver.vehicle.viewPublicDriverProfile}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
              {t.profile.identitySectionTitle}
            </h1>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
              <div className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="profile-email" className="text-sm font-medium text-ink">
                    {t.profile.emailLabel}
                  </Label>
                  <Input
                    id="profile-email"
                    type="email"
                    readOnly
                    value={currentUser.schoolEmail}
                    className="h-11 border-border bg-surface-muted px-4 font-mono text-sm text-ink-soft"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="profile-firstname" className="text-sm font-medium text-ink">
                    {t.profile.firstNameLabel}
                  </Label>
                  <Input
                    id="profile-firstname"
                    type="text"
                    required
                    maxLength={60}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="h-11 border-border bg-surface px-4 text-sm text-ink"
                  />
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="profile-school"
                    className="block text-sm font-medium text-ink"
                  >
                    {t.profile.schoolLabel}
                  </label>
                  <select
                    id="profile-school"
                    value={schoolId}
                    onChange={(e) => setSchoolId(Number(e.target.value))}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                  >
                    {groupSchoolsByCategory(schools, locale).map((group) => (
                      <optgroup key={group.key} label={group.label}>
                        {group.schools.map((s) => (
                          <option key={s.id} value={s.id}>
                            {localizeSchoolName(s.nameFr ?? s.name, locale)}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <span className="block text-sm font-medium text-ink">
                    {t.profile.commuteRoleLabel}
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(['passenger', 'driver', 'both'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={commuteRole === r}
                        onClick={() => setCommuteRole(r)}
                        className={cn(
                          'min-h-[44px] rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97]',
                          commuteRole === r
                            ? 'border-brand bg-brand/10 text-brand'
                            : 'border-border bg-surface text-ink-soft hover:text-ink'
                        )}
                      >
                        {t.onboarding.roles[r].title}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <span className="block text-sm font-medium text-ink">
                      {t.profile.languageLabel}
                    </span>
                    <div className="flex gap-2">
                      {(['fr', 'en'] as const).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          aria-pressed={locale === lang}
                          onClick={() => setLocale(lang)}
                          className={cn(
                            'min-h-[44px] flex-1 whitespace-nowrap rounded-[var(--radius-control)] border px-2.5 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97] sm:text-sm',
                            locale === lang
                              ? 'border-brand bg-brand/10 text-brand'
                              : 'border-border bg-surface text-ink-soft hover:text-ink'
                          )}
                        >
                          {lang === 'fr' ? 'Français' : 'English'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-sm font-medium text-ink">
                      {t.profile.themeLabel}
                    </span>
                    <div className="flex gap-2">
                      {(['light', 'dark'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={theme === mode}
                          onClick={() => setTheme(mode)}
                          className={cn(
                            'min-h-[44px] flex-1 whitespace-nowrap rounded-[var(--radius-control)] border px-2.5 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97] sm:text-sm',
                            theme === mode
                              ? 'border-brand bg-brand/10 text-brand'
                              : 'border-border bg-surface text-ink-soft hover:text-ink'
                          )}
                        >
                          {mode === 'light' ? t.nav.themeLight : t.nav.themeDark}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <Label htmlFor="profile-bio" className="text-sm font-medium text-ink">
                      {t.profile.bioLabel}
                    </Label>
                    <span className="text-xs text-ink-soft">
                      {t.common.optionalTag}
                    </span>
                  </div>
                  <Textarea
                    id="profile-bio"
                    rows={4}
                    maxLength={300}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder={t.profile.bioPlaceholder}
                    className="border-border bg-surface p-3 text-sm text-ink"
                  />
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={nurturingOptIn}
                    onChange={(e) => setNurturingOptIn(e.target.checked)}
                    className="h-4 w-4 accent-brand"
                  />
                  <span className="text-sm text-ink">
                    {t.profile.nurturingOptInLabel}
                  </span>
                </label>
              </div>
            </div>

            <div className="border-t border-border/70 pt-4">
              <Button type="submit" variant="primary" size="touch" loading={saving}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {t.profile.saveButton}
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: Vehicle, Readiness & Driving Defaults */}
      {pageMode === 'profile' && activeTab === 'vehicle' && (
        <div className="space-y-6">
          {commuteRole !== 'passenger' && (
            <DriverReadinessCard
              user={livePreviewUser}
              onSelectItem={focusSection}
              showPublishLink
            />
          )}

          <form
            onSubmit={handleSave}
            className="space-y-6 rounded-[var(--radius-container)] border border-border bg-surface p-5 sm:p-6"
            noValidate
          >
            <h2 className="font-display text-xl font-semibold text-ink">
              {t.profile.vehicleSectionTitle}
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="profile-vehicle" className="text-sm font-medium text-ink">
                  {t.publish.vehicleModelLabel}
                </Label>
                <Input
                  id="profile-vehicle"
                  type="text"
                  maxLength={80}
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder={t.publish.vehicleModelPlaceholder}
                  className="h-11 border-border bg-surface px-4 text-sm text-ink"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="profile-color" className="text-sm font-medium text-ink">
                  {t.publish.vehicleColorLabel}
                </Label>
                <Input
                  id="profile-color"
                  type="text"
                  maxLength={40}
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  placeholder={t.publish.vehicleColorPlaceholder}
                  className="h-11 border-border bg-surface px-4 text-sm text-ink"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="profile-bodytype"
                  className="block text-sm font-medium text-ink"
                >
                  {t.driver.vehicle.bodyTypeLabel}
                </label>
                <select
                  id="profile-bodytype"
                  value={vehicleBodyType}
                  onChange={(e) =>
                    setVehicleBodyType(e.target.value as VehicleBodyType)
                  }
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                >
                  {(
                    ['compact', 'sedan', 'hatchback', 'suv', 'minivan'] as const
                  ).map((bt) => (
                    <option key={bt} value={bt}>
                      {t.driver.vehicle.bodyTypes[bt]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="profile-trunk"
                  className="block text-sm font-medium text-ink"
                >
                  {t.driver.vehicle.trunkLabel}
                </label>
                <select
                  id="profile-trunk"
                  value={trunkCapacity}
                  onChange={(e) =>
                    setTrunkCapacity(e.target.value as TrunkCapacity)
                  }
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                >
                  {(['backpacks', 'medium', 'large'] as const).map((cap) => (
                    <option key={cap} value={cap}>
                      {t.driver.vehicle.trunks[cap]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <span className="block text-sm font-medium text-ink">
                  {t.driver.vehicle.powertrainLabel}
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(['gas', 'hybrid', 'ev'] as const).map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      aria-pressed={vehiclePowertrain === pt}
                      onClick={() => setVehiclePowertrain(pt)}
                      className={cn(
                        'min-h-[44px] rounded-[var(--radius-control)] border px-2 text-xs font-medium transition-colors duration-150',
                        vehiclePowertrain === pt
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border bg-surface text-ink-soft hover:text-ink'
                      )}
                    >
                      {t.driver.vehicle.powertrains[pt]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="profile-seats" className="text-sm font-medium text-ink">
                  {t.onboarding.defaultSeatsLabel}
                </Label>
                <select
                  id="profile-seats"
                  value={defaultSeats}
                  onChange={(e) => setDefaultSeats(Number(e.target.value))}
                  className="h-11 w-32 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex min-h-[44px] items-center justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-bg p-3.5">
              <Label
                htmlFor="profile-winter-tires"
                className="flex cursor-pointer flex-col items-start gap-0.5"
              >
                <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Snowflake className="h-4 w-4 text-brand" aria-hidden="true" />
                  {t.driver.vehicle.winterTiresLabel}
                </span>
                <span className="text-xs font-normal text-ink-soft">
                  {t.driver.vehicle.winterTiresHint}
                </span>
              </Label>
              <Switch
                id="profile-winter-tires"
                checked={winterTiresEquipped}
                onCheckedChange={setWinterTiresEquipped}
              />
            </div>

            {/* Confidential License Plate (Law 25) */}
            <div className="space-y-3 rounded-[var(--radius-control)] border border-border bg-surface-muted p-4">
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="profile-plate"
                    className="flex items-center gap-1.5 text-sm font-medium text-ink"
                  >
                    <Lock className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                    {t.driver.vehicle.plateLabel}
                  </label>
                  <span className="text-xs text-ink-soft">
                    {t.common.optionalTag}
                  </span>
                </div>
                <input
                  id="profile-plate"
                  type="text"
                  maxLength={12}
                  value={licensePlate}
                  onChange={(e) => setLicensePlate(e.target.value.toUpperCase())}
                  placeholder={t.driver.vehicle.platePlaceholder}
                  className="h-11 w-full max-w-[240px] rounded-[var(--radius-control)] border border-border bg-surface px-4 font-mono text-sm uppercase tracking-wider text-ink"
                />
                <p className="text-xs leading-relaxed text-ink-soft">
                  {t.driver.vehicle.platePrivacyNote}
                </p>
              </div>

              {licensePlate.trim().length > 0 && (
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={revealFullPlateAtPickup}
                    onChange={(e) => setRevealFullPlateAtPickup(e.target.checked)}
                    className="h-4 w-4 accent-brand"
                  />
                  <span className="text-sm text-ink">
                    {t.driver.vehicle.revealFullPlateLabel}
                  </span>
                </label>
              )}
            </div>

            {/* Driver Non-Profit CSSDA Attestation */}
            <div className="space-y-2 rounded-[var(--radius-control)] border border-border bg-bg p-4">
              <p className="text-sm font-semibold text-ink">
                {t.driver.vehicle.attestationTitle}
              </p>
              <div className="flex min-h-[44px] items-center justify-between gap-4">
                <Label
                  htmlFor="profile-attestation"
                  className="cursor-pointer text-sm font-normal text-ink"
                >
                  {t.driver.vehicle.attestationLabel}
                </Label>
                <Switch
                  id="profile-attestation"
                  checked={driverAttestationAccepted}
                  onCheckedChange={setDriverAttestationAccepted}
                />
              </div>
            </div>

            {/* Regular Corridors */}
            <div className="space-y-3">
              <span className="block text-sm font-medium text-ink">
                {t.driver.vehicle.corridorsTitle}
              </span>
              {favoriteCorridors.length === 0 ? (
                <p className="text-xs text-ink-soft">
                  {t.driver.vehicle.corridorsEmpty}
                </p>
              ) : (
                <ul className="space-y-2">
                  {favoriteCorridors.map((cor) => (
                    <li
                      key={cor.id}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-bg px-3.5 py-2.5 text-sm text-ink"
                    >
                      <span className="truncate font-medium">{cor.label}</span>
                      <button
                        type="button"
                        aria-label={t.driver.vehicle.removeCorridorAria}
                        onClick={() =>
                          setFavoriteCorridors((prev) =>
                            prev.filter((c) => c.id !== cor.id)
                          )
                        }
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input
                  type="text"
                  value={corridorOrigin}
                  onChange={(e) => setCorridorOrigin(e.target.value)}
                  placeholder={t.driver.vehicle.corridorOriginPlaceholder}
                  aria-label={t.driver.vehicle.corridorOriginPlaceholder}
                  className="h-11 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                />
                <input
                  type="text"
                  value={corridorDest}
                  onChange={(e) => setCorridorDest(e.target.value)}
                  placeholder={t.driver.vehicle.corridorDestPlaceholder}
                  aria-label={t.driver.vehicle.corridorDestPlaceholder}
                  className="h-11 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink"
                />
                <Button
                  variant="outline"
                  disabled={
                    corridorOrigin.trim().length < 2 ||
                    corridorDest.trim().length < 2
                  }
                  onClick={handleAddCorridor}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t.driver.vehicle.addCorridorCta}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-ink">
                {t.onboarding.amenitiesLabel}
              </span>
              <div className="flex flex-wrap gap-2">
                {RIDE_PREFERENCE_KEYS.map((prefKey: RidePreferenceKey) => {
                  const active = preferredAmenities.includes(prefKey);
                  return (
                    <button
                      key={prefKey}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleAmenity(prefKey)}
                      className={cn(
                        'min-h-[40px] rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97]',
                        preferredAmenities.includes(prefKey)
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

            <div>
              <Button type="submit" variant="primary" size="touch" loading={saving}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {t.profile.saveButton}
              </Button>
            </div>
          </form>

          {commuteRole !== 'passenger' && <DriverRegularsPanel />}
        </div>
      )}

      {/* PAGE: Privacy & Notifications (/profile/privacy) */}
      {pageMode === 'privacy' && (
        <div className="space-y-6">
          {/* Mobile & Browser Push Notifications */}
          <section className="space-y-4 rounded-[var(--radius-container)] border border-border bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                {t.profile.notificationsSection.title}
              </h2>
              <Badge
                variant={
                  notifState === 'granted' && notifEnabled
                    ? 'success'
                    : notifState === 'denied'
                      ? 'danger'
                      : 'neutral'
                }
              >
                {notifState === 'granted' && notifEnabled
                  ? t.profile.notificationsSection.statusEnabled
                  : notifState === 'denied'
                    ? t.profile.notificationsSection.statusDenied
                    : notifState === 'unsupported'
                      ? t.profile.notificationsSection.statusUnsupported
                      : t.profile.notificationsSection.statusPrompt}
              </Badge>
            </div>
            <p className="text-sm text-ink-soft">
              {t.profile.notificationsSection.subtitle}
            </p>

            {iosNonStandalone && notifState === 'unsupported' && (
              <div className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-border bg-bg p-3 text-xs leading-relaxed text-ink-soft">
                <Smartphone
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{t.profile.notificationsSection.iosPwaHint}</span>
              </div>
            )}

            {notifState === 'denied' && (
              <p className="text-xs leading-relaxed text-danger">
                {t.profile.notificationsSection.deniedHelp}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {notifState !== 'granted' ? (
                <Tooltip content={t.profile.notificationsSection.enableButton}>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={
                      notifState === 'denied' || notifState === 'unsupported'
                    }
                    onClick={() => void handleEnableNotifications()}
                  >
                    <Bell
                      className="h-4 w-4 text-brand"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    {t.profile.notificationsSection.enableButton}
                  </Button>
                </Tooltip>
              ) : (
                <>
                  <Tooltip
                    content={
                      notifEnabled
                        ? t.profile.notificationsSection.disableButton
                        : t.profile.notificationsSection.enableButton
                    }
                  >
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleTogglePauseNotifications}
                    >
                      {notifEnabled ? (
                        <BellOff
                          className="h-4 w-4 text-ink-soft"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : (
                        <Bell
                          className="h-4 w-4 text-brand"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                      {notifEnabled
                        ? t.profile.notificationsSection.disableButton
                        : t.profile.notificationsSection.enableButton}
                    </Button>
                  </Tooltip>

                  {notifEnabled && (
                    <Tooltip content={t.profile.notificationsSection.testButton}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="compact"
                        onClick={() => void handleSendTestNotification()}
                      >
                        {t.profile.notificationsSection.testButton}
                      </Button>
                    </Tooltip>
                  )}
                </>
              )}
            </div>

            <p className="border-t border-border pt-3 text-xs leading-relaxed text-ink-soft">
              {t.profile.notificationsSection.emailAlertsNote}
            </p>
          </section>

          {/* Law 25 Privacy Controls */}
          <form
            onSubmit={handleSave}
            className="space-y-4 rounded-[var(--radius-container)] border border-border bg-surface p-5 sm:p-6"
            noValidate
          >
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-ink">
                {t.profile.privacySectionTitle}
              </h2>
              <p className="text-sm text-ink-soft">
                {t.profile.privacySectionSubtitle}
              </p>
            </div>

            <div className="divide-y divide-border">
              <div className="flex items-start justify-between gap-4 py-3 first:pt-0">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="privacy-show-school"
                    className="text-sm font-medium text-ink"
                  >
                    {t.profile.showSchoolOnProfileLabel}
                  </Label>
                  <p className="text-xs text-ink-soft">
                    {t.profile.showSchoolOnProfileDesc}
                  </p>
                </div>
                <Switch
                  id="privacy-show-school"
                  checked={showSchoolOnProfile}
                  onCheckedChange={setShowSchoolOnProfile}
                />
              </div>

              <div className="flex items-start justify-between gap-4 py-3">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="privacy-allow-dm"
                    className="text-sm font-medium text-ink"
                  >
                    {t.profile.allowDirectMessagesLabel}
                  </Label>
                  <p className="text-xs text-ink-soft">
                    {t.profile.allowDirectMessagesDesc}
                  </p>
                </div>
                <Switch
                  id="privacy-allow-dm"
                  checked={allowDirectMessages}
                  onCheckedChange={setAllowDirectMessages}
                />
              </div>

              <div className="flex items-start justify-between gap-4 py-3">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="privacy-same-school"
                    className="text-sm font-medium text-ink"
                  >
                    {t.profile.sameSchoolOnlyLabel}
                  </Label>
                  <p className="text-xs text-ink-soft">
                    {t.profile.sameSchoolOnlyDesc}
                  </p>
                </div>
                <Switch
                  id="privacy-same-school"
                  checked={sameSchoolOnly}
                  onCheckedChange={setSameSchoolOnly}
                />
              </div>

              <div className="flex items-start justify-between gap-4 py-3 last:pb-0">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="privacy-hide-avatar"
                    className="text-sm font-medium text-ink"
                  >
                    {t.profile.hideAvatarPubliclyLabel}
                  </Label>
                  <p className="text-xs text-ink-soft">
                    {t.profile.hideAvatarPubliclyDesc}
                  </p>
                </div>
                <Switch
                  id="privacy-hide-avatar"
                  checked={hideAvatarPublicly}
                  onCheckedChange={setHideAvatarPublicly}
                />
              </div>
            </div>

            <div className="pt-2">
              <Button type="submit" variant="primary" size="touch" loading={saving}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {t.profile.saveButton}
              </Button>
            </div>
          </form>

          {/* Blocked Users */}
          <section className="space-y-4 rounded-[var(--radius-container)] border border-border bg-surface p-5 sm:p-6">
            <h2 className="font-display text-xl font-semibold text-ink">
              {t.profile.blockedSectionTitle}
            </h2>
            {blockedUsers.length === 0 ? (
              <p className="text-sm text-ink-soft">{t.profile.blockedEmpty}</p>
            ) : (
              <ul className="space-y-2">
                {blockedUsers.map((b) => (
                  <li
                    key={b.id}
                    className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-bg px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-ink">{b.firstName}</p>
                      <p className="text-xs text-ink-soft">{b.schoolName}</p>
                    </div>
                    <Button
                      variant="outline"
                      size="compact"
                      loading={unblockBusyId === b.id}
                      onClick={async () => {
                        setUnblockBusyId(b.id);
                        try {
                          await api.unblockUser(b.id);
                          await refreshAll();
                        } finally {
                          setUnblockBusyId(null);
                        }
                      }}
                    >
                      {t.profile.unblockButton}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* PAGE: Data Access & Quebec Law 25 (/profile/data) */}
      {pageMode === 'data' && (
        <div className="space-y-6">
          <section className="space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                {t.profile.law25SummaryTitle}
              </h2>
              <Link
                href="/legal?tab=privacy"
                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-brand hover:underline"
              >
                <span>{t.profile.openLegalLink}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <ul className="space-y-2 text-sm leading-relaxed text-ink-soft">
              {t.profile.law25SummaryItems.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <ShieldCheck
                    className="mt-1 size-4 shrink-0 text-success"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-container)] border border-border bg-surface p-5 sm:p-6">
            <div>
              <h2 className="text-base font-semibold text-ink">
                {t.onboarding.heading}
              </h2>
              <p className="mt-1 text-sm text-ink-soft">
                {t.auth.setupAfterSignInHint}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="compact"
              onClick={() => router.push('/onboarding')}
            >
              {t.onboarding.relaunchSetupButton}
            </Button>
          </div>

          {currentUser.role === 'admin' && (
            <section className="space-y-4 rounded-[var(--radius-container)] border border-border bg-surface p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
                    <ShieldAlert className="h-5 w-5 text-brand" aria-hidden="true" />
                    {t.profile.moderationTitle}
                  </h2>
                  <p className="text-sm text-ink-soft">
                    {t.profile.moderationSubtitle}
                  </p>
                </div>
                <Link
                  href="/admin"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] border border-border bg-bg px-3.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
                >
                  <span>{t.adminApprovals.heading}</span>
                  <ExternalLink className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                </Link>
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'all', label: t.profile.filterAll },
                    { id: 'open', label: t.profile.filterOpen },
                    { id: 'reviewed', label: t.profile.filterReviewed },
                    { id: 'resolved', label: t.profile.filterResolved },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={reportFilter === f.id}
                    onClick={() => setReportFilter(f.id)}
                    className={cn(
                      'min-h-[36px] rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-colors duration-150',
                      reportFilter === f.id
                        ? 'border-brand bg-brand/10 text-brand'
                        : 'border-border bg-bg text-ink-soft hover:text-ink'
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredReports.length === 0 ? (
                <p className="text-sm text-ink-soft">{t.profile.moderationEmpty}</p>
              ) : (
                <ul className="space-y-3">
                  {filteredReports.map((rep) => (
                    <li
                      key={rep.id}
                      className="space-y-3 rounded-[var(--radius-control)] border border-border bg-bg p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              rep.status === 'open'
                                ? 'danger'
                                : rep.status === 'reviewed'
                                  ? 'warning'
                                  : 'success'
                            }
                          >
                            {rep.status}
                          </Badge>
                          <span className="font-mono text-xs text-ink-soft">
                            #{rep.id} · {formatRideDate(rep.createdAt, locale)}
                          </span>
                        </div>
                        {rep.targetType === 'offer' && (
                          <Link
                            href={`/trajets/${rep.targetId}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                          >
                            {t.myOffers.viewOffer}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-ink">
                        {t.report.reasons[rep.reason as ReportReason] ?? rep.reason}
                      </p>
                      {rep.details && (
                        <p className="text-sm text-ink-soft">{rep.details}</p>
                      )}

                      {rep.status !== 'resolved' && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {rep.status === 'open' && (
                            <Button
                              variant="outline"
                              size="compact"
                              loading={reportBusyId === rep.id}
                              onClick={async () => {
                                setReportBusyId(rep.id);
                                try {
                                  await api.updateReportStatus(rep.id, 'reviewed');
                                  await refreshAll();
                                } finally {
                                  setReportBusyId(null);
                                }
                              }}
                            >
                              {t.profile.markReviewed}
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="compact"
                            loading={reportBusyId === rep.id}
                            onClick={async () => {
                              setReportBusyId(rep.id);
                              try {
                                await api.updateReportStatus(rep.id, 'resolved');
                                await refreshAll();
                              } finally {
                                setReportBusyId(null);
                              }
                            }}
                          >
                            {t.profile.markResolved}
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <div className="space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-ink">
              {t.profile.exportDataTitle}
            </h2>
            <p className="text-sm text-ink-soft">{t.profile.exportDataDesc}</p>
            <Button
              variant="outline"
              loading={exporting}
              onClick={() => void handleExportLaw25()}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {t.profile.exportDataButton}
            </Button>
          </div>

          <div className="space-y-3 rounded-[var(--radius-container)] border border-danger/30 bg-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-danger">
              {t.profile.dangerZoneTitle}
            </h2>
            <p className="text-sm text-ink-soft">{t.profile.dangerZoneDesc}</p>
            <Button
              variant="destructive"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t.profile.deleteAccountButton}
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t.profile.deleteConfirmTitle}
        description={t.profile.deleteConfirmDesc}
        confirmLabel={t.profile.confirmDeleteAccount}
        cancelLabel={t.common.cancel}
        loading={deleting}
        onConfirm={handleDeleteAccount}
      />
    </div>
  );
}
