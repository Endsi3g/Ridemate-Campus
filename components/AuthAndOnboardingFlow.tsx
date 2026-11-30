'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Compass,
  GraduationCap,
  Mail,
  Map as MapIcon,
  MapPin,
  Minus,
  Plus,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  RIDE_PREFERENCE_KEYS,
  type Locale,
} from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';
import {
  EDITORIAL_EASE,
  STEP_SLIDE_VARIANTS,
  getAdaptiveOnboardingSteps,
  type OnboardingStepId,
} from '../lib/motion-presets';
import type { SchoolItem, UserProfile } from './types';
import { AppleLogo, GoogleLogo, GoogleMapsLogo } from './BrandLogos';

interface VerifiedCandidate {
  placeId: string;
  name: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  institutionType: string;
  verifiedByGoogle: boolean;
}

const PREF_LABELS: Record<Locale, Record<string, string>> = {
  fr: {
    non_fumeur: 'Non-fumeur',
    bagages: 'Espace sac / bagages',
    musique_calme: 'Musique calme',
    detour_flexible: 'Détour flexible',
    ponctuel: 'Départ ponctuel',
  },
  en: {
    non_fumeur: 'Non-smoking',
    bagages: 'Backpack / trunk space',
    musique_calme: 'Calm music',
    detour_flexible: 'Flexible pickup',
    ponctuel: 'Punctual departure',
  },
};

export interface OnboardingResultPayload {
  commuteRole: 'passenger' | 'driver' | 'both';
  schoolId: number;
  nurturingOptIn: boolean;
  firstName: string;
  vehicleModel: string;
  vehicleColor: string;
  defaultSeats: number;
  preferredAmenities: string[];
  bio: string;
  avatarUrl: string | null;
}

/**
 * Dedicated Full-Page Sign-Up & Sign-In View.
 * In Sign-Up mode, completing authentication transitions immediately into the full Adaptive Onboarding Flow.
 */
