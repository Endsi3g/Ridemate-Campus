'use client';

import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import type { ReportReason, ReportTargetType } from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';

const REPORT_REASONS: ReportReason[] = [
  'unsafe_behavior',
  'commercial_profit',
  'spam_or_fake',
  'harassment',
  'inaccurate_info',
  'other',
];

export function ReportModal({
  open,
  targetType,
  targetId,
  t,
  onClose,
  onSubmit,
}: {
  open: boolean;
  targetType: ReportTargetType;
  targetId: number;
  t: Translations;
  onClose: () => void;
  onSubmit: (payload: {
    targetType: ReportTargetType;
    targetId: number;
    reason: ReportReason;
    details: string;
  }) => Promise<void>;
}) {
  const [reason, setReason] = useState<ReportReason>('unsafe_behavior');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({ targetType, targetId, reason, details });
      setDetails('');
      onClose();
    } catch {
      setError(t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="bg-white border border-stone-200 rounded-xl w-full max-w-lg p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Flag className="w-5 h-5 text-[#C2410C] shrink-0" />
            <h2
              id="report-modal-title"
              className="text-lg font-semibold text-stone-900"
            >
              {targetType === 'offer'
                ? t.report.titleOffer
                : t.report.titleMessage}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-2 text-sm text-stone-600">{t.report.subtitle}</p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="report-reason"
              className="block text-sm font-medium text-stone-800 mb-1.5"
            >
              {t.report.reasonLabel}
            </label>
            <select
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value as ReportReason)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-lg border border-stone-300 bg-white text-stone-900"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {t.report.reasons[r]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="report-details"
              className="block text-sm font-medium text-stone-800 mb-1.5"
            >
              {t.report.detailsLabel}
            </label>
            <textarea
              id="report-details"
              rows={3}
              maxLength={500}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={t.report.detailsPlaceholder}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-stone-300 bg-white text-stone-900 placeholder:text-stone-400"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 rounded-lg transition-colors whitespace-nowrap"
            >
              {t.report.cancelButton}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {submitting ? t.common.loading : t.report.submitButton}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
