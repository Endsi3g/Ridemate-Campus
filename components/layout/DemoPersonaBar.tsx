'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tooltip } from '@/components/Tooltip';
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

  const handlePersonaChange = async (value: string | null) => {
    if (!value) return;
    setSwitching(true);
    try {
      await switchDemoPersona(value as DemoPersonaId);
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div
      data-demo-bar="true"
      className="border-b border-border bg-surface-muted/70 text-ink"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-ink">
            <UserCheck
              className="h-3 w-3 text-brand"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {t.demo.badge}
          </span>

          <label htmlFor="demo-persona-select" className="sr-only">
            {t.demo.personaLabel}
          </label>
          <Select
            value={activePersona}
            disabled={switching}
            onValueChange={(v) => void handlePersonaChange(v)}
          >
            <SelectTrigger
              id="demo-persona-select"
              size="sm"
              className="min-w-[200px] border-border bg-surface text-xs font-medium"
            >
              <SelectValue>{t.demo.personas[activePersona]}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start">
              {PERSONAS.map((pid) => (
                <SelectItem key={pid} value={pid} className="text-xs">
                  {t.demo.personas[pid]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-1.5">
          <Tooltip content={t.demo.resilienceToggle}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              className="text-xs"
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{t.demo.resilienceToggle}</span>
              {(resilience.offlineMode ||
                resilience.failNextRequest ||
                resilience.latencyMs > 0) && (
                <span
                  className="h-2 w-2 rounded-full bg-warning"
                  aria-hidden="true"
                />
              )}
              {drawerOpen ? (
                <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </Button>
          </Tooltip>

          <Separator orientation="vertical" className="h-4" />

          <Tooltip content={t.demo.resetData}>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void resetDemoData()}
              className="text-xs"
            >
              <RotateCcw
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{t.demo.resetData}</span>
            </Button>
          </Tooltip>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {drawerOpen && (
          <motion.div
            key="resilience-drawer"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="overflow-hidden border-t border-border bg-surface"
          >
            <div className="grid grid-cols-1 gap-6 px-4 py-4 sm:px-6 lg:grid-cols-2">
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
                        'min-h-[32px] rounded-[var(--radius-control)] border px-2.5 text-xs font-mono font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96]',
                        resilience.latencyMs === ms
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border bg-surface text-ink-soft hover:text-ink'
                      )}
                    >
                      {ms} ms
                    </button>
                  ))}
                </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                  <Switch
                    checked={resilience.failNextRequest}
                    onCheckedChange={(checked) =>
                      updateResilience({ failNextRequest: checked })
                    }
                  />
                  <Zap
                    className="h-3.5 w-3.5 text-danger"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{t.demo.failNextAction}</span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                  <Switch
                    checked={resilience.offlineMode}
                    onCheckedChange={(checked) =>
                      updateResilience({ offlineMode: checked })
                    }
                  />
                  <WifiOff
                    className="h-3.5 w-3.5 text-warning"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{t.demo.offlineMode}</span>
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-ink-soft">
                <Activity
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                {t.demo.eventsTitle} ({eventLog.length + analyticsEvents.length})
              </div>
              <div className="max-h-28 overflow-y-auto rounded-[var(--radius-control)] border border-border bg-bg p-2 font-mono text-xs text-ink-soft">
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
