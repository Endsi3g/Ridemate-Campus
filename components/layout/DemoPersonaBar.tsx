'use client';

import React, { useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  SlidersHorizontal,
  UserCheck,
  WifiOff,
  Zap,
} from 'lucide-react';
import type { DemoPersonaId } from '@/components/types';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const PERSONAS: DemoPersonaId[] = ['alex', 'camille', 'nadia', 'admin', 'guest'];

export function DemoPersonaBar() {
  const {
    mockMode,
    activePersona,
    switchDemoPersona,
    resetDemoData,
    resilience,
    updateResilience,
    eventLog,
  } = useRideMateStore();
  const { t } = useThemeLocale();
  const { events: analyticsEvents } = useAnalytics();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  if (!mockMode) return null;

  const handlePersonaChange = async (persona: DemoPersonaId) => {
    setSwitching(true);
    try {
      await switchDemoPersona(persona);
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="border-b border-border bg-surface-muted text-ink">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-semibold uppercase tracking-[0.05em] text-ink">
            <UserCheck className="h-3.5 w-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
            {t.demo.badge}
          </span>

          <label htmlFor="demo-persona-select" className="sr-only">
            {t.demo.personaLabel}
          </label>
          <select
            id="demo-persona-select"
            value={activePersona}
            disabled={switching}
            onChange={(e) =>
              void handlePersonaChange(e.target.value as DemoPersonaId)
            }
            className="h-8 min-h-[36px] rounded-[var(--radius-control)] border border-border bg-surface px-3 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-brand"
          >
            {PERSONAS.map((pid) => (
              <option key={pid} value={pid}>
                {t.demo.personas[pid]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="compact"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-expanded={drawerOpen}
            className="text-xs"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">{t.demo.resilienceToggle}</span>
            {(resilience.offlineMode ||
              resilience.failNextRequest ||
              resilience.latencyMs > 0) && (
              <span className="h-2 w-2 rounded-full bg-warning" aria-hidden="true" />
            )}
            {drawerOpen ? (
              <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
          </Button>

          <Button
            variant="outline"
            size="compact"
            onClick={() => void resetDemoData()}
            className="text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">{t.demo.resetData}</span>
          </Button>
        </div>
      </div>

      {drawerOpen && (
        <div className="border-t border-border bg-surface">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-4 sm:px-6 lg:grid-cols-2">
            {/* Chaos / Resilience Controls */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                  {t.demo.latencyLabel}
                </span>
                {([0, 300, 1200] as const).map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    aria-pressed={resilience.latencyMs === ms}
                    onClick={() => updateResilience({ latencyMs: ms })}
                    className={cn(
                      'min-h-[36px] rounded-[var(--radius-control)] border px-3 text-xs font-mono font-medium transition-colors duration-150',
                      resilience.latencyMs === ms
                        ? 'border-brand bg-brand/10 text-brand'
                        : 'border-border bg-surface text-ink-soft hover:text-ink'
                    )}
                  >
                    {ms} ms
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  aria-pressed={resilience.failNextRequest}
                  onClick={() =>
                    updateResilience({
                      failNextRequest: !resilience.failNextRequest,
                    })
                  }
                  className={cn(
                    'inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-colors duration-150',
                    resilience.failNextRequest
                      ? 'border-danger bg-danger/10 text-danger'
                      : 'border-border bg-surface text-ink hover:bg-surface-muted'
                  )}
                >
                  <Zap className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {t.demo.failNextAction}
                </button>

                <button
                  type="button"
                  aria-pressed={resilience.offlineMode}
                  onClick={() =>
                    updateResilience({ offlineMode: !resilience.offlineMode })
                  }
                  className={cn(
                    'inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-colors duration-150',
                    resilience.offlineMode
                      ? 'border-warning bg-warning/10 text-warning'
                      : 'border-border bg-surface text-ink hover:bg-surface-muted'
                  )}
                >
                  <WifiOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {t.demo.offlineMode}
                </button>
              </div>
            </div>

            {/* Event & Analytics Log */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                <Activity className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                {t.demo.eventsTitle} ({eventLog.length + analyticsEvents.length})
              </div>
              <div className="max-h-32 overflow-y-auto rounded-[var(--radius-control)] border border-border bg-bg p-2 font-mono text-xs text-ink-soft">
                {eventLog.length === 0 && analyticsEvents.length === 0 ? (
                  <p className="p-2">{t.demo.eventsEmpty}</p>
                ) : (
                  <ul className="space-y-1">
                    {eventLog.slice(0, 8).map((entry) => (
                      <li key={entry.id} className="truncate">
                        <span className="text-brand">[{entry.category}]</span>{' '}
                        <span className="text-ink">{entry.action}</span> —{' '}
                        {entry.detail}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
