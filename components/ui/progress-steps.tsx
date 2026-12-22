'use client';

import React from 'react';
import { motion } from 'motion/react';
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
  const percent =
    ((currentIndex + 1) / Math.max(steps.length, 1)) * 100;

  return (
    <nav aria-label={ariaLabel} className="w-full space-y-3">
      <div
        aria-hidden="true"
        className="h-1 w-full overflow-hidden rounded-full bg-surface-muted"
      >
        <motion.div
          initial={false}
          animate={{ width: `${percent}%` }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="h-full rounded-full bg-brand"
        />
      </div>
      <ol className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
        {steps.map((label, idx) => {
          const isDone = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const clickable = Boolean(onSelectStep && isDone);

          return (
            <li key={label} className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                disabled={!clickable}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => clickable && onSelectStep?.(idx)}
                className={cn(
                  'flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-[var(--radius-control)] border px-2.5 py-2 text-left text-sm transition-[transform,border-color,background-color,color] duration-150',
                  clickable && 'active:scale-[0.98]',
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
                    <motion.span
                      key="check"
                      initial={{ scale: 0.65 }}
                      animate={{ scale: 1 }}
                      transition={{
                        type: 'spring',
                        stiffness: 540,
                        damping: 24,
                      }}
                      className="inline-flex"
                    >
                      <Check
                        className="h-3.5 w-3.5"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    </motion.span>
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
