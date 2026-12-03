'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Car,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  localizeSchoolName,
  type Locale,
} from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';
import type { SchoolItem, UserProfile } from './types';
import { SchoolCategoryPicker } from './SchoolCategoryPicker';

export function OnboardingModal({
  open,
  initialMode,
  locale,
  t,
  schools,
  authLoading,
  authError,
  onClose,
  onGoogleSignIn: _onGoogleSignIn,
  onAppleSignIn: _onAppleSignIn,
  onSchoolAuthSuccess,
  onPilotSignIn,
  onSchoolAdded: _onSchoolAdded,
}: {
  open: boolean;
  initialMode: 'signin' | 'signup';
  locale: Locale;
  t: Translations;
  schools: SchoolItem[];
  authLoading: boolean;
  authError: string | null;
  onClose: () => void;
  onGoogleSignIn: (meta?: {
    commuteRole: 'driver' | 'passenger' | 'both';
    schoolId: number | null;
    nurturingOptIn: boolean;
  }) => Promise<void>;
  onAppleSignIn: (meta?: {
    commuteRole: 'driver' | 'passenger' | 'both';
    schoolId: number | null;
    nurturingOptIn: boolean;
  }) => Promise<void>;
  onSchoolAuthSuccess: (token: string, user: UserProfile) => void;
  onPilotSignIn: () => Promise<void>;
  onSchoolAdded?: (school: SchoolItem) => void;
}) {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [prevOpenMode, setPrevOpenMode] = useState(`${open}:${initialMode}`);

  // Signup 3-step nurturing state
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [commuteRole, setCommuteRole] = useState<
    'driver' | 'passenger' | 'both'
  >('both');
  const [nurturingOptIn, setNurturingOptIn] = useState(true);
  const [selectedSchoolId, setSelectedSchoolId] = useState<number>(
    schools[0]?.id ?? 1
  );

  // Email 6-digit verification state
  const [emailStep, setEmailStep] = useState<'request' | 'verify'>('request');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [code, setCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const key = `${open}:${initialMode}`;
  if (key !== prevOpenMode) {
    setPrevOpenMode(key);
    if (open) {
      setMode(initialMode);
      setStep(initialMode === 'signup' ? 1 : 3);
      setEmailStep('request');
      setLocalError(null);
      setPreviewCode(null);
    }
  }

  if (!open) return null;

  const selectedSchoolObj =
    schools.find((s) => s.id === selectedSchoolId) ?? schools[0] ?? null;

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
          commuteRole,
          nurturingOptIn,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLocalError(
          data.error === 'cssda_email_required'
            ? locale === 'fr'
              ? 'Seules les adresses courriel de la CSSDA (@ele.cssda.ca, @ele.gouv.qc.ca) sont acceptées.'
              : 'Only CSSDA email addresses (@ele.cssda.ca, @ele.gouv.qc.ca) are accepted.'
            : locale === 'fr'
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
          commuteRole,
          nurturingOptIn,
          schoolId: selectedSchoolId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLocalError(t.auth.invalidCodeError);
        return;
      }
      onSchoolAuthSuccess(data.token, data.user);
      onClose();
    } catch {
      setLocalError(t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  const authMeta = {
    commuteRole,
    schoolId: selectedSchoolId,
    nurturingOptIn,
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-stone-200 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden my-auto">
        {/* Top Bar with Mode Switcher */}
        <div className="px-6 py-4 border-b border-stone-200 bg-[#FAFAF9] flex items-center justify-between gap-4">
          <div className="inline-flex p-1 bg-stone-200/80 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setStep(3);
                setLocalError(null);
              }}
              className={`min-h-[36px] px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'signin'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {t.nav.signIn}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setStep(1);
                setLocalError(null);
              }}
              className={`min-h-[36px] px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'signup'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {locale === 'fr' ? 'S’inscrire (Guidé)' : 'Sign up (Guided)'}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Signup Stepper Progress */}
        {mode === 'signup' && (
          <div className="px-6 py-3 bg-stone-50 border-b border-stone-200 flex items-center justify-between text-xs">
            {[
              {
                num: 1 as const,
                label: locale === 'fr' ? '1. Votre profil' : '1. Your role',
              },
              {
                num: 2 as const,
                label: locale === 'fr' ? '2. Votre école' : '2. Your school',
              },
              {
                num: 3 as const,
                label: locale === 'fr' ? '3. Accès compte' : '3. Account',
              },
            ].map((item) => (
              <button
                key={item.num}
                type="button"
                onClick={() => setStep(item.num)}
                className={`font-semibold transition-colors ${
                  step === item.num
                    ? 'text-[#C2410C]'
                    : step > item.num
                      ? 'text-emerald-700'
                      : 'text-stone-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div className="p-6 sm:p-7 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* SIGNUP STEP 1: Nurturing Welcome & Commute Role */}
          {mode === 'signup' && step === 1 && (
            <div className="space-y-5">
              <div>
                <h2
                  id="onboarding-modal-title"
                  className="text-xl font-bold text-stone-900"
                >
                  {locale === 'fr'
                    ? 'Bienvenue sur RideMate Campus'
                    : 'Welcome to RideMate Campus'}
                </h2>
                <p className="text-sm text-stone-600 mt-1">
                  {locale === 'fr'
                    ? 'Personnalisons votre expérience et vos alertes de covoiturage avant de créer votre compte.'
                    : 'Let’s personalize your campus commute experience and alerts before creating your account.'}
                </p>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-stone-700">
                  {locale === 'fr'
                    ? 'Comment prévoyez-vous utiliser RideMate ?'
                    : 'How do you plan to use RideMate?'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: 'passenger',
                        icon: Users,
                        title: locale === 'fr' ? 'Passager' : 'Passenger',
                        desc:
                          locale === 'fr'
                            ? 'Je cherche des trajets vers mon campus'
                            : 'Looking for rides to campus',
                      },
                      {
                        id: 'driver',
                        icon: Car,
                        title: locale === 'fr' ? 'Conducteur' : 'Driver',
                        desc:
                          locale === 'fr'
                            ? 'J’ai des places libres à partager'
                            : 'Sharing empty seats in my car',
                      },
                      {
                        id: 'both',
                        icon: Sparkles,
                        title: locale === 'fr' ? 'Les deux' : 'Both',
                        desc:
                          locale === 'fr'
                            ? 'Conducteur ou passager selon les jours'
                            : 'Flexible depending on my week',
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = commuteRole === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCommuteRole(opt.id)}
                        className={`text-left p-3.5 rounded-xl border transition-all ${
                          active
                            ? 'border-[#C2410C] bg-[#C2410C]/5 ring-1 ring-[#C2410C]'
                            : 'border-stone-200 hover:border-stone-300 bg-white'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 mb-2 ${
                            active ? 'text-[#C2410C]' : 'text-stone-500'
                          }`}
                        />
                        <p className="text-sm font-semibold text-stone-900">
                          {opt.title}
                        </p>
                        <p className="text-[11px] text-stone-600 mt-0.5 leading-snug">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Nurturing Sequence Preview Opt-in */}
              <label className="flex items-start gap-3 p-4 rounded-xl bg-stone-50 border border-stone-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={nurturingOptIn}
                  onChange={(e) => setNurturingOptIn(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#C2410C]"
                />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-stone-900">
                    {locale === 'fr'
                      ? 'Recevoir la séquence de bienvenue étudiante (4 courriels utiles, 0 spam)'
                      : 'Receive the 4-part student welcome & commute guide (zero spam)'}
                  </p>
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    {locale === 'fr'
                      ? 'Jour 0 : Guide sécurité · Jour +2 : Corridors actifs de votre école · Jour +5 : Points de rencontre publics · Jour +10 : Raccourcis app mobile.'
                      : 'Day 0: Safety checklist · Day +2: Active campus routes · Day +5: Safe public meeting spots · Day +10: Mobile app shortcuts.'}
                  </p>
                </div>
              </label>

              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-full min-h-[46px] px-5 py-2.5 text-sm font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {locale === 'fr'
                    ? 'Choisir mon établissement'
                    : 'Choose my school'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* SIGNUP STEP 2: School Picker + "Autre établissement" Google Places Verification */}
          {mode === 'signup' && step === 2 && (
            <div className="space-y-4">
              <div>
                <h2
                  id="onboarding-modal-title"
                  className="text-xl font-bold text-stone-900"
                >
                  {locale === 'fr'
                    ? 'Où étudiez-vous ?'
                    : 'Where do you study?'}
                </h2>
                <p className="text-sm text-stone-600 mt-1">
                  {locale === 'fr'
                    ? 'Sélectionnez votre école secondaire, CFP ou CEA de la CSSDA par catégorie.'
                    : 'Select your CSSDA high school, vocational center (CFP), or adult education center (CEA) by category.'}
                </p>
              </div>

              <div>
                <label
                  htmlFor="onboarding-school-select"
                  className="block text-xs font-semibold text-stone-700 mb-1.5"
                >
                  {t.auth.schoolLabel}
                </label>
                <SchoolCategoryPicker
                  id="onboarding-school-select"
                  schools={schools}
                  selectedSchoolId={selectedSchoolId}
                  locale={locale}
                  variant="stone"
                  onSelectSchool={(id) => setSelectedSchoolId(id)}
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 rounded-xl inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{locale === 'fr' ? 'Retour' : 'Back'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="flex-1 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>
                    {locale === 'fr'
                      ? 'Continuer vers la création du compte'
                      : 'Continue to create account'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3 (or SIGNIN): Google, Apple, Any Email (6-digit code), & Working Pilot Account */}
          {(mode === 'signin' || step === 3) && (
            <div className="space-y-4">
              <div>
                <h2
                  id="onboarding-modal-title"
                  className="text-xl font-bold text-stone-900"
                >
                  {mode === 'signup'
                    ? locale === 'fr'
                      ? 'Finalisez votre inscription étudiante'
                      : 'Complete your student signup'
                    : t.auth.title}
                </h2>
                <p className="text-xs sm:text-sm text-stone-600 mt-1">
                  {mode === 'signup' && selectedSchoolObj
                    ? locale === 'fr'
                      ? `Établissement sélectionné : ${selectedSchoolObj.name}. Confirmez avec votre courriel CSSDA (@ele.cssda.ca ou @ele.gouv.qc.ca).`
                      : `Selected school: ${localizeSchoolName(selectedSchoolObj.name, locale)}. Confirm with your CSSDA email (@ele.cssda.ca or @ele.gouv.qc.ca).`
                    : locale === 'fr'
                      ? 'Accès réservé CSSDA : connectez-vous avec votre courriel (@ele.cssda.ca, @ele.gouv.qc.ca) ou testez le compte pilote.'
                      : 'CSSDA access only: sign in with your CSSDA email (@ele.cssda.ca, @ele.gouv.qc.ca) or try the Pilot Student Account.'}
                </p>
              </div>

              {emailStep === 'request' ? (
                <form onSubmit={handleRequestCode} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="modal-email"
                        className="block text-xs font-medium text-stone-700 mb-1"
                      >
                        {locale === 'fr' ? 'Adresse courriel' : 'Email address'}
                      </label>
                      <input
                        id="modal-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t.auth.emailPlaceholder}
                        className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white text-stone-900"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="modal-firstname"
                        className="block text-xs font-medium text-stone-700 mb-1"
                      >
                        {t.auth.firstNameLabel}
                      </label>
                      <input
                        id="modal-firstname"
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder={t.auth.firstNamePlaceholder}
                        className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white text-stone-900"
                      />
                    </div>
                  </div>

                  {mode === 'signin' && (
                    <div>
                      <label
                        htmlFor="modal-signin-school"
                        className="block text-xs font-medium text-stone-700 mb-1"
                      >
                        {t.auth.schoolLabel}
                      </label>
                      <SchoolCategoryPicker
                        id="modal-signin-school"
                        schools={schools}
                        selectedSchoolId={selectedSchoolId}
                        locale={locale}
                        variant="stone"
                        collapsible
                        onSelectSchool={(id) => setSelectedSchoolId(id)}
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                    <span>
                      {submitting ? t.common.loading : t.auth.sendCodeButton}
                    </span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyCode} className="space-y-3">
                  {previewCode && (
                    <div
                      role="status"
                      className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center justify-between gap-2"
                    >
                      <span>{t.auth.previewCodeNotice}</span>
                      <button
                        type="button"
                        onClick={() => setCode(previewCode)}
                        className="font-mono font-bold text-sm px-2.5 py-1 rounded-md bg-white border border-amber-300 hover:bg-amber-100"
                      >
                        {previewCode}
                      </button>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="modal-code"
                      className="block text-xs font-medium text-stone-700 mb-1"
                    >
                      {t.auth.codeLabel}
                    </label>
                    <input
                      id="modal-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={code}
                      onChange={(e) =>
                        setCode(e.target.value.replace(/\D/g, ''))
                      }
                      placeholder={t.auth.codePlaceholder}
                      className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono tracking-widest rounded-lg border border-stone-300 bg-white text-stone-900"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEmailStep('request')}
                      className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100 rounded-lg"
                    >
                      {t.auth.backButton}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || code.length < 6}
                      className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg"
                    >
                      {submitting ? t.common.loading : t.auth.verifyButton}
                    </button>
                  </div>
                </form>
              )}

              {(localError || authError) && (
                <p
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800"
                >
                  {localError || authError}
                </p>
              )}

              {/* Instant Working Pilot Student Account */}
              <div className="pt-3 border-t border-stone-200 space-y-2">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={async () => {
                    await onPilotSignIn();
                    onClose();
                  }}
                  className="w-full min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 text-[#C2410C]" />
                  <span>{t.auth.pilotQuickLabel}</span>
                </button>
                <p className="text-[11px] text-stone-500 text-center">
                  {locale === 'fr'
                    ? 'Les courriels d’établissements (.ca, .qc.ca, .net) reçoivent automatiquement le badge vérifié.'
                    : 'Institutional emails automatically receive the verified campus badge.'}
                </p>
              </div>

              {mode === 'signup' && (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs font-medium text-stone-500 hover:text-stone-900 inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>
                    {locale === 'fr'
                      ? 'Modifier mon établissement'
                      : 'Change my school'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
