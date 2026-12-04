'use client';

import React, { useState } from 'react';
import { Trash2, UserCheck, Users } from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';

export function DriverRegularsPanel() {
  const { t } = useThemeLocale();
  const { regularRiders, refreshDriverSuite } = useRideMateStore();
  const { pushToast } = useToast();
  const api = getApiClient();

  const [busyKey, setBusyKey] = useState<string | null>(null);

  const handleToggleAuto = async (passengerId: number, current: boolean) => {
    setBusyKey(`auto-${passengerId}`);
    try {
      await api.upsertRegularRider({ passengerId, autoAccept: !current });
      await refreshDriverSuite();
      pushToast({
        message: t.driver.reputation.regularUpdatedToast,
        variant: 'success',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemove = async (passengerId: number) => {
    setBusyKey(`del-${passengerId}`);
    try {
      await api.removeRegularRider(passengerId);
      await refreshDriverSuite();
      pushToast({
        message: t.driver.reputation.regularUpdatedToast,
        variant: 'info',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      pushToast({
        message: apiErr.isOffline
          ? t.errors.offlineAction
          : t.errors.networkAction,
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-ink">
          <Users className="h-5 w-5 text-brand" aria-hidden="true" />
          {t.driver.reputation.regularsTitle}
        </h2>
        <p className="text-sm text-ink-soft">
          {t.driver.reputation.regularsSubtitle}
        </p>
      </div>

      {regularRiders.length === 0 ? (
        <p className="rounded-[var(--radius-control)] border border-border bg-surface-muted p-4 text-sm text-ink-soft">
          {t.driver.reputation.regularsEmpty}
        </p>
      ) : (
        <ul className="space-y-2">
          {regularRiders.map((reg) => (
            <li
              key={reg.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-surface px-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  {reg.passengerName}
                </p>
                <p className="text-xs text-ink-soft">
                  {reg.passengerSchool} ·{' '}
                  {t.driver.reputation.ridesTogether(reg.ridesTogether)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={reg.autoAccept}
                  disabled={busyKey !== null}
                  onClick={() =>
                    void handleToggleAuto(reg.passengerId, reg.autoAccept)
                  }
                  className={cn(
                    'inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96]',
                    reg.autoAccept
                      ? 'border-brand bg-brand/10 text-brand'
                      : 'border-border bg-surface text-ink-soft hover:text-ink'
                  )}
                >
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.driver.reputation.autoAcceptLabel}
                </button>

                <Tooltip content={t.driver.reputation.removeRegularCta}>
                  <Button
                    variant="ghost"
                    size="compact"
                    loading={busyKey === `del-${reg.passengerId}`}
                    disabled={busyKey !== null}
                    onClick={() => void handleRemove(reg.passengerId)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.driver.reputation.removeRegularCta}
                  </Button>
                </Tooltip>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
