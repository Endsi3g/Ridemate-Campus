'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  PhoneCall,
} from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiClient, type ApiError } from '@/lib/api/client';
import type { ReportReason, ReportTargetType } from '@/lib/ridemate-rules';
import { cn } from '@/lib/utils';

const REASONS: ReportReason[] = [
  'unsafe_behavior',
  'commercial_profit',
  'spam_or_fake',
  'harassment',
  'inaccurate_info',
  'other',
];

export function SafetyReportFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useThemeLocale();
  const { currentUser, sessionReady, refreshAll } = useRideMateStore();
  const { pushToast } = useToast();
  const api = getApiClient();

  const targetType: ReportTargetType =
    searchParams.get('type') === 'message' ? 'message' : 'offer';
  const targetId = Number(searchParams.get('targetId') ?? '0') || 0;
  const authorId = Number(searchParams.get('authorId') ?? '0') || null;
  const authorName = searchParams.get('authorName') || null;
  const returnPath = searchParams.get('next') || '/trajets';

  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [caseRef, setCaseRef] = useState<string | null>(null);

  if (!sessionReady) {
    return (
      <div className="mx-auto max-w-[720px] space-y-6 px-4 py-12 sm:px-6">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-64 w-full" />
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
          onAction={() => router.push('/auth')}
        />
      </div>
    );
  }

  if (caseRef) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="rounded-[var(--radius-container)] border border-border bg-surface p-8"
        >
          <motion.div
            initial={{ scale: 0.65 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 24 }}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success"
          >
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </motion.div>
          <h1 className="mt-4 font-display text-3xl font-bold text-ink">
            {t.report.doneTitle}
          </h1>
          <p className="mt-2 font-mono text-sm text-ink">
            {t.report.doneCaseRef} :{' '}
            <strong className="text-brand">{caseRef}</strong>
          </p>
          <p className="mt-2 text-sm text-ink-soft">{t.report.doneNextHint}</p>
          <div className="mt-8">
            <Button
              variant="primary"
              size="touch"
              onClick={() => router.push(returnPath)}
            >
              {t.report.backToAppCta}
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  const isUrgent = reason === 'unsafe_behavior' || reason === 'harassment';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.createReport({
        targetType,
        targetId,
        reason,
        details,
      });

      // Separate block error handling so report is NEVER submitted twice!
      if (alsoBlock && authorId && authorId !== currentUser.id) {
        try {
          await api.blockUser(authorId);
        } catch {
          pushToast({
            message: t.errors.networkAction,
            variant: 'warning',
          });
        }
      }

      await refreshAll();
      setCaseRef(res.caseRef);
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(
        apiErr.isOffline ? t.errors.offlineAction : t.errors.networkAction
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[720px] px-4 py-10 sm:px-6">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-ink">
          {targetType === 'message'
            ? t.report.titleMessage
            : t.report.titleOffer}
        </h1>
        <p className="text-base text-ink-soft">{t.report.subtitle}</p>
      </header>

      <div className="mt-6 rounded-[var(--radius-control)] border border-border bg-surface-muted px-4 py-3 text-sm text-ink">
        <span className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
          {t.report.contextPreviewLabel} :{' '}
        </span>
        <span className="font-mono">
          {targetType.toUpperCase()} #{targetId}
        </span>
        {authorName && <span> · {authorName}</span>}
      </div>

      {errorMsg && (
        <div className="mt-6">
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={errorMsg}
          />
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-ink">
            {t.report.reasonLabel}
          </legend>
          <div role="radiogroup" className="space-y-2">
            {REASONS.map((r) => {
              const checked = reason === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => setReason(r)}
                  className={cn(
                    'flex min-h-[48px] w-full items-center gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-left text-sm transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.99]',
                    checked
                      ? 'border-brand bg-brand/10 font-medium text-ink'
                      : 'border-border bg-surface text-ink-soft hover:text-ink'
                  )}
                >
                  <AlertTriangle
                    className={cn(
                      'h-4 w-4 shrink-0',
                      checked ? 'text-brand' : 'text-ink-soft'
                    )}
                    aria-hidden="true"
                  />
                  <span>{t.report.reasons[r]}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <AnimatePresence initial={false}>
          {isUrgent && (
            <motion.div
              key="urgent-callout"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <div
                role="note"
                className="flex items-start gap-3 rounded-[var(--radius-container)] border border-danger/35 bg-danger/8 p-4 text-sm text-ink"
              >
                <PhoneCall
                  className="mt-0.5 h-5 w-5 shrink-0 text-danger"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">{t.report.emergencyTitle}</p>
                  <p className="mt-1 text-ink-soft">{t.report.emergencyBody}</p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <label
              htmlFor="report-details"
              className="block text-sm font-medium text-ink"
            >
              {t.report.detailsLabel}
            </label>
            <span className="font-mono text-xs tabular-nums text-ink-soft">
              {t.common.optionalTag} · {500 - details.length}
            </span>
          </div>
          <textarea
            id="report-details"
            rows={4}
            maxLength={500}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={t.report.detailsPlaceholder}
            className="w-full rounded-[var(--radius-control)] border border-border bg-surface p-3 text-sm text-ink"
          />
        </div>

        {authorId && authorName && authorId !== currentUser.id && (
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={alsoBlock}
              onChange={(e) => setAlsoBlock(e.target.checked)}
              className="h-4 w-4 accent-danger"
            />
            <span className="text-sm font-medium text-ink">
              {t.report.alsoBlockLabel(authorName)}
            </span>
          </label>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button
            type="submit"
            variant="destructive"
            size="touch"
            disabled={!reason}
            loading={submitting}
          >
            {t.report.submitButton}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.push(returnPath)}
          >
            {t.report.cancelButton}
          </Button>
        </div>
      </form>
    </div>
  );
}
