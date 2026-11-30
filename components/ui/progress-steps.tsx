'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ProgressStepsProps {
  steps: string[];
  currentIndex: number;
  onSelectStep?: (index: number) => void;
  ariaLabel?: string;
}

/**
 * Accessible milestone stepper (Zeigarnik & Goal-Gradient effects):
 * Allows navigating back to already-completed steps while disabling unreached ones.
 */
export function ProgressSteps({
  steps,
  currentIndex,
  onSelectStep,
  ariaLabel = 'Progress',
}: ProgressStepsProps) {
  return (
    <nav aria-label={ariaLabel} className="w-full">
      <ol className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-4">
        {steps.map((label, idx) => {
          const isDone = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const clickable = Boolean(onSelectStep && isDone);

          return (
            <li key={label} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                disabled={!clickable}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => clickable && onSelectStep?.(idx)}
                className={cn(
                  'flex min-h-[44px] w-full items-center gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-left text-sm transition-colors duration-150',
                  isCurrent && 'border-brand bg-surface text-ink font-semibold',
                  isDone &&
                    'border-border bg-surface-muted text-ink hover:border-brand/50',
                  !isCurrent &&
                    !isDone &&
                    'border-border bg-surface text-ink-soft opacity-60 cursor-not-allowed'
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold',
                    isCurrent && 'bg-brand text-brand-fg',
                    isDone && 'bg-success text-success-fg',
                    !isCurrent && !isDone && 'bg-surface-muted text-ink-soft'
                  )}
                >
                  {isDone ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <span className="truncate">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
