'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Car,
  CheckCircle2,
  GraduationCap,
  Mail,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { Locale } from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';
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

export function OnboardingModal({
  open,
  initialMode,
  locale,
  t,
  schools,
  authLoading,
  authError,
  onClose,
  onGoogleSignIn,
  onAppleSignIn,
  onSchoolAuthSuccess,
  onPilotSignIn,
  onSchoolAdded,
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
  onSchoolAdded: (school: SchoolItem) => void;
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
  const [otherSchoolMode, setOtherSchoolMode] = useState(false);

  // Custom school / training center Google verification state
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
      setRegisteredSchoolBanner(null);
      setOtherSchoolMode(false);
    }
  }

  if (!open) return null;

  const selectedSchoolObj =
    schools.find((s) => s.id === selectedSchoolId) ?? schools[0] ?? null;

  const handleSearchSchoolOnGoogle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (schoolQuery.trim().length < 3) {
      setSchoolSearchError(
        locale === 'fr'
          ? 'Entrez au moins 3 caractères (ex. Cégep Ahuntsic, CFP Montréal, École de technologie).'
          : 'Enter at least 3 characters (e.g. Dawson College, CFP Montreal, Trade School).'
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
      if (res.status === 429) {
        setSchoolSearchError(
          locale === 'fr'
            ? 'Quota Google Maps atteint temporairement. Vous pouvez enregistrer votre établissement manuellement ci-dessous.'
            : 'Google Maps quota temporarily reached. You can still register your school below.'
        );
        setSchoolCandidates([]);
      } else {
        setSchoolCandidates(
          Array.isArray(data.candidates) ? data.candidates : []
        );
      }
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
          ? `« ${added.name} » a été confirmé et ajouté à la base RideMate ! Les prochains étudiants de cet établissement le trouveront automatiquement.`
          : `“${added.name}” has been confirmed and added to RideMate! Future students from this campus will find it automatically.`
      );
    } catch {
      setSchoolSearchError(t.common.errorGeneric);
    } finally {
      setRegisteringSchool(false);
    }
  };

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
                    ? 'Sélectionnez votre université, cégep ou ajoutez votre centre de formation vérifié sur Google.'
                    : 'Select your university, college, or register your training center verified via Google.'}
                </p>
              </div>

              {registeredSchoolBanner && (
                <div
                  role="status"
                  className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{registeredSchoolBanner}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="onboarding-school-select"
                  className="block text-xs font-semibold text-stone-700 mb-1.5"
                >
                  {t.auth.schoolLabel}
                </label>
                <select
                  id="onboarding-school-select"
                  value={otherSchoolMode ? 'other' : String(selectedSchoolId)}
                  onChange={(e) => {
                    if (e.target.value === 'other') {
                      setOtherSchoolMode(true);
                    } else {
                      setOtherSchoolMode(false);
                      setSelectedSchoolId(Number(e.target.value));
                    }
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-stone-300 bg-white text-stone-900"
                >
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.verifiedByGoogle ? ' ✓' : ''}
                    </option>
                  ))}
                  <option value="other">
                    {locale === 'fr'
                      ? '➕ Autre école / Centre de formation (vérifier sur Google)'
                      : '➕ Other school / Training center (verify via Google)'}
                  </option>
                </select>
              </div>

              {!otherSchoolMode && (
                <button
                  type="button"
                  onClick={() => setOtherSchoolMode(true)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs font-semibold text-[#C2410C] bg-[#C2410C]/5 hover:bg-[#C2410C]/10 border border-[#C2410C]/25 rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Building2 className="w-4 h-4" />
                  <span>
                    {locale === 'fr'
                      ? 'Votre école ou centre de formation à Montréal n’est pas dans la liste ? Ajoutez-le'
                      : 'School or training center not listed? Verify & add it'}
                  </span>
                </button>
              )}

              {/* Custom School / Training Center Google Verification Panel */}
              {otherSchoolMode && (
                <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-stone-900">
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
                      className="text-xs text-stone-500 hover:text-stone-900 underline"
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
                        className="sm:col-span-2 min-h-[42px] px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white text-stone-900"
                      />
                      <input
                        type="text"
                        value={schoolCity}
                        onChange={(e) => setSchoolCity(e.target.value)}
                        placeholder="Montréal, QC"
                        className="min-h-[42px] px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white text-stone-900"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={searchingSchool}
                      className="w-full min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-2 transition-colors"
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
                    </button>
                  </form>

                  {schoolSearchError && (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {schoolSearchError}
                    </p>
                  )}

                  {schoolSearchDone && schoolCandidates.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-emerald-800">
                        {locale === 'fr'
                          ? 'Établissements confirmés sur Google — cliquez pour enregistrer dans la base :'
                          : 'Confirmed on Google — click to register into RideMate:'}
                      </p>
                      <ul className="space-y-2">
                        {schoolCandidates.map((cand) => (
                          <li
                            key={cand.placeId}
                            className="p-3 rounded-lg bg-white border border-stone-200 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-stone-900 truncate flex items-center gap-1.5">
                                <GraduationCap className="w-3.5 h-3.5 text-[#C2410C] shrink-0" />
                                <span className="truncate">{cand.name}</span>
                              </p>
                              <p className="text-[11px] text-stone-500 truncate mt-0.5 flex items-center gap-1">
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span className="truncate">
                                  {cand.formattedAddress}
                                </span>
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={registeringSchool}
                              onClick={() =>
                                void handleRegisterCustomSchool(cand)
                              }
                              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg shrink-0"
                            >
                              {locale === 'fr' ? 'Ajouter' : 'Add'}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {schoolSearchDone && schoolCandidates.length === 0 && (
                    <div className="p-3 rounded-lg bg-white border border-stone-200 space-y-2">
                      <p className="text-xs text-stone-700">
                        {locale === 'fr'
                          ? `Aucun résultat Google Places automatique pour « ${schoolQuery} ». Vous pouvez tout de même enregistrer votre centre de formation pour votre cohorte :`
                          : `No automatic Google Places match for “${schoolQuery}”. You can still register your training center for your cohort:`}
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
                        className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg"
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
                      ? `Établissement sélectionné : ${selectedSchoolObj.name}. Connectez-vous avec Google, Apple ou n’importe quel courriel.`
                      : `Selected school: ${selectedSchoolObj.name}. Continue with Google, Apple, or any email address.`
                    : locale === 'fr'
                      ? 'Ouvert à tous les étudiants : connectez-vous avec Google, Apple, votre courriel ou testez le compte pilote.'
                      : 'Open to every student: sign in with Google, Apple, any email address, or try the Pilot Student Account.'}
                </p>
              </div>

              {/* OAuth Social Buttons with Official Brand SVGs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void onGoogleSignIn(authMeta)}
                  className="min-h-[46px] px-4 py-2.5 text-sm font-semibold text-stone-900 bg-white border border-stone-300 hover:border-stone-500 hover:bg-stone-50 rounded-xl flex items-center justify-center gap-2.5 transition-colors"
                >
                  <GoogleLogo className="w-4 h-4 shrink-0" />
                  <span>
                    {locale === 'fr' ? 'Continuer avec Google' : 'Continue with Google'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void onAppleSignIn(authMeta)}
                  className="min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-stone-950 hover:bg-stone-800 rounded-xl flex items-center justify-center gap-2.5 transition-colors"
                >
                  <AppleLogo className="w-4 h-4 shrink-0" />
                  <span>
                    {locale === 'fr' ? 'Continuer avec Apple' : 'Continue with Apple'}
                  </span>
                </button>
              </div>

              <div className="relative flex items-center justify-center py-0.5">
                <span className="w-full border-t border-stone-200" />
                <span className="bg-white px-3 text-xs text-stone-500 whitespace-nowrap">
                  {locale === 'fr'
                    ? 'ou avec votre courriel (scolaire ou personnel)'
                    : 'or with your email (school or personal)'}
                </span>
                <span className="w-full border-t border-stone-200" />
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
                      <select
                        id="modal-signin-school"
                        value={selectedSchoolId}
                        onChange={(e) =>
                          setSelectedSchoolId(Number(e.target.value))
                        }
                        className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white text-stone-900"
                      >
                        {schools.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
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
