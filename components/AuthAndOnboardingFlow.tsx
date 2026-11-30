'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Mail,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { VerifiedSchoolCandidate } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { AppleLogo, GoogleLogo } from '@/components/BrandLogos';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ProgressSteps } from '@/components/ui/progress-steps';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  getAdaptiveOnboardingSteps,
  isValidEmailAddress,
  RIDE_PREFERENCE_KEYS,
  type RidePreferenceKey,
} from '@/lib/ridemate-rules';
import { cn } from '@/lib/utils';

const ONBOARDING_DRAFT_KEY = 'ridemate_onboarding_draft_v1';

/* =========================================================================
 * 1. AuthFlowView (/auth?mode=signin|signup&next=...)
 * ========================================================================= */

export function AuthFlowView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useThemeLocale();
  const { schools, refreshAll, signInPilot } = useRideMateStore();
  const api = getApiClient();

  const modeParam =
    searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const nextPath = searchParams.get('next') || '/offers';

  const [modeOverride, setModeOverride] = useState<{
    param: 'signin' | 'signup';
    value: 'signin' | 'signup';
  } | null>(null);
  const mode =
    modeOverride?.param === modeParam ? modeOverride.value : modeParam;
  const setMode = (value: 'signin' | 'signup') =>
    setModeOverride({ param: modeParam, value });

  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [schoolIdState, setSchoolId] = useState<number>(schools[0]?.id ?? 1);
  const schoolId = schools.some((s) => s.id === schoolIdState)
    ? schoolIdState
    : (schools[0]?.id ?? schoolIdState);
  const [codeStep, setCodeStep] = useState(false);
  const [code, setCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [touchedEmail, setTouchedEmail] = useState(false);

  const [oauthBusy, setOauthBusy] = useState<'google' | 'apple' | 'pilot' | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const finishAuth = async (isNewSignup: boolean) => {
    await refreshAll();
    if (isNewSignup) {
      router.push(`/onboarding?next=${encodeURIComponent(nextPath)}`);
    } else {
      router.push(nextPath);
    }
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    setOauthBusy(provider);
    setErrorMsg(null);
    try {
      await api.signInOAuth(provider);
      await finishAuth(mode === 'signup');
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setOauthBusy(null);
    }
  };

  const handlePilot = async () => {
    setOauthBusy('pilot');
    setErrorMsg(null);
    try {
      await signInPilot();
      router.push(nextPath);
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setOauthBusy(null);
    }
  };

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouchedEmail(true);
    setErrorMsg(null);
    if (!isValidEmailAddress(email)) {
      setErrorMsg(t.auth.invalidEmailError);
      return;
    }
    setFormBusy(true);
    try {
      const res = await api.requestEmailVerification({
        email,
        firstName: mode === 'signup' ? firstName : undefined,
        schoolId,
        locale,
      });
      setPreviewCode(res.previewCode ?? null);
      if (res.previewCode) setCode(res.previewCode);
      setCodeStep(true);
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(
        apiErr.code === 'invalid_email'
          ? t.auth.invalidEmailError
          : apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction
      );
    } finally {
      setFormBusy(false);
    }
  };

  const handleConfirmCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFormBusy(true);
    try {
      await api.verifyEmailCode({ email, code });
      await finishAuth(mode === 'signup');
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(
        apiErr.code === 'invalid_code'
          ? t.auth.invalidCodeError
          : apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction
      );
    } finally {
      setFormBusy(false);
    }
  };

  const emailError =
    touchedEmail && email.trim() && !isValidEmailAddress(email)
      ? t.auth.invalidEmailError
      : undefined;

  return (
    <div className="mx-auto max-w-[520px] px-4 py-10 sm:px-6 lg:py-16">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-ink">
          {mode === 'signin' ? t.auth.titleSignIn : t.auth.titleSignUp}
        </h1>
        <p className="text-base text-ink-soft">{t.auth.subtitle}</p>
      </header>

      {/* Accessible Sign In / Sign Up Tabs */}
      <div
        role="tablist"
        aria-label={t.auth.titleSignIn}
        className="mt-6 grid grid-cols-2 gap-2 rounded-[var(--radius-control)] border border-border bg-surface p-1"
      >
        {(
          [
            { id: 'signin', label: t.auth.tabSignIn },
            { id: 'signup', label: t.auth.tabSignUp },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            onClick={() => {
              setMode(tab.id);
              setCodeStep(false);
              setErrorMsg(null);
            }}
            className={cn(
              'min-h-[40px] rounded-[var(--radius-control)] text-sm font-medium transition-colors duration-150',
              mode === tab.id
                ? 'bg-brand text-brand-fg'
                : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="mt-6">
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={errorMsg}
          />
        </div>
      )}

      {/* OAuth & Instant Demo Pilot */}
      <div className="mt-6 space-y-3">
        <Button
          variant="outline"
          size="touch"
          className="w-full"
          loading={oauthBusy === 'google'}
          loadingLabel={t.auth.signingInLabel}
          disabled={oauthBusy !== null}
          onClick={() => void handleOAuth('google')}
        >
          <GoogleLogo className="h-4 w-4" />
          {t.auth.googleButton}
        </Button>

        <Button
          variant="outline"
          size="touch"
          className="w-full"
          loading={oauthBusy === 'apple'}
          loadingLabel={t.auth.signingInLabel}
          disabled={oauthBusy !== null}
          onClick={() => void handleOAuth('apple')}
        >
          <AppleLogo className="h-4 w-4" />
          {t.auth.appleButton}
        </Button>
      </div>

      <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-[0.05em] text-ink-soft">
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
        <span>{t.auth.orSchoolEmail}</span>
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
      </div>

      {!codeStep ? (
        <form onSubmit={handleRequestCode} className="space-y-4" noValidate>
          <div className="space-y-2">
            <label
              htmlFor="auth-email"
              className="block text-sm font-medium text-ink"
            >
              {t.auth.emailLabel}
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouchedEmail(true)}
              placeholder={t.auth.emailPlaceholder}
              aria-invalid={Boolean(emailError) || undefined}
              className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
            />
            {emailError && (
              <p role="alert" className="text-xs font-medium text-danger">
                {emailError}
              </p>
            )}
          </div>

          {mode === 'signup' && (
            <>
              <div className="space-y-2">
                <label
                  htmlFor="auth-firstname"
                  className="block text-sm font-medium text-ink"
                >
                  {t.auth.firstNameLabel}
                </label>
                <input
                  id="auth-firstname"
                  type="text"
                  maxLength={60}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder={t.auth.firstNamePlaceholder}
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="auth-school"
                  className="block text-sm font-medium text-ink"
                >
                  {t.auth.schoolLabel}
                </label>
                <select
                  id="auth-school"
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
            </>
          )}

          <Button
            type="submit"
            variant="primary"
            size="touch"
            loading={formBusy}
            className="w-full"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            {t.auth.sendCodeButton}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleConfirmCode} className="space-y-4" noValidate>
          {previewCode && (
            <div
              role="status"
              className="rounded-[var(--radius-control)] border border-border bg-surface-muted p-3 text-sm text-ink"
            >
              {t.auth.previewCodeNotice}{' '}
              <span className="font-mono font-bold text-brand">
                {previewCode}
              </span>
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor="auth-code"
              className="block text-sm font-medium text-ink"
            >
              {t.auth.codeLabel}
            </label>
            <input
              id="auth-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t.auth.codePlaceholder}
              className="h-12 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 font-mono text-lg tracking-widest text-ink"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="touch"
            loading={formBusy}
            className="w-full"
          >
            {t.auth.verifyButton}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setCodeStep(false)}
          >
            {t.auth.backButton}
          </Button>
        </form>
      )}

      {/* Pilot Quick Demo Account */}
      <div className="mt-8 border-t border-border pt-6">
        <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
          {t.auth.pilotQuickLabel}
        </p>
        <Button
          variant="outline"
          size="touch"
          loading={oauthBusy === 'pilot'}
          onClick={() => void handlePilot()}
          className="mt-3 w-full"
        >
          <ShieldCheck className="h-4 w-4 text-brand" aria-hidden="true" />
          {t.auth.pilotButton}
        </Button>
      </div>
    </div>
  );
}

/* =========================================================================
 * 2. OnboardingFlowView (/onboarding) — Immediate Save + Draft Resume
 * ========================================================================= */

export function OnboardingFlowView() {
  const router = useRouter();
  const { t, locale } = useThemeLocale();
  const { currentUser, schools, refreshAll } = useRideMateStore();
  const { pushToast } = useToast();
  const api = getApiClient();

  const [stepIdx, setStepIdx] = useState(0);
  const [commuteRole, setCommuteRole] = useState<'passenger' | 'driver' | 'both'>('both');
  const [schoolId, setSchoolId] = useState<number>(
    currentUser?.schoolId ?? schools[0]?.id ?? 1
  );
  const [schoolQuery, setSchoolQuery] = useState('');
  const [schoolCandidates, setSchoolCandidates] = useState<
    VerifiedSchoolCandidate[]
  >([]);
  const [searchingSchool, setSearchingSchool] = useState(false);

  const [vehicleModel, setVehicleModel] = useState(
    currentUser?.vehicleModel ?? ''
  );
  const [vehicleColor, setVehicleColor] = useState(
    currentUser?.vehicleColor ?? ''
  );
  const [defaultSeats, setDefaultSeats] = useState(
    currentUser?.defaultSeats ?? 3
  );
  const [amenities, setAmenities] = useState<string[]>(
    currentUser?.preferredAmenities ?? ['non_fumeur']
  );
  const [bio, setBio] = useState(currentUser?.bio ?? '');
  const [nurturingOptIn, setNurturingOptIn] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const steps = getAdaptiveOnboardingSteps(commuteRole);
  const currentStepId = steps[Math.min(stepIdx, steps.length - 1)];

  // Restore saved onboarding draft asynchronously if interrupted
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(ONBOARDING_DRAFT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.commuteRole) setCommuteRole(parsed.commuteRole);
          if (parsed.schoolId) setSchoolId(parsed.schoolId);
          if (parsed.vehicleModel) setVehicleModel(parsed.vehicleModel);
          if (parsed.vehicleColor) setVehicleColor(parsed.vehicleColor);
          if (parsed.bio) setBio(parsed.bio);
        }
      } catch {
        // Ignore
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (completed) return;
    try {
      window.localStorage.setItem(
        ONBOARDING_DRAFT_KEY,
        JSON.stringify({
          commuteRole,
          schoolId,
          vehicleModel,
          vehicleColor,
          bio,
        })
      );
    } catch {
      // Ignore
    }
  }, [commuteRole, schoolId, vehicleModel, vehicleColor, bio, completed]);

  const handleSearchSchool = async () => {
    if (schoolQuery.trim().length < 2) return;
    setSearchingSchool(true);
    try {
      const res = await api.searchSchools({ query: schoolQuery, locale });
      setSchoolCandidates(res.candidates);
    } finally {
      setSearchingSchool(false);
    }
  };

  const handleRegisterCustomSchool = async (name: string, candidate?: VerifiedSchoolCandidate) => {
    const res = await api.registerSchool({
      name,
      formattedAddress: candidate?.formattedAddress,
      placeId: candidate?.placeId,
      lat: candidate?.lat,
      lng: candidate?.lng,
      institutionType: candidate?.institutionType,
      verifiedByGoogle: candidate?.verifiedByGoogle,
    });
    await refreshAll();
    setSchoolId(res.school.id);
    setSchoolCandidates([]);
    setSchoolQuery('');
  };

  // Persist ALL fields immediately when user finishes onboarding (fixes silent data loss!)
  const handleComplete = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await api.updateProfile({
        schoolId,
        commuteRole,
        nurturingOptIn,
        vehicleModel,
        vehicleColor,
        defaultSeats,
        preferredAmenities: amenities,
        bio,
      });
      await refreshAll();
      try {
        window.localStorage.removeItem(ONBOARDING_DRAFT_KEY);
      } catch {
        // Ignore
      }
      setCompleted(true);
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

  if (completed) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold text-ink">
            {t.onboarding.doneTitle}
          </h1>
          <p className="mt-2 text-base text-ink-soft">{t.onboarding.doneBody}</p>
          <p className="mt-6 text-sm font-medium text-ink">
            {t.onboarding.doneNextLabel}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              variant="primary"
              size="touch"
              onClick={() => router.push('/offers')}
            >
              {t.onboarding.goOffers}
            </Button>
            <Button
              variant="outline"
              size="touch"
              onClick={() => router.push('/publish')}
            >
              {t.onboarding.goPublish}
            </Button>
            <Button
              variant="outline"
              size="touch"
              onClick={() => router.push('/planner')}
            >
              {t.onboarding.goPlanner}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const stepLabels = steps.map((id) =>
    id === 'role'
      ? t.profile.commuteRoleLabel
      : id === 'school'
        ? t.profile.schoolLabel
        : id === 'vehicle'
          ? t.offers.vehicleLabel
          : t.nav.profile
  );

  return (
    <div className="mx-auto max-w-[720px] px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
            {t.onboarding.stepOf(stepIdx + 1, steps.length)}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-ink">
            {t.onboarding.heading}
          </h1>
        </div>
        <Button variant="ghost" onClick={() => router.push('/offers')}>
          {t.onboarding.skipButton}
        </Button>
      </header>

      <div className="mt-6">
        <ProgressSteps
          steps={stepLabels}
          currentIndex={stepIdx}
          onSelectStep={(idx) => setStepIdx(idx)}
        />
      </div>

      {saveError && (
        <div className="mt-6">
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={saveError}
          />
        </div>
      )}

      <div className="mt-8 space-y-6">
        {currentStepId === 'role' && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-ink">
              {t.onboarding.roleTitle}
            </h2>
            <p className="text-sm text-ink-soft">{t.onboarding.roleBody}</p>
            <div role="radiogroup" className="space-y-3">
              {(['both', 'passenger', 'driver'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={commuteRole === r}
                  onClick={() => setCommuteRole(r)}
                  className={cn(
                    'flex min-h-[72px] w-full flex-col items-start justify-center rounded-[var(--radius-container)] border p-4 text-left transition-colors duration-150',
                    commuteRole === r
                      ? 'border-brand bg-brand/10'
                      : 'border-border bg-surface hover:bg-surface-muted/50'
                  )}
                >
                  <span className="flex items-center gap-2 font-semibold text-ink">
                    {t.onboarding.roles[r].title}
                    {r === 'both' && (
                      <Badge variant="brand">
                        {t.onboarding.roles.both.recommended}
                      </Badge>
                    )}
                  </span>
                  <span className="mt-1 text-sm text-ink-soft">
                    {t.onboarding.roles[r].desc}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {currentStepId === 'school' && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-ink">
              {t.onboarding.schoolTitle}
            </h2>
            <p className="text-sm text-ink-soft">{t.onboarding.schoolBody}</p>

            <div className="space-y-2">
              <label
                htmlFor="ob-school"
                className="block text-sm font-medium text-ink"
              >
                {t.profile.schoolLabel}
              </label>
              <select
                id="ob-school"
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

            <div className="space-y-2 border-t border-border pt-4">
              <label
                htmlFor="ob-school-search"
                className="block text-sm font-medium text-ink"
              >
                {t.onboarding.schoolSearchLabel}
              </label>
              <div className="flex gap-2">
                <input
                  id="ob-school-search"
                  type="text"
                  value={schoolQuery}
                  onChange={(e) => setSchoolQuery(e.target.value)}
                  placeholder={t.onboarding.schoolSearchPlaceholder}
                  className="h-11 flex-1 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
                />
                <Button
                  variant="outline"
                  loading={searchingSchool}
                  onClick={() => void handleSearchSchool()}
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  {t.onboarding.schoolSearchButton}
                </Button>
              </div>
              {schoolCandidates.length > 0 && (
                <ul className="space-y-2 pt-2">
                  {schoolCandidates.map((c) => (
                    <li
                      key={c.placeId}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-surface p-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-ink">{c.name}</p>
                        <p className="text-xs text-ink-soft">
                          {c.formattedAddress}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="compact"
                        onClick={() => void handleRegisterCustomSchool(c.name, c)}
                      >
                        {t.onboarding.schoolAddCustom}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {currentStepId === 'vehicle' && (
          <div className="space-y-5">
            <h2 className="font-display text-2xl font-semibold text-ink">
              {t.onboarding.vehicleTitle}
            </h2>
            <p className="text-sm text-ink-soft">{t.onboarding.vehicleBody}</p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="ob-vmodel"
                  className="block text-sm font-medium text-ink"
                >
                  {t.onboarding.vehicleModelLabel}
                </label>
                <input
                  id="ob-vmodel"
                  type="text"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder={t.onboarding.vehicleModelPlaceholder}
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="ob-vcolor"
                  className="block text-sm font-medium text-ink"
                >
                  {t.onboarding.vehicleColorLabel}
                </label>
                <input
                  id="ob-vcolor"
                  type="text"
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  placeholder={t.onboarding.vehicleColorPlaceholder}
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="ob-seats"
                className="block text-sm font-medium text-ink"
              >
                {t.onboarding.defaultSeatsLabel}
              </label>
              <select
                id="ob-seats"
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
                  const active = amenities.includes(prefKey);
                  return (
                    <button
                      key={prefKey}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setAmenities((prev) =>
                          prev.includes(prefKey)
                            ? prev.filter((k) => k !== prefKey)
                            : [...prev, prefKey]
                        )
                      }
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
          </div>
        )}

        {currentStepId === 'profile' && (
          <div className="space-y-5">
            <h2 className="font-display text-2xl font-semibold text-ink">
              {t.onboarding.profileTitle}
            </h2>
            <p className="text-sm text-ink-soft">{t.onboarding.profileBody}</p>

            <div className="space-y-2">
              <label
                htmlFor="ob-bio"
                className="block text-sm font-medium text-ink"
              >
                {t.onboarding.bioLabel}
              </label>
              <textarea
                id="ob-bio"
                rows={4}
                maxLength={300}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder={t.onboarding.bioPlaceholder}
                className="w-full rounded-[var(--radius-control)] border border-border bg-surface p-3 text-sm text-ink"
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
                {t.onboarding.nurturingOptIn}
              </span>
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-6">
          {stepIdx < steps.length - 1 ? (
            <Button
              variant="primary"
              size="touch"
              onClick={() => setStepIdx((s) => s + 1)}
            >
              {t.onboarding.nextButton}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="touch"
              loading={saving}
              onClick={() => void handleComplete()}
            >
              {t.onboarding.finishButton}
            </Button>
          )}
          {stepIdx > 0 && (
            <Button
              variant="outline"
              size="touch"
              onClick={() => setStepIdx((s) => Math.max(0, s - 1))}
            >
              {t.onboarding.prevButton}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
