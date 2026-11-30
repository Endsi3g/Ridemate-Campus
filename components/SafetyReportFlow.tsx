'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  DollarSign,
  Flag,
  Info,
  ShieldAlert,
  ShieldCheck,
  UserX,
} from 'lucide-react';
import type {
  Locale,
  ReportReason,
  ReportTargetType,
} from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';
import {
  EDITORIAL_EASE,
  STEP_SLIDE_VARIANTS,
  formatSafetyCaseReference,
} from '../lib/motion-presets';

const REASON_CARDS: Array<{
  id: ReportReason;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'unsafe_behavior', icon: ShieldAlert },
  { id: 'commercial_profit', icon: DollarSign },
  { id: 'spam_or_fake', icon: AlertTriangle },
  { id: 'harassment', icon: UserX },
  { id: 'inaccurate_info', icon: Info },
  { id: 'other', icon: Flag },
];

export function SafetyReportFlow({
  targetType,
  targetId,
  targetAuthorId,
  targetAuthorName,
  locale,
  t,
  onBack,
  onSubmitReport,
  onBlockUser,
}: {
  targetType: ReportTargetType;
  targetId: number;
  targetAuthorId?: number | null;
  targetAuthorName?: string | null;
  locale: Locale;
  t: Translations;
  onBack: () => void;
  onSubmitReport: (payload: {
    targetType: ReportTargetType;
    targetId: number;
    reason: ReportReason;
    details: string;
  }) => Promise<void>;
  onBlockUser?: (userId: number, firstName: string) => Promise<void>;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState(1);
  const [reason, setReason] = useState<ReportReason>('unsafe_behavior');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caseRef, setCaseRef] = useState<string>('');

  const goStep = (next: 1 | 2 | 3) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitReport({ targetType, targetId, reason, details });
      if (alsoBlock && targetAuthorId && targetAuthorName && onBlockUser) {
        await onBlockUser(targetAuthorId, targetAuthorName);
      }
      setCaseRef(formatSafetyCaseReference(targetType, targetId));
      goStep(3);
    } catch {
      setError(t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  const progressPercent = step === 1 ? 33 : step === 2 ? 70 : 100;

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        {step < 3 ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.report.cancelButton}</span>
          </motion.button>
        ) : (
          <div />
        )}
        <span className="font-mono text-xs text-ink-soft tabular-nums">
          {locale === 'fr' ? `Sécurité · Étape ${step} / 3` : `Safety · Step ${step} / 3`}
        </span>
      </div>

      {/* Animated Progress Track */}
      <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
        <motion.div
          className="h-full bg-brand rounded-full"
          initial={false}
          animate={{ width: `${progressPercent}%` }}
          transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
        />
      </div>

      <AnimatePresence mode="wait" custom={direction}>
        {step === 1 && (
          <motion.div
            key="report-step-1"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6 shadow-xs"
          >
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-danger">
                <Flag className="w-4 h-4" />
                <span>
                  {locale === 'fr'
                    ? 'Centre de signalement & sécurité'
                    : 'Safety & Moderation Center'}
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {targetType === 'offer'
                  ? t.report.titleOffer
                  : t.report.titleMessage}
              </h1>
              <p className="text-sm text-ink-soft max-w-[65ch]">
                {t.report.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {REASON_CARDS.map((card) => {
                const Icon = card.icon;
                const active = reason === card.id;
                return (
                  <motion.button
                    key={card.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => setReason(card.id)}
                    className={`text-left p-4 rounded-2xl border transition-all flex items-start gap-3 ${
                      active
                        ? 'border-brand bg-brand/5 ring-1 ring-brand'
                        : 'border-border bg-bg hover:border-brand/50'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        active ? 'text-brand' : 'text-ink-soft'
                      }`}
                    />
                    <span className="text-sm font-semibold text-ink">
                      {t.report.reasons[card.id]}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => goStep(2)}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <span>
                  {locale === 'fr' ? 'Ajouter des précisions' : 'Add details'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.form
            key="report-step-2"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            onSubmit={handleSubmit}
            className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6 shadow-xs"
          >
            <div>
              <p className="text-xs font-semibold text-brand">
                {t.report.reasons[reason]}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink mt-1">
                {locale === 'fr'
                  ? 'Précisions et mesures de protection'
                  : 'Context & immediate protection'}
              </h1>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="safety-report-details"
                className="block text-sm font-semibold text-ink"
              >
                {t.report.detailsLabel}
              </label>
              <textarea
                id="safety-report-details"
                rows={4}
                maxLength={500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={t.report.detailsPlaceholder}
                className="w-full px-4 py-3 text-sm rounded-xl border border-border bg-bg text-ink placeholder:text-ink-soft/60 focus:border-brand focus:outline-none"
              />
              <p className="text-xs font-mono text-ink-soft text-right tabular-nums">
                {details.length} / 500
              </p>
            </div>

            {targetAuthorId && targetAuthorName && onBlockUser && (
              <label className="flex items-start gap-3.5 p-4 rounded-2xl border border-border bg-bg cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(e) => setAlsoBlock(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[var(--danger)]"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-ink inline-flex items-center gap-1.5">
                    <Ban className="w-4 h-4 text-danger" />
                    <span>
                      {locale === 'fr'
                        ? `Bloquer immédiatement ${targetAuthorName}`
                        : `Immediately block ${targetAuthorName}`}
                    </span>
                  </p>
                  <p className="text-xs text-ink-soft leading-relaxed">
                    {locale === 'fr'
                      ? 'Ses offres et messages seront instantanément masqués de votre compte.'
                      : 'Their offers and messages will immediately be hidden from your account.'}
                  </p>
                </div>
              </label>
            )}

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
                onClick={() => goStep(1)}
                className="min-h-[46px] px-4 py-2 rounded-xl text-sm font-semibold text-ink-soft hover:text-ink hover:bg-surface-muted inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{locale === 'fr' ? 'Retour' : 'Back'}</span>
              </motion.button>

              <motion.button
                type="submit"
                disabled={submitting}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-danger hover:opacity-95 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-opacity"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {submitting ? t.common.loading : t.report.submitButton}
                </span>
              </motion.button>
            </div>
          </motion.form>
        )}

        {step === 3 && (
          <motion.div
            key="report-step-3"
            custom={direction}
            variants={STEP_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="rounded-3xl border border-border bg-surface p-8 sm:p-10 text-center space-y-6 shadow-xs"
          >
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 22 }}
              className="w-16 h-16 mx-auto rounded-2xl bg-success/12 text-success flex items-center justify-center"
            >
              <CheckCircle2 className="w-9 h-9" />
            </motion.div>

            <div className="space-y-2 max-w-lg mx-auto">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                {locale === 'fr'
                  ? 'Signalement enregistré par l’équipe sécurité'
                  : 'Report received by campus moderation'}
              </h1>
              <p className="text-sm text-ink-soft leading-relaxed">
                {locale === 'fr'
                  ? 'Notre équipe humaine examine chaque dossier en moins de 24 h. Merci d’aider à garder la communauté campus fiable et respectueuse.'
                  : 'Our human moderation team reviews every report within 24 hours. Thank you for helping keep campus carpooling safe.'}
              </p>
            </div>

            <div className="max-w-sm mx-auto p-4 rounded-2xl bg-bg border border-border text-xs space-y-2">
              <p className="flex items-center justify-between">
                <span className="text-ink-soft">
                  {locale === 'fr' ? 'Numéro de dossier' : 'Case reference'}
                </span>
                <span className="font-mono font-bold text-brand tabular-nums">
                  {caseRef}
                </span>
              </p>
              <p className="flex items-center justify-between">
                <span className="text-ink-soft">
                  {locale === 'fr' ? 'Motif' : 'Reason'}
                </span>
                <span className="font-medium text-ink">
                  {t.report.reasons[reason]}
                </span>
              </p>
              {alsoBlock && targetAuthorName && (
                <p className="flex items-center justify-between text-success font-semibold">
                  <span>
                    {locale === 'fr' ? 'Protection active' : 'Protection active'}
                  </span>
                  <span>
                    {targetAuthorName} {locale === 'fr' ? 'bloqué' : 'blocked'}
                  </span>
                </p>
              )}
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.98 }}
              onClick={onBack}
              className="min-h-[48px] px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold transition-colors"
            >
              {locale === 'fr' ? 'Retourner à RideMate' : 'Return to RideMate'}
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