export function AuthFlowView({
  initialMode,
  locale,
  t,
  schools,
  authLoading,
  authError,
  onBack,
  onGoogleSignIn,
  onAppleSignIn,
  onSchoolAuthSuccess,
  onPilotSignIn,
}: {
  initialMode: 'signin' | 'signup';
  locale: Locale;
  t: Translations;
  schools: SchoolItem[];
  authLoading: boolean;
  authError: string | null;
  onBack: () => void;
  onGoogleSignIn: (
    meta?: {
      commuteRole: 'driver' | 'passenger' | 'both';
      schoolId: number | null;
      nurturingOptIn: boolean;
    },
    startOnboarding?: boolean
  ) => Promise<void>;
  onAppleSignIn: (
    meta?: {
      commuteRole: 'driver' | 'passenger' | 'both';
      schoolId: number | null;
      nurturingOptIn: boolean;
    },
    startOnboarding?: boolean
  ) => Promise<void>;
  onSchoolAuthSuccess: (
    token: string,
    user: UserProfile,
    startOnboarding?: boolean
  ) => void;
  onPilotSignIn: (startOnboarding?: boolean) => Promise<void>;
}) {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [emailStep, setEmailStep] = useState<'request' | 'verify'>('request');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [selectedSchoolId, setSelectedSchoolId] = useState<number>(
    schools[0]?.id ?? 1
  );
  const [code, setCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSignup = mode === 'signup';

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/school-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request',
          email,
          firstName,
          schoolId: selectedSchoolId,
          commuteRole: 'both',
          nurturingOptIn: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLocalError(
          locale === 'fr'
            ? 'Veuillez entrer une adresse courriel valide.'
            : 'Please enter a valid email address.'
        );
        return;
      }
      setPreviewCode(data.previewCode ?? null);
      setEmailStep('verify');
    } catch {
      setLocalError(t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/school-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          email,
          code,
          commuteRole: 'both',
          nurturingOptIn: true,
          schoolId: selectedSchoolId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLocalError(t.auth.invalidCodeError);
        return;
      }
      onSchoolAuthSuccess(data.token, data.user, isSignup);
    } catch {
      setLocalError(t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink min-h-[44px]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{locale === 'fr' ? 'Retour' : 'Back'}</span>
      </motion.button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Editorial Context Column */}
        <div className="lg:col-span-5 rounded-3xl border border-border bg-surface p-7 sm:p-9 flex flex-col justify-between space-y-8 shadow-xs">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-brand">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {locale === 'fr'
                  ? 'Réseau étudiant gratuit · Québec'
                  : 'Free Student Network · Quebec'}
              </span>
            </span>

            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink leading-[1.15]">
              {isSignup
                ? locale === 'fr'
                  ? 'Rejoignez votre campus en 2 minutes.'
                  : 'Join your campus in 2 minutes.'
                : locale === 'fr'
                  ? 'Bon retour sur RideMate Campus.'
                  : 'Welcome back to RideMate Campus.'}
            </h1>

            <p className="text-sm sm:text-base text-ink-soft leading-relaxed">
              {isSignup
                ? locale === 'fr'
                  ? 'Créez votre compte avec Google, Apple ou n’importe quel courriel, puis suivez notre onboarding adaptatif pour configurer votre établissement et vos trajets.'
                  : 'Create your account with Google, Apple, or any email, then glide through adaptive onboarding tailored to your school and commute role.'
                : locale === 'fr'
                  ? 'Retrouvez vos trajets favoris, vos conversations privées et la carte interactive en temps réel.'
                  : 'Access your bookmarked rides, private campus chats, and live interactive map.'}
            </p>
          </div>

          {/* What happens next steps */}
          <div className="space-y-3 pt-6 border-t border-border">
            <p className="text-xs font-semibold text-ink">
              {isSignup
                ? locale === 'fr'
                  ? 'Votre parcours d’inscription complet :'
                  : 'Your complete sign-up journey:'
                : locale === 'fr'
                  ? 'Inclus avec votre compte gratuit :'
                  : 'Included with your free account:'}
            </p>
            <ol className="space-y-2.5 text-xs sm:text-sm text-ink-soft">
              {(isSignup
                ? locale === 'fr'
                  ? [
                      '1. Créez votre accès (Google, Apple, courriel ou pilote)',
                      '2. Choisissez votre rôle (Passager, Conducteur ou Les deux)',
                      '3. Sélectionnez ou ajoutez votre école vérifiée sur Google',
                      '4. Personnalisez votre véhicule (si conducteur) et votre profil',
                    ]
                  : [
                      '1. Create your access (Google, Apple, email, or pilot)',
                      '2. Pick your role (Passenger, Driver, or Both)',
                      '3. Select or add your Google-verified school or center',
                      '4. Customize your vehicle (if driving) and student profile',
                    ]
                : locale === 'fr'
                  ? [
                      '• Zéro frais et aucun paiement intégré',
                      '• Messagerie privée sans exposer votre numéro',
                      '• Vérification instantanée pour les courriels scolaires',
                    ]
                  : [
                      '• Zero fees and no in-app payments',
                      '• Private chat without exposing phone or email',
                      '• Automatic campus verification for school emails',
                    ]
              ).map((line) => (
                <li key={line} className="leading-snug">
                  {line}
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Right Interactive Auth Form Column */}
        <div className="lg:col-span-7 rounded-3xl border border-border bg-surface p-7 sm:p-9 space-y-6 shadow-xs">
          {/* Animated Sign-In / Sign-Up Segmented Switcher */}
          <div className="inline-flex p-1.5 rounded-2xl bg-surface-muted border border-border">
            {(['signup', 'signin'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMode(tab);
                    setEmailStep('request');
                    setLocalError(null);
                  }}
                  className={`relative min-h-[42px] px-5 py-2 text-xs sm:text-sm font-semibold rounded-xl transition-colors ${
                    active ? 'text-ink' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-surface shadow-xs border border-border"
                    />
                  )}
                  <span className="relative z-10">
                    {tab === 'signup'
                      ? locale === 'fr'
                        ? 'S’inscrire'
                        : 'Sign up'
                      : t.nav.signIn}
                  </span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={`${mode}-${emailStep}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
              className="space-y-5"
            >
              {/* Google & Apple Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={authLoading}
                  onClick={() =>
                    void onGoogleSignIn(
                      {
                        commuteRole: 'both',
                        schoolId: selectedSchoolId,
                        nurturingOptIn: true,
                      },
                      isSignup
                    )
                  }
                  className="min-h-[48px] px-4 py-2.5 text-sm font-semibold text-ink bg-bg border border-border hover:border-brand rounded-xl flex items-center justify-center gap-2.5 transition-colors"
                >
                  <GoogleLogo className="w-4 h-4 shrink-0" />
                  <span>
                    {locale === 'fr'
                      ? 'Continuer avec Google'
                      : 'Continue with Google'}
                  </span>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={authLoading}
                  onClick={() =>
                    void onAppleSignIn(
                      {
                        commuteRole: 'both',
                        schoolId: selectedSchoolId,
                        nurturingOptIn: true,
                      },
                      isSignup
                    )
                  }
                  className="min-h-[48px] px-4 py-2.5 text-sm font-semibold text-bg bg-ink hover:opacity-90 rounded-xl flex items-center justify-center gap-2.5 transition-opacity"
                >
                  <AppleLogo className="w-4 h-4 shrink-0" />
                  <span>
                    {locale === 'fr'
                      ? 'Continuer avec Apple'
                      : 'Continue with Apple'}
                  </span>
                </motion.button>
              </div>

              <div className="relative flex items-center justify-center">
                <span className="w-full border-t border-border" />
                <span className="bg-surface px-3 text-xs text-ink-soft whitespace-nowrap">
                  {locale === 'fr'
                    ? 'ou avec votre adresse courriel (scolaire ou personnelle)'
                    : 'or with your email address (school or personal)'}
                </span>
                <span className="w-full border-t border-border" />
              </div>

              {emailStep === 'request' ? (
                <form onSubmit={handleRequestCode} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="auth-page-email"
                        className="block text-xs font-semibold text-ink mb-1.5"
                      >
                        {locale === 'fr' ? 'Adresse courriel' : 'Email address'}
                      </label>
                      <input
                        id="auth-page-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t.auth.emailPlaceholder}
                        className="w-full min-h-[46px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-page-firstname"
                        className="block text-xs font-semibold text-ink mb-1.5"
                      >
                        {t.auth.firstNameLabel}
                      </label>
                      <input
                        id="auth-page-firstname"
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder={t.auth.firstNamePlaceholder}
                        className="w-full min-h-[46px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>

                  {!isSignup && (
                    <div>
                      <label
                        htmlFor="auth-page-school"
                        className="block text-xs font-semibold text-ink mb-1.5"
                      >
                        {t.auth.schoolLabel}
                      </label>
                      <select
                        id="auth-page-school"
                        value={selectedSchoolId}
                        onChange={(e) =>
                          setSelectedSchoolId(Number(e.target.value))
                        }
                        className="w-full min-h-[46px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                      >
                        {schools.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <motion.button
                    type="submit"
                    disabled={submitting}
                    whileHover={{ scale: 1.008 }}
                    whileTap={{ scale: 0.985 }}
                    className="w-full min-h-[48px] px-5 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                    <span>
                      {submitting
                        ? t.common.loading
                        : isSignup
                          ? locale === 'fr'
                            ? 'Continuer vers l’onboarding →'
                            : 'Continue to onboarding →'
                          : t.auth.sendCodeButton}
                    </span>
                  </motion.button>
                </form>
              ) : (
                <form onSubmit={handleVerifyCode} className="space-y-4">
                  {previewCode && (
                    <div
                      role="status"
                      className="p-3.5 rounded-xl bg-highlight/10 border border-highlight/30 text-xs text-ink flex items-center justify-between gap-2"
                    >
                      <span>{t.auth.previewCodeNotice}</span>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => setCode(previewCode)}
                        className="font-mono font-bold text-sm px-3 py-1 rounded-lg bg-surface border border-highlight/40 text-ink hover:border-brand"
                      >
                        {previewCode}
                      </motion.button>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-page-code"
                      className="block text-xs font-semibold text-ink mb-1.5"
                    >
                      {t.auth.codeLabel}
                    </label>
                    <input
                      id="auth-page-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={code}
                      onChange={(e) =>
                        setCode(e.target.value.replace(/\D/g, ''))
                      }
                      placeholder={t.auth.codePlaceholder}
                      className="w-full min-h-[48px] px-4 py-2 text-lg font-mono tracking-widest rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setEmailStep('request')}
                      className="min-h-[46px] px-4 py-2 text-xs font-semibold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl"
                    >
                      {t.auth.backButton}
                    </button>
                    <motion.button
                      type="submit"
                      whileTap={{ scale: 0.985 }}
                      disabled={submitting || code.length < 6}
                      className="flex-1 min-h-[46px] px-5 py-2 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-xl transition-colors"
                    >
                      {submitting
                        ? t.common.loading
                        : isSignup
                          ? locale === 'fr'
                            ? 'Valider et lancer l’onboarding'
                            : 'Verify & start onboarding'
                          : t.auth.verifyButton}
                    </motion.button>
                  </div>
                </form>
              )}

              {(localError || authError) && (
                <p
                  role="alert"
                  className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-xs font-medium text-danger"
                >
                  {localError || authError}
                </p>
              )}

              {/* Instant Working Pilot Account */}
              <div className="pt-4 border-t border-border space-y-2.5">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  disabled={authLoading}
                  onClick={() => void onPilotSignIn(isSignup)}
                  className="w-full min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-ink bg-bg hover:bg-surface-muted border border-border rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-highlight" />
                  <span>
                    {isSignup
                      ? locale === 'fr'
                        ? 'Tester l’inscription + onboarding complet (compte pilote)'
                        : 'Try full sign-up + adaptive onboarding (pilot account)'
                      : t.auth.pilotQuickLabel}
                  </span>
                </motion.button>
                <p className="text-[11px] text-ink-soft text-center">
                  {locale === 'fr'
                    ? 'Les courriels d’établissements (.ca, .qc.ca, .net) obtiennent automatiquement le badge vérifié.'
                    : 'Institutional emails automatically receive the verified campus badge.'}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

/**
 * Full-Page Adaptive Role-Based Onboarding Flow.
 * Dynamically inserts the Vehicle & Onboard Comfort step when commuteRole is 'driver' or 'both'.
 */
export function OnboardingFlowView({
  currentUser,
  schools,
  locale,
  t,
  onSchoolAdded,
  onComplete,
  onSkipToOffers,
}: {
  currentUser: UserProfile;
  schools: SchoolItem[];
  locale: Locale;
  t: Translations;
  onSchoolAdded: (school: SchoolItem) => void;
  onComplete: (
    payload: OnboardingResultPayload,
    nextAction: 'offers' | 'planner' | 'publish'
  ) => Promise<void>;
  onSkipToOffers: () => void;
}) {
  const [commuteRole, setCommuteRole] = useState<
    'passenger' | 'driver' | 'both'
  >(currentUser.commuteRole ?? 'both');
  const [nurturingOptIn, setNurturingOptIn] = useState(
    currentUser.nurturingOptIn ?? true
  );
  const [selectedSchoolId, setSelectedSchoolId] = useState<number>(
    currentUser.schoolId ?? schools[0]?.id ?? 1
  );
  const [otherSchoolMode, setOtherSchoolMode] = useState(false);

  // Google Places verification for custom school / training center
  const [schoolQuery, setSchoolQuery] = useState('');
  const [schoolCity, setSchoolCity] = useState('Montréal, QC');
  const [searchingSchool, setSearchingSchool] = useState(false);
  const [schoolCandidates, setSchoolCandidates] = useState<VerifiedCandidate[]>(
    []
  );
  const [schoolSearchDone, setSchoolSearchDone] = useState(false);
  const [schoolSearchError, setSchoolSearchError] = useState<string | null>(
    null
  );
  const [registeringSchool, setRegisteringSchool] = useState(false);
  const [registeredSchoolBanner, setRegisteredSchoolBanner] = useState<
    string | null
  >(null);

  // Adaptive Step 3: Driver Vehicle Details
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
    currentUser.preferredAmenities ?? ['non_fumeur', 'ponctuel']
  );

  // Step 4: Profile & Photo
  const [firstName, setFirstName] = useState(currentUser.firstName);
  const [bio, setBio] = useState(currentUser.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    currentUser.avatarUrl ?? null
  );

  // Adaptive step machine
  const steps = getAdaptiveOnboardingSteps(commuteRole);
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [completed, setCompleted] = useState(false);
  const [saving, setSaving] = useState(false);

  const safeIndex = Math.min(stepIndex, steps.length - 1);
  const currentStepId: OnboardingStepId = steps[safeIndex];

  const stepLabels: Record<OnboardingStepId, string> = {
    role: locale === 'fr' ? 'Votre rôle' : 'Your role',
    school: locale === 'fr' ? 'Établissement' : 'Campus',
    vehicle: locale === 'fr' ? 'Véhicule' : 'Vehicle',
    profile: locale === 'fr' ? 'Profil & confort' : 'Profile',
  };

  const goIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(steps.length - 1, nextIdx));
    setDirection(clamped >= safeIndex ? 1 : -1);
    setStepIndex(clamped);
  };

  const toggleAmenity = (key: string) => {
    setPreferredAmenities((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSearchSchoolOnGoogle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (schoolQuery.trim().length < 3) {
      setSchoolSearchError(
        locale === 'fr'
          ? 'Entrez au moins 3 caractères (ex. Cégep Ahuntsic, CFP Montréal).'
          : 'Enter at least 3 characters (e.g. Dawson College, CFP Montreal).'
      );
      return;
    }
    setSearchingSchool(true);
    setSchoolSearchError(null);
    setSchoolSearchDone(false);
    try {
      const res = await fetch('/api/schools/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'search',
          query: schoolQuery.trim(),
          city: schoolCity.trim() || 'Montréal, QC',
          locale,
        }),
      });
      const data = await res.json();
      setSchoolCandidates(Array.isArray(data.candidates) ? data.candidates : []);
      setSchoolSearchDone(true);
    } catch {
      setSchoolSearchError(t.common.errorGeneric);
    } finally {
      setSearchingSchool(false);
    }
  };

  const handleRegisterCustomSchool = async (
    candidate: VerifiedCandidate | { manualName: string; address: string }
  ) => {
    setRegisteringSchool(true);
    setSchoolSearchError(null);
    try {
      const payload =
        'placeId' in candidate
          ? {
              action: 'register',
              name: candidate.name,
              formattedAddress: candidate.formattedAddress,
              placeId: candidate.placeId,
              lat: candidate.lat,
              lng: candidate.lng,
              institutionType: candidate.institutionType,
              verifiedByGoogle: candidate.verifiedByGoogle,
            }
          : {
              action: 'register',
              name: candidate.manualName,
              formattedAddress: candidate.address || 'Montréal, QC',
              verifiedByGoogle: false,
              institutionType: 'training_center',
            };

      const res = await fetch('/api/schools/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.school) {
        setSchoolSearchError(t.common.errorGeneric);
        return;
      }
      const added: SchoolItem = data.school;
      onSchoolAdded(added);
      setSelectedSchoolId(added.id);
      setOtherSchoolMode(false);
      setRegisteredSchoolBanner(
        locale === 'fr'
          ? `« ${added.name} » a été ajouté à la base RideMate !`
          : `“${added.name}” has been registered into RideMate!`
      );
    } catch {
      setSchoolSearchError(t.common.errorGeneric);
    } finally {
      setRegisteringSchool(false);
    }
  };

  const handleFinish = async (nextAction: 'offers' | 'planner' | 'publish') => {
    setSaving(true);
    try {
      await onComplete(
        {
          commuteRole,
          schoolId: selectedSchoolId,
          nurturingOptIn,
          firstName: firstName.trim() || currentUser.firstName,
          vehicleModel: vehicleModel.trim(),
          vehicleColor: vehicleColor.trim(),
          defaultSeats,
          preferredAmenities,
          bio: bio.trim(),
          avatarUrl,
        },
        nextAction
      );
    } finally {
      setSaving(false);
    }
  };

  const progressPercent = completed
    ? 100
    : Math.round(((safeIndex + 1) / steps.length) * 100);

  const selectedSchoolName =
    schools.find((s) => s.id === selectedSchoolId)?.name ??
    currentUser.schoolName ??
    'Campus';

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* Stepper Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-brand">
          <Sparkles className="w-4 h-4 text-highlight" />
          <span>
            {locale === 'fr'
              ? 'Configuration personnalisée de votre compte'
              : 'Personalized student onboarding'}
          </span>
        </div>
        {!completed && (
          <button
            type="button"
            onClick={onSkipToOffers}
            className="text-xs font-medium text-ink-soft hover:text-ink underline underline-offset-4"
          >
            {locale === 'fr' ? 'Configurer plus tard' : 'Skip for now'}
          </button>
        )}
      </div>

      {/* Adaptive Step Indicators */}
      {!completed && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            {steps.map((sId, idx) => {
              const isActive = idx === safeIndex;
              const isDone = idx < safeIndex;
              return (
                <button
                  key={sId}
                  type="button"
                  onClick={() => goIndex(idx)}
                  className={`inline-flex items-center gap-1.5 font-semibold transition-colors ${
                    isActive
                      ? 'text-brand'
                      : isDone
                        ? 'text-success'
                        : 'text-ink-soft'
                  }`}
                >
                  <span className="font-mono tabular-nums">{idx + 1}.</span>
                  <span>{stepLabels[sId]}</span>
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

      {/* Animated Adaptive Step Stage */}
      <AnimatePresence mode="wait" custom={direction}>
        {!completed && currentStepId === 'role' && (
          <motion.div
            key="onboard-role"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-6 sm:p-9 space-y-6 shadow-xs"
          >
            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {locale === 'fr'
                  ? `Bienvenue ${firstName} ! Comment allez-vous voyager ?`
                  : `Welcome ${firstName}! How will you commute?`}
              </h1>
              <p className="text-sm text-ink-soft max-w-[65ch]">
                {locale === 'fr'
                  ? 'Le parcours s’adapte automatiquement : si vous êtes conducteur (ou les deux), nous ajouterons l’étape véhicule.'
                  : 'Onboarding adapts to you: choosing Driver or Both automatically includes your vehicle setup step.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {(
                [
                  {
                    id: 'passenger',
                    icon: Users,
                    title: locale === 'fr' ? 'Passager' : 'Passenger',
                    desc:
                      locale === 'fr'
                        ? 'Je cherche des places vers mon campus (3 étapes)'
                        : 'Looking for campus rides (3 quick steps)',
                  },
                  {
                    id: 'driver',
                    icon: Car,
                    title: locale === 'fr' ? 'Conducteur' : 'Driver',
                    desc:
                      locale === 'fr'
                        ? 'Je partage des places dans mon auto (4 étapes)'
                        : 'Sharing seats in my vehicle (4 steps)',
                  },
                  {
                    id: 'both',
                    icon: Sparkles,
                    title: locale === 'fr' ? 'Les deux' : 'Both',
                    desc:
                      locale === 'fr'
                        ? 'Flexible selon mon horaire de cours (4 étapes)'
                        : 'Flexible depending on my schedule (4 steps)',
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = commuteRole === opt.id;
                return (
                  <motion.button
                    key={opt.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => setCommuteRole(opt.id)}
                    className={`text-left p-5 rounded-2xl border transition-all space-y-2 ${
                      active
                        ? 'border-brand bg-brand/6 ring-1 ring-brand'
                        : 'border-border bg-bg hover:border-brand/50'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 ${
                        active ? 'text-brand' : 'text-ink-soft'
                      }`}
                    />
                    <p className="font-display text-lg font-semibold text-ink">
                      {opt.title}
                    </p>
                    <p className="text-xs text-ink-soft leading-relaxed">
                      {opt.desc}
                    </p>
                  </motion.button>
                );
              })}
            </div>

            <label className="flex items-start gap-3.5 p-4 rounded-2xl bg-bg border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={nurturingOptIn}
                onChange={(e) => setNurturingOptIn(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[var(--primary)]"
              />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-ink">
                  {locale === 'fr'
                    ? 'Recevoir la séquence de bienvenue étudiante (4 courriels utiles, zéro spam)'
                    : 'Receive the 4-part student welcome & commute guide (zero spam)'}
                </p>
                <p className="text-xs text-ink-soft leading-relaxed">
                  {locale === 'fr'
                    ? 'Jour 0 : Sécurité · Jour +2 : Corridors actifs · Jour +5 : Points publics · Jour +10 : Astuces mobile.'
                    : 'Day 0: Safety · Day +2: Active routes · Day +5: Public hubs · Day +10: Mobile tips.'}
                </p>
              </div>
            </label>

            <div className="flex justify-end pt-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => goIndex(1)}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <span>
                  {locale === 'fr'
                    ? 'Choisir mon établissement'
                    : 'Choose my campus'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>
        )}

        {!completed && currentStepId === 'school' && (
          <motion.div
            key="onboard-school"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-6 sm:p-9 space-y-5 shadow-xs"
          >
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {locale === 'fr' ? 'Où étudiez-vous ?' : 'Where do you study?'}
              </h1>
              <p className="text-sm text-ink-soft mt-1">
                {locale === 'fr'
                  ? 'Sélectionnez votre université, cégep ou ajoutez votre centre de formation vérifié sur Google.'
                  : 'Select your university, college, or register your training center verified via Google.'}
              </p>
            </div>

            {registeredSchoolBanner && (
              <div
                role="status"
                className="p-3.5 rounded-xl bg-success/10 border border-success/30 text-xs text-success flex items-center gap-2 font-medium"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{registeredSchoolBanner}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="onboard-school-select"
                className="block text-xs font-semibold text-ink mb-1.5"
              >
                {t.auth.schoolLabel}
              </label>
              <select
                id="onboard-school-select"
                value={otherSchoolMode ? 'other' : String(selectedSchoolId)}
                onChange={(e) => {
                  if (e.target.value === 'other') {
                    setOtherSchoolMode(true);
                  } else {
                    setOtherSchoolMode(false);
                    setSelectedSchoolId(Number(e.target.value));
                  }
                }}
                className="w-full min-h-[46px] px-4 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.verifiedByGoogle ? ' ✓' : ''}
                  </option>
                ))}
                <option value="other">
                  {locale === 'fr'
                    ? '+ Autre école / Centre de formation (vérifier sur Google)'
                    : '+ Other school / Training center (verify via Google)'}
                </option>
              </select>
            </div>

            {!otherSchoolMode && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => setOtherSchoolMode(true)}
                className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold text-brand bg-brand/8 hover:bg-brand/12 border border-brand/25 rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Building2 className="w-4 h-4" />
                <span>
                  {locale === 'fr'
                    ? 'Votre école ou centre de formation n’est pas listé ? Ajoutez-le'
                    : 'School or training center not listed? Verify & add it'}
                </span>
              </motion.button>
            )}

            {otherSchoolMode && (
              <div className="p-5 rounded-2xl border border-border bg-bg space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <GoogleMapsLogo className="w-4 h-4" />
                    <span>
                      {locale === 'fr'
                        ? 'Vérification Google Places de votre établissement'
                        : 'Google Places School Verification'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOtherSchoolMode(false)}
                    className="text-xs text-ink-soft hover:text-ink underline"
                  >
                    {t.common.cancel}
                  </button>
                </div>

                <form
                  onSubmit={handleSearchSchoolOnGoogle}
                  className="space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={schoolQuery}
                      onChange={(e) => setSchoolQuery(e.target.value)}
                      placeholder={
                        locale === 'fr'
                          ? 'Ex. Cégep du Vieux Montréal, CFP…'
                          : 'e.g. Dawson College, Trade Center…'
                      }
                      className="sm:col-span-2 min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-border bg-surface text-ink"
                    />
                    <input
                      type="text"
                      value={schoolCity}
                      onChange={(e) => setSchoolCity(e.target.value)}
                      placeholder="Montréal, QC"
                      className="min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-border bg-surface text-ink"
                    />
                  </div>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.985 }}
                    disabled={searchingSchool}
                    className="w-full min-h-[44px] px-4 py-2 text-xs font-semibold text-brand-fg bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>
                      {searchingSchool
                        ? locale === 'fr'
                          ? 'Vérification sur Google…'
                          : 'Verifying on Google…'
                        : locale === 'fr'
                          ? 'Vérifier l’existence sur Google'
                          : 'Verify school on Google'}
                    </span>
                  </motion.button>
                </form>

                {schoolSearchError && (
                  <p role="alert" className="text-xs text-danger font-medium">
                    {schoolSearchError}
                  </p>
                )}

                {schoolSearchDone && schoolCandidates.length > 0 && (
                  <ul className="space-y-2">
                    {schoolCandidates.map((cand) => (
                      <li
                        key={cand.placeId}
                        className="p-3 rounded-xl bg-surface border border-border flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink truncate flex items-center gap-1.5">
                            <GraduationCap className="w-3.5 h-3.5 text-brand shrink-0" />
                            <span className="truncate">{cand.name}</span>
                          </p>
                          <p className="text-[11px] text-ink-soft truncate mt-0.5 flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {cand.formattedAddress}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={registeringSchool}
                          onClick={() => void handleRegisterCustomSchool(cand)}
                          className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg shrink-0"
                        >
                          {locale === 'fr' ? 'Ajouter' : 'Add'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {schoolSearchDone && schoolCandidates.length === 0 && (
                  <div className="p-3.5 rounded-xl bg-surface border border-border space-y-2.5">
                    <p className="text-xs text-ink-soft">
                      {locale === 'fr'
                        ? `Enregistrer « ${schoolQuery.trim()} » pour votre cohorte :`
                        : `Register “${schoolQuery.trim()}” for your cohort:`}
                    </p>
                    <button
                      type="button"
                      disabled={registeringSchool || schoolQuery.trim().length < 3}
                      onClick={() =>
                        void handleRegisterCustomSchool({
                          manualName: schoolQuery.trim(),
                          address: schoolCity.trim() || 'Montréal, QC',
                        })
                      }
                      className="min-h-[38px] px-4 py-1.5 text-xs font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg"
                    >
                      {locale === 'fr'
                        ? `Enregistrer « ${schoolQuery.trim()} »`
                        : `Register “${schoolQuery.trim()}”`}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => goIndex(safeIndex - 1)}
                className="min-h-[46px] px-4 py-2 text-sm font-semibold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{locale === 'fr' ? 'Retour' : 'Back'}</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => goIndex(safeIndex + 1)}
                className="min-h-[48px] px-6 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl inline-flex items-center gap-2 transition-colors"
              >
                <span>{locale === 'fr' ? 'Continuer' : 'Continue'}</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>
        )}

        {!completed && currentStepId === 'vehicle' && (
          <motion.div
            key="onboard-vehicle"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-6 sm:p-9 space-y-6 shadow-xs"
          >
            <div>
              <span className="text-xs font-semibold text-highlight inline-flex items-center gap-1.5">
                <Car className="w-4 h-4" />
                <span>
                  {locale === 'fr'
                    ? 'Étape adaptative Conducteur'
                    : 'Adaptive Driver Step'}
                </span>
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink mt-1">
                {locale === 'fr'
                  ? 'Votre véhicule et confort à bord'
                  : 'Your vehicle & onboard comfort'}
              </h1>
              <p className="text-sm text-ink-soft mt-1">
                {locale === 'fr'
                  ? 'Ces infos pré-rempliront automatiquement vos futures publications de trajets.'
                  : 'These details automatically pre-fill your future campus ride postings.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="onboard-veh-model"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  {locale === 'fr'
                    ? 'Marque et modèle'
                    : 'Make & model'}
                </label>
                <input
                  id="onboard-veh-model"
                  type="text"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="Ex. Honda Civic 2021, Mazda 3"
                  className="w-full min-h-[46px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="onboard-veh-color"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  {locale === 'fr' ? 'Couleur' : 'Color'}
                </label>
                <input
                  id="onboard-veh-color"
                  type="text"
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  placeholder={locale === 'fr' ? 'Ex. Gris argent' : 'e.g. Silver'}
                  className="w-full min-h-[46px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                />
              </div>
            </div>

            {/* Tactile Default Seats Stepper */}
            <div className="p-4 rounded-2xl border border-border bg-bg flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {locale === 'fr'
                    ? 'Places passagers par défaut'
                    : 'Default passenger seats'}
                </p>
                <p className="text-xs text-ink-soft">
                  {locale === 'fr'
                    ? 'Modifiable à chaque trajet publié'
                    : 'Adjustable on every ride you post'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  disabled={defaultSeats <= 1}
                  onClick={() => setDefaultSeats((n) => Math.max(1, n - 1))}
                  aria-label="Moins de places"
                  className="w-10 h-10 rounded-xl border border-border bg-surface hover:border-brand disabled:opacity-40 flex items-center justify-center text-ink"
                >
                  <Minus className="w-4 h-4" />
                </motion.button>
                <span className="font-mono text-lg font-bold text-ink tabular-nums w-6 text-center">
                  {defaultSeats}
                </span>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  disabled={defaultSeats >= 6}
                  onClick={() => setDefaultSeats((n) => Math.min(6, n + 1))}
                  aria-label="Plus de places"
                  className="w-10 h-10 rounded-xl border border-border bg-surface hover:border-brand disabled:opacity-40 flex items-center justify-center text-ink"
                >
                  <Plus className="w-4 h-4" />
                </motion.button>
              </div>
            </div>

            {/* Clickable Comfort Preferences */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-ink">
                {locale === 'fr'
                  ? 'Préférences à bord'
                  : 'Onboard preferences'}
              </p>
              <div className="flex flex-wrap gap-2">
                {RIDE_PREFERENCE_KEYS.map((pref) => {
                  const active = preferredAmenities.includes(pref);
                  return (
                    <motion.button
                      key={pref}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => toggleAmenity(pref)}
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

            <div className="flex items-center justify-between gap-3 pt-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => goIndex(safeIndex - 1)}
                className="min-h-[46px] px-4 py-2 text-sm font-semibold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{locale === 'fr' ? 'Retour' : 'Back'}</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => goIndex(safeIndex + 1)}
                className="min-h-[48px] px-6 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl inline-flex items-center gap-2 transition-colors"
              >
                <span>{locale === 'fr' ? 'Dernière étape' : 'Final step'}</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>
        )}

        {!completed && currentStepId === 'profile' && (
          <motion.div
            key="onboard-profile"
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
                  ? 'Finalisez votre profil étudiant'
                  : 'Finish your student profile'}
              </h1>
              <p className="text-sm text-ink-soft mt-1">
                {locale === 'fr'
                  ? 'Ajoutez une courte présentation ou une photo facultative pour rassurer vos covoitureurs.'
                  : 'Add a short note or optional photo so classmates recognize you at pickup.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5 p-5 rounded-2xl bg-bg border border-border">
              <div className="w-18 h-18 rounded-full bg-brand text-brand-fg font-display text-2xl font-bold flex items-center justify-center overflow-hidden shrink-0">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={firstName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (firstName || 'RM').slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="space-y-2 text-center sm:text-left">
                <p className="text-sm font-semibold text-ink">
                  {locale === 'fr'
                    ? 'Photo de profil (facultative)'
                    : 'Profile photo (optional)'}
                </p>
                <label className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-border bg-surface hover:border-brand text-xs font-semibold text-ink cursor-pointer transition-colors">
                  <Camera className="w-4 h-4 text-brand" />
                  <span>
                    {avatarUrl
                      ? locale === 'fr'
                        ? 'Changer la photo'
                        : 'Change photo'
                      : locale === 'fr'
                        ? 'Importer une photo'
                        : 'Upload photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label
                  htmlFor="onboard-firstname"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  {t.auth.firstNameLabel}
                </label>
                <input
                  id="onboard-firstname"
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="onboard-bio"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  {locale === 'fr'
                    ? 'Courte présentation (facultative)'
                    : 'Short bio (optional)'}
                </label>
                <textarea
                  id="onboard-bio"
                  rows={3}
                  maxLength={220}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={
                    locale === 'fr'
                      ? 'Ex. Étudiant(e) en génie, trajets réguliers Rive-Sud ↔ campus en semaine.'
                      : 'e.g. Engineering student commuting weekday mornings from South Shore.'
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-border bg-bg text-ink focus:border-brand focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => goIndex(safeIndex - 1)}
                className="min-h-[46px] px-4 py-2 text-sm font-semibold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{locale === 'fr' ? 'Retour' : 'Back'}</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setCompleted(true)}
                className="min-h-[48px] px-6 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-xl inline-flex items-center gap-2 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {locale === 'fr'
                    ? 'Terminer ma configuration'
                    : 'Complete setup'}
                </span>
              </motion.button>
            </div>
          </motion.div>
        )}

        {completed && (
          <motion.div
            key="onboard-complete"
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
                {locale === 'fr'
                  ? `Tout est prêt, ${firstName} !`
                  : `You’re all set, ${firstName}!`}
              </h1>
              <p className="text-sm sm:text-base text-ink-soft leading-relaxed">
                {locale === 'fr'
                  ? `Votre profil est relié à ${selectedSchoolName}. Que souhaitez-vous faire en premier ?`
                  : `Your profile is linked to ${selectedSchoolName}. Where would you like to start?`}
              </p>
            </div>

            <div className="max-w-md mx-auto p-4 rounded-2xl bg-bg border border-border text-xs space-y-2 text-left">
              <p className="flex items-center justify-between">
                <span className="text-ink-soft">
                  {locale === 'fr' ? 'Établissement' : 'Campus'}
                </span>
                <span className="font-semibold text-ink truncate max-w-[220px]">
                  {selectedSchoolName}
                </span>
              </p>
              <p className="flex items-center justify-between">
                <span className="text-ink-soft">
                  {locale === 'fr' ? 'Rôle' : 'Role'}
                </span>
                <span className="font-semibold text-brand">
                  {commuteRole === 'driver'
                    ? locale === 'fr'
                      ? 'Conducteur'
                      : 'Driver'
                    : commuteRole === 'passenger'
                      ? locale === 'fr'
                        ? 'Passager'
                        : 'Passenger'
                      : locale === 'fr'
                        ? 'Conducteur & Passager'
                        : 'Driver & Passenger'}
                </span>
              </p>
              {commuteRole !== 'passenger' && vehicleModel && (
                <p className="flex items-center justify-between">
                  <span className="text-ink-soft">
                    {locale === 'fr' ? 'Véhicule' : 'Vehicle'}
                  </span>
                  <span className="font-semibold text-ink">
                    {vehicleModel}
                    {vehicleColor ? ` · ${vehicleColor}` : ''}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <motion.button
                type="button"
                disabled={saving}
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => void handleFinish('offers')}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Compass className="w-4 h-4" />
                <span>
                  {locale === 'fr'
                    ? 'Explorer les offres'
                    : 'Browse campus rides'}
                </span>
              </motion.button>

              <motion.button
                type="button"
                disabled={saving}
                whileTap={{ scale: 0.98 }}
                onClick={() => void handleFinish('planner')}
                className="min-h-[48px] px-5 py-2.5 rounded-xl border border-border bg-surface hover:border-brand text-ink text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <MapIcon className="w-4 h-4 text-brand" />
                <span>
                  {locale === 'fr' ? 'Ouvrir la carte' : 'Open interactive map'}
                </span>
              </motion.button>

              {commuteRole !== 'passenger' && (
                <motion.button
                  type="button"
                  disabled={saving}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => void handleFinish('publish')}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl border border-highlight/40 bg-highlight/10 hover:bg-highlight/15 text-ink text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <PlusCircle className="w-4 h-4 text-highlight" />
                  <span>
                    {locale === 'fr'
                      ? 'Publier mon premier trajet'
                      : 'Post my first ride'}
                  </span>
                </motion.button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
