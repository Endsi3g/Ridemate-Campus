'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { UserProfile } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  RIDE_PREFERENCE_KEYS,
  type ReportReason,
  type RidePreferenceKey,
} from '@/lib/ridemate-rules';
import { formatRideDate } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function ProfileView() {
  const router = useRouter();
  const { t } = useThemeLocale();
  const { currentUser, sessionReady } = useRideMateStore();

  if (!sessionReady) {
    return (
      <div className="mx-auto max-w-[720px] space-y-6 px-4 py-12 sm:px-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-48 w-full" />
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
          onAction={() => router.push('/auth?next=/profile')}
        />
      </div>
    );
  }

  return <ProfileViewContent key={currentUser.id} currentUser={currentUser} />;
}

function ProfileViewContent({ currentUser }: { currentUser: UserProfile }) {
  const router = useRouter();
  const { t, locale, setLocale, theme, setTheme } = useThemeLocale();
  const { schools, blockedUsers, adminReports, refreshAll } =
    useRideMateStore();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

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
  const [vehicleModel, setVehicleModel] = useState(
    currentUser.vehicleModel ?? ''
  );
  const [vehicleColor, setVehicleColor] = useState(
    currentUser.vehicleColor ?? ''
  );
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

  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return adminReports;
    return adminReports.filter((r) => r.status === reportFilter);
  }, [adminReports, reportFilter]);

  const toggleAmenity = (key: string) => {
    setPreferredAmenities((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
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
        vehicleModel,
        vehicleColor,
        defaultSeats,
        preferredAmenities,
        bio,
      });
      await refreshAll();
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

  return (
    <div className="mx-auto max-w-[720px] px-4 py-8 sm:px-6 lg:py-12">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
            {t.profile.heading}
          </h1>
          <Badge variant={currentUser.emailVerified ? 'success' : 'warning'}>
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {currentUser.emailVerified
              ? t.auth.verifiedBadge
              : t.auth.unverifiedBadge}
          </Badge>
        </div>
        <p className="text-base text-ink-soft">{t.profile.subheading}</p>
      </header>

      {/* Single-Column Form — Identity & Vehicle Defaults */}
      <form onSubmit={handleSave} className="mt-10 space-y-10" noValidate>
        {saveError && (
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={saveError}
          />
        )}

        <section className="space-y-6">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t.profile.identitySectionTitle}
          </h2>

          <div className="space-y-2">
            <label
              htmlFor="profile-email"
              className="block text-sm font-medium text-ink"
            >
              {t.profile.emailLabel}
            </label>
            <input
              id="profile-email"
              type="email"
              readOnly
              value={currentUser.schoolEmail}
              className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface-muted px-4 text-sm text-ink-soft"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="profile-firstname"
              className="block text-sm font-medium text-ink"
            >
              {t.profile.firstNameLabel}
            </label>
            <input
              id="profile-firstname"
              type="text"
              required
              maxLength={60}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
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
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-ink">
              {t.profile.commuteRoleLabel}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['passenger', 'driver', 'both'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={commuteRole === r}
                  onClick={() => setCommuteRole(r)}
                  className={cn(
                    'min-h-[44px] rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150',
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
                      'min-h-[44px] flex-1 rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150',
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
                      'min-h-[44px] flex-1 rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150',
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
              <label
                htmlFor="profile-bio"
                className="block text-sm font-medium text-ink"
              >
                {t.profile.bioLabel}
              </label>
              <span className="text-xs text-ink-soft">
                {t.common.optionalTag}
              </span>
            </div>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={300}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={t.profile.bioPlaceholder}
              className="w-full rounded-[var(--radius-control)] border border-border bg-surface p-3 text-sm text-ink"
            />
          </div>
        </section>

        {/* Vehicle & Driving Defaults */}
        <section className="space-y-6 border-t border-border pt-8">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t.profile.vehicleSectionTitle}
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label
                htmlFor="profile-vehicle"
                className="block text-sm font-medium text-ink"
              >
                {t.publish.vehicleModelLabel}
              </label>
              <input
                id="profile-vehicle"
                type="text"
                maxLength={80}
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder={t.publish.vehicleModelPlaceholder}
                className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="profile-color"
                className="block text-sm font-medium text-ink"
              >
                {t.publish.vehicleColorLabel}
              </label>
              <input
                id="profile-color"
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
            <label
              htmlFor="profile-seats"
              className="block text-sm font-medium text-ink"
            >
              {t.onboarding.defaultSeatsLabel}
            </label>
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
        </section>

        {/* Single Primary Button aligned left directly below form */}
        <div>
          <Button type="submit" variant="primary" size="touch" loading={saving}>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {t.profile.saveButton}
          </Button>
        </div>
      </form>

      {/* Blocked Users */}
      <section className="mt-12 space-y-4 border-t border-border pt-10">
        <h2 className="font-display text-2xl font-semibold text-ink">
          {t.profile.blockedSectionTitle}
        </h2>
        {blockedUsers.length === 0 ? (
          <p className="text-sm text-ink-soft">{t.profile.blockedEmpty}</p>
        ) : (
          <ul className="space-y-2">
            {blockedUsers.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-surface px-4 py-3"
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

      {/* Admin Moderation Queue */}
      {currentUser.role === 'admin' && (
        <section className="mt-12 space-y-4 border-t border-border pt-10">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-ink">
              <ShieldAlert className="h-5 w-5 text-brand" aria-hidden="true" />
              {t.profile.moderationTitle}
            </h2>
            <p className="text-sm text-ink-soft">
              {t.profile.moderationSubtitle}
            </p>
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
                    : 'border-border bg-surface text-ink-soft hover:text-ink'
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
                  className="space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-5"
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
                        href={`/offers/${rep.targetId}`}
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

      {/* Quebec Law 25 — Portability & Erasure */}
      <section className="mt-12 space-y-6 border-t border-border pt-10">
        <h2 className="font-display text-2xl font-semibold text-ink">
          {t.profile.law25SectionTitle}
        </h2>

        <div className="space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-6">
          <h3 className="text-base font-semibold text-ink">
            {t.profile.exportDataTitle}
          </h3>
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

        <div className="space-y-3 rounded-[var(--radius-container)] border border-danger/30 bg-surface p-6">
          <h3 className="text-base font-semibold text-danger">
            {t.profile.dangerZoneTitle}
          </h3>
          <p className="text-sm text-ink-soft">{t.profile.dangerZoneDesc}</p>
          <Button
            variant="destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t.profile.deleteAccountButton}
          </Button>
        </div>
      </section>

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
