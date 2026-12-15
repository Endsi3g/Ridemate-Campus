'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Car,
  CheckCircle2,
  Compass,
  Lock,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type {
  VehiclePowertrain,
  VerifiedSchoolCandidate,
} from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { LoginForm } from '@/components/login-form';
import { UserGuideView } from '@/components/UserGuideView';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ProgressSteps } from '@/components/ui/progress-steps';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  getAdaptiveOnboardingSteps,
  groupSchoolsByCategory,
  isAcceptedMemberEmail,
  isValidEmailAddress,
  localizeSchoolName,
  RIDE_PREFERENCE_KEYS,
  type OnboardingStepId,
  type RidePreferenceKey,
} from '@/lib/ridemate-rules';
import { cn } from '@/lib/utils';

const ONBOARDING_DRAFT_KEY = 'ridemate_onboarding_draft_v1';
export const ONBOARDING_DONE_KEY = 'ridemate_onboarding_done_v1';

type WizardStepId = 'welcome' | OnboardingStepId;

function hasCompletedOnboarding(): boolean {
  try {
    return Boolean(window.localStorage.getItem(ONBOARDING_DONE_KEY));
  } catch {
    return false;
  }
}

function markOnboardingDone(userId?: number): void {
  try {
    window.localStorage.setItem(
      ONBOARDING_DONE_KEY,
      JSON.stringify({ userId: userId ?? null, completedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore storage errors
  }
}

/* =========================================================================
 * 1. AuthFlowView (/auth?mode=signin|signup&next=...) — Focused Auth Screen
 * ========================================================================= */

export function AuthFlowView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useThemeLocale();
  const { mockMode, schools, refreshAll, signInPilot } = useRideMateStore();
  const api = getApiClient();

  const modeParam =
    searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const rawNext = searchParams.get('next') || '/';
  const nextPath =
    rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';

  const [modeOverride, setModeOverride] = useState<{
    param: 'signin' | 'signup';
    value: 'signin' | 'signup';
  } | null>(null);
  const mode =
    modeOverride?.param === modeParam ? modeOverride.value : modeParam;
  const setMode = (value: 'signin' | 'signup') => {
    setModeOverride({ param: modeParam, value });
    setSetupPasswordMode(false);
    setPasswordConfirm('');
    setErrorMsg(null);
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [setupPasswordMode, setSetupPasswordMode] = useState(false);
  const [signupFirstName, setSignupFirstName] = useState('');
  const [signupLastName, setSignupLastName] = useState('');
  const [signupSchoolId, setSignupSchoolId] = useState<number | null>(null);
  const [signupRole, setSignupRole] = useState<'passenger' | 'driver' | 'both'>('both');
  const [pilotBusy, setPilotBusy] = useState(false);
  const [pilotAdminBusy, setPilotAdminBusy] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveSchoolId = signupSchoolId ?? schools[0]?.id ?? null;

  const navigateAfterAuth = (signedInRole?: 'student' | 'admin') => {
    if (signedInRole === 'admin') {
      router.push('/admin');
      return;
    }
    if (!hasCompletedOnboarding() || mode === 'signup') {
      const target =
        nextPath !== '/'
          ? `/onboarding?next=${encodeURIComponent(nextPath)}`
          : '/onboarding';
      router.push(target);
      return;
    }
    router.push(nextPath);
  };

  const handlePilot = async (role: 'student' | 'admin' = 'student') => {
    if (role === 'admin') {
      setPilotAdminBusy(true);
    } else {
      setPilotBusy(true);
    }
    setErrorMsg(null);
    try {
      const user = await signInPilot(role);
      navigateAfterAuth(user.role);
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setPilotBusy(false);
      setPilotAdminBusy(false);
    }
  };

  const handlePasswordAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (mode === 'signup' && signupFirstName.trim().length < 2) {
      setErrorMsg(t.auth.signupFirstNameError);
      return;
    }
    if (!isValidEmailAddress(email)) {
      setErrorMsg(t.auth.invalidEmailError);
      return;
    }
    if (!isAcceptedMemberEmail(email)) {
      setErrorMsg(t.auth.cssdaDomainError);
      return;
    }
    if (password.length < 8) {
      setErrorMsg(t.auth.passwordMinLengthError);
      return;
    }
    if ((mode === 'signup' || setupPasswordMode) && password !== passwordConfirm) {
      setErrorMsg(t.auth.passwordMismatchError);
      return;
    }

    const registrationMode =
      mode === 'signup'
        ? 'signup'
        : setupPasswordMode
          ? 'setup_password'
          : 'signin';

    setFormBusy(true);
    try {
      const res = await api.authenticateWithPassword({
        email,
        password,
        registrationMode,
        ...(mode === 'signup'
          ? {
              firstName: signupFirstName.trim(),
              lastName: signupLastName.trim() || undefined,
              schoolId: effectiveSchoolId,
              commuteRole: signupRole,
            }
          : {}),
        locale,
      });
      await refreshAll();
      navigateAfterAuth(res.user?.role);
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === 'password_setup_required') {
        setSetupPasswordMode(true);
        setPasswordConfirm('');
        setErrorMsg(null);
      } else {
        setErrorMsg(
          apiErr.code === 'cssda_domain_required'
            ? t.auth.cssdaDomainError
            : apiErr.code === 'invalid_email'
              ? t.auth.invalidEmailError
              : apiErr.code === 'invalid_password_format'
                ? t.auth.passwordMinLengthError
                : apiErr.code === 'invalid_credentials'
                  ? t.auth.invalidCredentialsError
                  : apiErr.code === 'email_already_registered'
                    ? t.auth.emailAlreadyRegisteredError
                    : apiErr.code === 'too_many_attempts'
                      ? t.auth.tooManyAttemptsError
                      : apiErr.isOffline
                        ? t.errors.offlineAction
                        : t.errors.networkAction
        );
      }
    } finally {
      setFormBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-md flex-col justify-center px-4 py-10 sm:px-6">
      <div className="space-y-4">
        <LoginForm
          mode={mode}
          onModeChange={setMode}
          email={email}
          onEmailChange={(val) => {
            setEmail(val);
            if (setupPasswordMode) setSetupPasswordMode(false);
            if (errorMsg) setErrorMsg(null);
          }}
          password={password}
          onPasswordChange={(val) => {
            setPassword(val);
            if (errorMsg) setErrorMsg(null);
          }}
          passwordConfirm={passwordConfirm}
          onPasswordConfirmChange={(val) => {
            setPasswordConfirm(val);
            if (errorMsg) setErrorMsg(null);
          }}
          setupPasswordMode={setupPasswordMode}
          onCancelSetupPassword={() => {
            setSetupPasswordMode(false);
            setPasswordConfirm('');
            setErrorMsg(null);
          }}
          firstName={signupFirstName}
          onFirstNameChange={(val) => {
            setSignupFirstName(val);
            if (errorMsg) setErrorMsg(null);
          }}
          lastName={signupLastName}
          onLastNameChange={setSignupLastName}
          schoolId={effectiveSchoolId}
          onSchoolIdChange={setSignupSchoolId}
          commuteRole={signupRole}
          onCommuteRoleChange={setSignupRole}
          schools={schools}
          formBusy={formBusy}
          pilotBusy={pilotBusy}
          pilotAdminBusy={pilotAdminBusy}
          mockMode={mockMode}
          allowPilotSignIn={process.env.NEXT_PUBLIC_ALLOW_PILOT_LOGIN === 'true'}
          errorMsg={errorMsg}
          onSubmitPassword={(e) => void handlePasswordAuth(e)}
          onPilotSignIn={(role) => void handlePilot(role)}
        />

        <p className="text-center text-xs leading-relaxed text-ink-soft">
          {t.auth.setupAfterSignInHint}
        </p>
      </div>
    </div>
  );
}

/* =========================================================================
 * 2. OnboardingFlowView (/onboarding) — Dedicated Multi-Step App Setup
 * ========================================================================= */

export function OnboardingFlowView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useThemeLocale();
  const { currentUser, sessionReady, schools, refreshAll, setActiveRoleView } =
    useRideMateStore();
  const { pushToast } = useToast();
  const api = getApiClient();

  const rawNext = searchParams.get('next') || '';
  const safeNext =
    rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '';

  const [stepIdx, setStepIdx] = useState(0);
  const [commuteRole, setCommuteRole] = useState<'passenger' | 'driver' | 'both'>(
    currentUser?.commuteRole ?? 'both'
  );
  const [firstName, setFirstName] = useState(currentUser?.firstName ?? '');
  const [lastName, setLastName] = useState(currentUser?.lastName ?? '');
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
  const [vehiclePowertrain, setVehiclePowertrain] = useState<VehiclePowertrain>(
    currentUser?.vehiclePowertrain ?? 'gas'
  );
  const [winterTiresEquipped, setWinterTiresEquipped] = useState(
    Boolean(currentUser?.winterTiresEquipped)
  );
  const [driverAttestationAccepted, setDriverAttestationAccepted] = useState(
    Boolean(currentUser?.driverAttestationAcceptedAt)
  );
  const [defaultSeats, setDefaultSeats] = useState(
    currentUser?.defaultSeats ?? 3
  );
  const [amenities, setAmenities] = useState<string[]>(
    currentUser?.preferredAmenities?.length
      ? currentUser.preferredAmenities
      : ['non_fumeur']
  );
  const [sameSchoolOnly, setSameSchoolOnly] = useState(
    Boolean(currentUser?.sameSchoolOnly)
  );
  const [showSchoolOnProfile, setShowSchoolOnProfile] = useState(
    currentUser?.showSchoolOnProfile ?? true
  );
  const [allowDirectMessages, setAllowDirectMessages] = useState(
    currentUser?.allowDirectMessages ?? true
  );
  const [bio, setBio] = useState(currentUser?.bio ?? '');
  const [nurturingOptIn, setNurturingOptIn] = useState(
    currentUser?.nurturingOptIn ?? true
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const flowSteps: WizardStepId[] = [
    'welcome',
    ...getAdaptiveOnboardingSteps(commuteRole),
  ];
  const safeStepIdx = Math.min(stepIdx, flowSteps.length - 1);
  const currentStepId = flowSteps[safeStepIdx];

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
          if (typeof parsed.stepIdx === 'number' && parsed.stepIdx >= 0) {
            setStepIdx(parsed.stepIdx);
          }
          if (typeof parsed.firstName === 'string' && parsed.firstName) {
            setFirstName(parsed.firstName);
          }
          if (typeof parsed.lastName === 'string') setLastName(parsed.lastName);
          if (parsed.schoolId) setSchoolId(parsed.schoolId);
          if (parsed.vehicleModel) setVehicleModel(parsed.vehicleModel);
          if (parsed.vehicleColor) setVehicleColor(parsed.vehicleColor);
          if (parsed.vehiclePowertrain) setVehiclePowertrain(parsed.vehiclePowertrain);
          if (typeof parsed.winterTiresEquipped === 'boolean') {
            setWinterTiresEquipped(parsed.winterTiresEquipped);
          }
          if (typeof parsed.driverAttestationAccepted === 'boolean') {
            setDriverAttestationAccepted(parsed.driverAttestationAccepted);
          }
          if (typeof parsed.defaultSeats === 'number') setDefaultSeats(parsed.defaultSeats);
          if (Array.isArray(parsed.amenities)) setAmenities(parsed.amenities);
          if (typeof parsed.sameSchoolOnly === 'boolean') {
            setSameSchoolOnly(parsed.sameSchoolOnly);
          }
          if (typeof parsed.showSchoolOnProfile === 'boolean') {
            setShowSchoolOnProfile(parsed.showSchoolOnProfile);
          }
          if (typeof parsed.allowDirectMessages === 'boolean') {
            setAllowDirectMessages(parsed.allowDirectMessages);
          }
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
          stepIdx: safeStepIdx,
          commuteRole,
          firstName,
          lastName,
          schoolId,
          vehicleModel,
          vehicleColor,
          vehiclePowertrain,
          winterTiresEquipped,
          driverAttestationAccepted,
          defaultSeats,
          amenities,
          sameSchoolOnly,
          showSchoolOnProfile,
          allowDirectMessages,
          bio,
        })
      );
    } catch {
      // Ignore
    }
  }, [
    safeStepIdx,
    commuteRole,
    firstName,
    lastName,
    schoolId,
    vehicleModel,
    vehicleColor,
    vehiclePowertrain,
    winterTiresEquipped,
    driverAttestationAccepted,
    defaultSeats,
    amenities,
    sameSchoolOnly,
    showSchoolOnProfile,
    allowDirectMessages,
    bio,
    completed,
  ]);

  const handleSearchSchool = async () => {
    if (schoolQuery.trim().length < 2) return;
    setSearchingSchool(true);
    setSaveError(null);
    try {
      const res = await api.searchSchools({ query: schoolQuery, locale });
      if (res.candidates.length > 0) {
        setSchoolCandidates(res.candidates);
      } else {
        setSchoolCandidates(
          res.existingMatches.map((s) => ({
            name: localizeSchoolName(s.nameFr ?? s.name, locale),
            formattedAddress: s.campusLocation,
            placeId: s.googlePlaceId ?? `cssda-${s.id}`,
            lat: s.lat,
            lng: s.lng,
            institutionType: 'training_center',
            verifiedByGoogle: Boolean(s.verifiedByGoogle),
          }))
        );
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setSaveError(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setSearchingSchool(false);
    }
  };

  const handleRegisterCustomSchool = async (
    name: string,
    candidate?: VerifiedSchoolCandidate
  ) => {
    setSaveError(null);
    const localMatch = schools.find(
      (s) =>
        (candidate?.placeId && `cssda-${s.id}` === candidate.placeId) ||
        localizeSchoolName(s.nameFr ?? s.name, locale).toLowerCase() ===
          name.trim().toLowerCase() ||
        s.name.toLowerCase() === name.trim().toLowerCase()
    );
    if (localMatch) {
      setSchoolId(localMatch.id);
      setSchoolCandidates([]);
      setSchoolQuery('');
      return;
    }
    setSaveError(t.errors.schoolCreationDisabled);
  };

  const handleSkipSetup = () => {
    markOnboardingDone(currentUser?.id);
    router.push(safeNext || '/trajets');
  };

  // Persist ALL settings immediately and synchronize workspace mode
  const handleComplete = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await api.updateProfile({
        ...(firstName.trim() ? { firstName: firstName.trim() } : {}),
        lastName: lastName.trim(),
        schoolId,
        commuteRole,
        nurturingOptIn,
        vehicleModel,
        vehicleColor,
        vehiclePowertrain,
        winterTiresEquipped,
        driverAttestationAccepted,
        defaultSeats,
        preferredAmenities: amenities,
        sameSchoolOnly,
        showSchoolOnProfile,
        allowDirectMessages,
        bio,
      });
      setActiveRoleView(
        commuteRole === 'driver' ? 'driver' : 'passenger',
        true
      );
      await refreshAll();
      markOnboardingDone(currentUser?.id);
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

  if (!sessionReady) {
    return (
      <div className="mx-auto max-w-[720px] space-y-6 px-4 py-12 sm:px-6">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const selectedSchoolObj = schools.find((s) => s.id === schoolId);
  const selectedSchoolName = selectedSchoolObj
    ? localizeSchoolName(selectedSchoolObj.nameFr ?? selectedSchoolObj.name, locale)
    : 'CSSDA';

  if (completed) {
    const driverPrimary = commuteRole === 'driver';
    const primaryHref = safeNext || (driverPrimary ? '/my-offers' : '/trajets');
    const primaryLabel =
      safeNext && safeNext !== '/trajets' && safeNext !== '/my-offers'
        ? t.onboarding.nextButton
        : driverPrimary
          ? t.onboarding.goMyOffers
          : t.onboarding.goOffers;

    return (
      <div className="mx-auto max-w-[780px] space-y-8 px-4 py-12 sm:px-6 sm:py-16">
        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-6 sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold text-ink">
            {t.onboarding.doneTitle}
          </h1>
          <p className="mt-2 text-base text-ink-soft">{t.onboarding.doneBody}</p>

          <dl className="mt-6 grid grid-cols-1 gap-3 rounded-[var(--radius-control)] border border-border bg-bg p-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-ink-soft">
                {t.onboarding.summaryRoleLabel}
              </dt>
              <dd className="mt-0.5 font-semibold text-ink">
                {t.onboarding.roles[commuteRole].title}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ink-soft">
                {t.onboarding.summarySchoolLabel}
              </dt>
              <dd className="mt-0.5 truncate font-semibold text-ink">
                {selectedSchoolName}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ink-soft">
                {t.onboarding.summaryPrivacyLabel}
              </dt>
              <dd className="mt-0.5 font-semibold text-ink">
                {sameSchoolOnly ? t.profile.sameSchoolOnlyLabel : t.profile.privacySectionTitle}
              </dd>
            </div>
          </dl>

          <p className="mt-6 text-sm font-medium text-ink">
            {t.onboarding.doneNextLabel}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              variant="primary"
              size="touch"
              onClick={() => router.push(primaryHref)}
            >
              <span>{primaryLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            {primaryHref !== '/trajets' && (
              <Button
                variant="outline"
                size="touch"
                onClick={() => router.push('/trajets')}
              >
                {t.onboarding.goOffers}
              </Button>
            )}
            {commuteRole !== 'passenger' && (
              <Button
                variant="outline"
                size="touch"
                onClick={() => router.push('/publish')}
              >
                {t.onboarding.goPublish}
              </Button>
            )}
            <Button
              variant="outline"
              size="touch"
              onClick={() => router.push('/planner')}
            >
              {t.onboarding.goPlanner}
            </Button>
          </div>
        </div>

        <UserGuideView
          compact
          initialTab={commuteRole === 'driver' ? 'driver' : 'passenger'}
        />
      </div>
    );
  }

  const stepLabels = flowSteps.map((id) =>
    id === 'welcome'
      ? t.onboarding.welcomeStepLabel
      : id === 'role'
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
            {t.onboarding.stepOf(safeStepIdx + 1, flowSteps.length)}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-ink">
            {t.onboarding.heading}
          </h1>
        </div>
        <Button variant="ghost" onClick={handleSkipSetup}>
          {t.onboarding.skipButton}
        </Button>
      </header>

      <div className="mt-6">
        <ProgressSteps
          steps={stepLabels}
          currentIndex={safeStepIdx}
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
        <AnimatePresence mode="wait" initial={false}>
          {currentStepId === 'welcome' && (
            <motion.div
              key="ob-welcome"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-5"
            >
              <div className="space-y-2">
                <Badge variant="neutral">{t.auth.howItWorksBadge}</Badge>
                <h2 className="font-display text-2xl font-semibold text-ink">
                  {t.onboarding.welcomeTitle}
                </h2>
                <p className="text-sm leading-relaxed text-ink-soft sm:text-base">
                  {t.hero.carpoolSummaryBody}
                </p>
              </div>

              <div className="space-y-3">
                {t.hero.howSteps.map((step, idx) => (
                  <div
                    key={step.title}
                    className="flex items-start gap-3.5 rounded-[var(--radius-control)] border border-border bg-surface p-4"
                  >
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-brand/10 font-mono text-xs font-semibold text-brand">
                      0{idx + 1}
                    </span>
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-ink">
                        {step.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-ink-soft sm:text-sm">
                        {step.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 rounded-[var(--radius-control)] border border-border bg-bg p-4 text-xs leading-relaxed text-ink-soft sm:text-sm">
                <p>{t.guide.roleSwitchNote}</p>
                <p>{t.guide.plannerNote}</p>
              </div>
            </motion.div>
          )}

          {currentStepId === 'role' && (
            <motion.div
              key="ob-role"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-4"
            >
              <h2 className="font-display text-2xl font-semibold text-ink">
                {t.onboarding.roleTitle}
              </h2>
              <p className="text-sm text-ink-soft">{t.onboarding.roleBody}</p>
              <div role="radiogroup" className="space-y-3">
                {(
                  [
                    { id: 'both', icon: Users },
                    { id: 'passenger', icon: Compass },
                    { id: 'driver', icon: Car },
                  ] as const
                ).map(({ id: r, icon: Icon }) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={commuteRole === r}
                    onClick={() => setCommuteRole(r)}
                    className={cn(
                      'flex min-h-[76px] w-full items-start gap-3.5 rounded-[var(--radius-container)] border p-4 text-left transition-[transform,border-color,background-color] duration-150 active:scale-[0.98]',
                      commuteRole === r
                        ? 'border-brand bg-brand/10'
                        : 'border-border bg-surface hover:bg-surface-muted/50'
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-control)]',
                        commuteRole === r
                          ? 'bg-brand text-brand-fg'
                          : 'bg-surface-muted text-ink-soft'
                      )}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                        {t.onboarding.roles[r].title}
                        {r === 'both' && (
                          <Badge variant="brand">
                            {t.onboarding.roles.both.recommended}
                          </Badge>
                        )}
                      </span>
                      <span className="mt-1 block text-sm text-ink-soft">
                        {t.onboarding.roles[r].desc}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {currentStepId === 'school' && (
            <motion.div
              key="ob-school"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-5"
            >
              <div>
                <h2 className="font-display text-2xl font-semibold text-ink">
                  {t.onboarding.schoolTitle}
                </h2>
                <p className="mt-1 text-sm text-ink-soft">
                  {t.onboarding.schoolBody}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label
                    htmlFor="ob-firstname"
                    className="block text-sm font-medium text-ink"
                  >
                    {t.onboarding.firstNameLabel}
                  </label>
                  <input
                    id="ob-firstname"
                    type="text"
                    maxLength={60}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
                  />
                </div>
                <div className="space-y-2">
                  <label
                    htmlFor="ob-lastname"
                    className="block text-sm font-medium text-ink"
                  >
                    {t.onboarding.lastNameLabel}
                  </label>
                  <input
                    id="ob-lastname"
                    type="text"
                    maxLength={60}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm text-ink"
                  />
                </div>
              </div>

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
            </motion.div>
          )}

          {currentStepId === 'vehicle' && (
            <motion.div
              key="ob-vehicle"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-5"
            >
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
                  {t.driver.vehicle.powertrainLabel}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['gas', 'hybrid', 'ev'] as const).map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      aria-pressed={vehiclePowertrain === pt}
                      onClick={() => setVehiclePowertrain(pt)}
                      className={cn(
                        'min-h-[44px] rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150',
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

              <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={winterTiresEquipped}
                  onChange={(e) => setWinterTiresEquipped(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-brand"
                />
                <span className="text-sm text-ink">
                  {t.driver.vehicle.winterTiresLabel}
                </span>
              </label>

              <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-[var(--radius-control)] border border-border bg-surface-muted p-3">
                <input
                  type="checkbox"
                  checked={driverAttestationAccepted}
                  onChange={(e) => setDriverAttestationAccepted(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-brand"
                />
                <span className="text-sm text-ink">
                  {t.driver.vehicle.attestationLabel}
                </span>
              </label>
            </motion.div>
          )}

          {currentStepId === 'profile' && (
            <motion.div
              key="ob-profile"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="space-y-5"
            >
              <div>
                <h2 className="font-display text-2xl font-semibold text-ink">
                  {t.onboarding.profileTitle}
                </h2>
                <p className="mt-1 text-sm text-ink-soft">
                  {t.onboarding.profileBody}
                </p>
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
                          'min-h-[40px] rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-[transform,border-color,background-color,color] duration-150 active:scale-[0.96]',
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

              <div className="space-y-3 rounded-[var(--radius-container)] border border-border bg-surface p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Lock className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.onboarding.privacySectionLabel}</span>
                </div>

                <label className="flex min-h-[40px] cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={sameSchoolOnly}
                    onChange={(e) => setSameSchoolOnly(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-brand"
                  />
                  <span className="text-sm text-ink">
                    {t.profile.sameSchoolOnlyLabel}
                  </span>
                </label>

                <label className="flex min-h-[40px] cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={showSchoolOnProfile}
                    onChange={(e) => setShowSchoolOnProfile(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-brand"
                  />
                  <span className="text-sm text-ink">
                    {t.profile.showSchoolOnProfileLabel}
                  </span>
                </label>

                <label className="flex min-h-[40px] cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={allowDirectMessages}
                    onChange={(e) => setAllowDirectMessages(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-brand"
                  />
                  <span className="text-sm text-ink">
                    {t.profile.allowDirectMessagesLabel}
                  </span>
                </label>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="ob-bio"
                  className="block text-sm font-medium text-ink"
                >
                  {t.onboarding.bioLabel}
                </label>
                <textarea
                  id="ob-bio"
                  rows={3}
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
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-6">
          {safeStepIdx < flowSteps.length - 1 ? (
            <Button
              variant="primary"
              size="touch"
              onClick={() => setStepIdx((s) => s + 1)}
            >
              <span>
                {currentStepId === 'welcome'
                  ? t.onboarding.welcomeStartButton
                  : t.onboarding.nextButton}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              variant="primary"
              size="touch"
              loading={saving}
              onClick={() => void handleComplete()}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>{t.onboarding.finishButton}</span>
            </Button>
          )}
          {safeStepIdx > 0 && (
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
