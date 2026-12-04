'use client';

import React, { useState } from 'react';
import { Calendar, Pause, Play, Repeat, Trash2 } from 'lucide-react';
import type { RideOffer, SeriesMutationScope } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { formatRideDate, formatRideTime24 } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function DriverSeriesGroupCard({
  seriesId,
  offers,
  onMutated,
}: {
  seriesId: string;
  offers: RideOffer[];
  onMutated: () => Promise<void> | void;
}) {
  const { t, locale } = useThemeLocale();
  const { pushToast } = useToast();
  const { track } = useAnalytics();
  const api = getApiClient();

  const sorted = [...offers].sort(
    (a, b) =>
      new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime()
  );
  const anchor = sorted[0];

  const [scope, setScope] = useState<SeriesMutationScope>('following');
  const [busyAction, setBusyAction] = useState<
    'pause' | 'resume' | 'cancel' | null
  >(null);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  if (!anchor) return null;

  const isAnyPaused = sorted.some((o) => Boolean(o.pausedAt));

  const runSeriesAction = async (action: 'pause' | 'resume' | 'cancel') => {
    setBusyAction(action);
    try {
      const res = await api.mutateOfferSeries({
        seriesId,
        scope,
        pivotOfferId: anchor.id,
        action,
      });
      track('driver_series_mutated', {
        seriesId,
        scope,
        action,
        notified: res.notifiedPassengersCount,
      });
      pushToast({
        message: t.driver.commandCenter.seriesUpdatedToast(
          res.notifiedPassengersCount
        ),
        variant: 'success',
      });
      setCancelConfirmOpen(false);
      await onMutated();
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <li className="space-y-4 rounded-[var(--radius-container)] border border-border bg-surface p-6 transition-[transform,border-color,box-shadow] duration-150 hover:border-brand/30 hover:shadow-[var(--shadow-elevated)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">
              <Repeat className="h-3 w-3" aria-hidden="true" />
              {t.driver.commandCenter.seriesHeading(sorted.length)}
            </Badge>
            {isAnyPaused && (
              <Badge variant="warning">
                {t.driver.commandCenter.pausedBadge}
              </Badge>
            )}
          </div>
          <h3 className="pt-1 font-sans text-lg font-semibold text-ink">
            {anchor.departure} → {anchor.destination}
          </h3>
        </div>
      </div>

      {/* Upcoming dates strip */}
      <div className="flex flex-wrap gap-2">
        {sorted.slice(0, 6).map((occ) => (
          <span
            key={occ.id}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1 font-mono text-xs tabular-nums',
              occ.pausedAt
                ? 'border-warning/40 bg-warning/10 text-ink-soft'
                : 'border-border bg-surface-muted text-ink'
            )}
          >
            <Calendar className="h-3 w-3 text-brand" aria-hidden="true" />
            {formatRideDate(occ.departureTime, locale)} ·{' '}
            {formatRideTime24(occ.departureTime, locale)}
          </span>
        ))}
      </div>

      {/* Scope selector + actions */}
      <div className="space-y-3 border-t border-border pt-4">
        <div className="space-y-2">
          <span className="block text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
            {t.driver.commandCenter.seriesScopeLabel}
          </span>
          <div className="flex flex-wrap gap-2">
            {(['single', 'following', 'all'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={scope === s}
                onClick={() => setScope(s)}
                className={cn(
                  'min-h-[44px] rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96]',
                  scope === s
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-border bg-surface text-ink-soft hover:text-ink'
                )}
              >
                {t.driver.commandCenter.seriesScopes[s]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isAnyPaused ? (
            <Tooltip content={t.driver.commandCenter.seriesPauseCta}>
              <Button
                variant="outline"
                size="compact"
                loading={busyAction === 'pause'}
                disabled={busyAction !== null}
                onClick={() => void runSeriesAction('pause')}
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                {t.driver.commandCenter.seriesPauseCta}
              </Button>
            </Tooltip>
          ) : (
            <Tooltip content={t.driver.commandCenter.seriesResumeCta}>
              <Button
                variant="outline"
                size="compact"
                loading={busyAction === 'resume'}
                disabled={busyAction !== null}
                onClick={() => void runSeriesAction('resume')}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {t.driver.commandCenter.seriesResumeCta}
              </Button>
            </Tooltip>
          )}
          <Tooltip content={t.driver.commandCenter.seriesCancelCta}>
            <Button
              variant="destructiveOutline"
              size="compact"
              disabled={busyAction !== null}
              onClick={() => setCancelConfirmOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t.driver.commandCenter.seriesCancelCta}
            </Button>
          </Tooltip>
        </div>
      </div>

      <ConfirmDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title={t.driver.commandCenter.seriesCancelConfirmTitle}
        description={t.driver.commandCenter.seriesCancelConfirmBody(
          scope === 'single' ? 1 : sorted.length
        )}
        confirmLabel={t.driver.commandCenter.seriesCancelCta}
        cancelLabel={t.common.cancel}
        loading={busyAction === 'cancel'}
        onConfirm={() => runSeriesAction('cancel')}
      />
    </li>
  );
}
